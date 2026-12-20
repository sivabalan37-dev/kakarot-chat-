import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp
} from "firebase/firestore";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-kakarot-chat",
  firestore: { rules }
});

after(async () => {
  await env.cleanup();
});

async function createPublicRoom({ roomId, code, maxMembers = 2 }) {
  const db = env.authenticatedContext("owner_" + roomId).firestore();
  const roomRef = doc(db, "rooms", roomId);
  const codeRef = doc(db, "room_codes", code);
  const memberRef = doc(db, "rooms", roomId, "members", "owner_" + roomId);
  const indexRef = doc(db, "users", "owner_" + roomId, "room_memberships", roomId);
  const expiry = Date.now() + 60 * 60 * 1000;

  await assertSucceeds(runTransaction(db, async (tx) => {
    tx.set(roomRef, {
      room_id: roomId,
      name: "Test Room",
      owner_id: "owner_" + roomId,
      visibility: "public",
      max_members: maxMembers,
      member_count: 1,
      status: "open",
      join_code: code,
      expires_at: new Date(expiry),
      created_at: serverTimestamp()
    });
    tx.set(codeRef, { room_id: roomId, created_at: serverTimestamp() });
    tx.set(memberRef, {
      uid: "owner_" + roomId,
      role: "owner",
      join_code: code,
      joined_at: serverTimestamp()
    });
    tx.set(indexRef, {
      room_id: roomId,
      name: "Test Room",
      join_code: code,
      role: "owner",
      joined_at: serverTimestamp()
    });
  }));
  return { roomId, code, ownerDb: db };
}

async function joinPublicRoom(db, uid, roomId, code) {
  const limitRef = doc(db, "users", uid, "room_join_limits", "default");
  const codeRef = doc(db, "room_codes", code);
  const roomRef = doc(db, "rooms", roomId);
  const memberRef = doc(db, "rooms", roomId, "members", uid);
  const indexRef = doc(db, "users", uid, "room_memberships", roomId);

  return runTransaction(db, async (tx) => {
    const [limitSnap, codeSnap] = await Promise.all([tx.get(limitRef), tx.get(codeRef)]);
    assert.equal(codeSnap.exists(), true);
    const [roomSnap, memberSnap] = await Promise.all([tx.get(roomRef), tx.get(memberRef)]);
    assert.equal(roomSnap.exists(), true);
    assert.equal(memberSnap.exists(), false);
    const room = roomSnap.data();
    const nowLimit = {
      attempts: limitSnap.exists() ? limitSnap.data().attempts + 1 : 1,
      window_started_at: limitSnap.exists() ? limitSnap.data().window_started_at : serverTimestamp(),
      last_attempt_at: serverTimestamp()
    };
    tx.set(limitRef, nowLimit);
    tx.update(roomRef, { member_count: room.member_count + 1 });
    tx.set(memberRef, {
      uid,
      role: "member",
      join_code: code,
      joined_at: serverTimestamp()
    });
    tx.set(indexRef, {
      room_id: roomId,
      name: room.name,
      join_code: code,
      role: "member",
      joined_at: serverTimestamp()
    });
  });
}

test("owner can create a room with a unique code and owner membership atomically", async () => {
  const room = await createPublicRoom({ roomId: "create_room", code: "ABC234" });
  const roomSnap = await assertSucceeds(getDoc(doc(room.ownerDb, "rooms", room.roomId)));
  assert.equal(roomSnap.data().owner_id, "owner_create_room");
  assert.equal(roomSnap.data().member_count, 1);
});

test("a nonmember can join with a code and membership count is updated atomically", async () => {
  const room = await createPublicRoom({ roomId: "join_room", code: "BCD345" });
  const guestDb = env.authenticatedContext("guest_join").firestore();
  await assertSucceeds(joinPublicRoom(guestDb, "guest_join", room.roomId, room.code));

  const guestRoom = await assertSucceeds(getDoc(doc(guestDb, "rooms", room.roomId)));
  const guestMember = await assertSucceeds(getDoc(doc(guestDb, "rooms", room.roomId, "members", "guest_join")));
  const guestIndex = await assertSucceeds(getDoc(doc(guestDb, "users", "guest_join", "room_memberships", room.roomId)));
  assert.equal(guestRoom.data().member_count, 2);
  assert.equal(guestMember.data().role, "member");
  assert.equal(guestIndex.data().room_id, room.roomId);
});

test("nonmembers cannot read the members list or room messages", async () => {
  const room = await createPublicRoom({ roomId: "private_reads", code: "CDE456" });
  const guestDb = env.authenticatedContext("guest_reads").firestore();
  await assertSucceeds(getDoc(doc(guestDb, "rooms", room.roomId))); // Open public room metadata is discoverable by ID.
  await assertFails(getDocs(collection(guestDb, "rooms", room.roomId, "members")));
  await assertFails(getDocs(collection(guestDb, "rooms", room.roomId, "messages")));
});

test("room members can send messages but nonmembers cannot", async () => {
  const room = await createPublicRoom({ roomId: "messages_room", code: "DEF567" });
  const owner = room.ownerDb;
  const outsider = env.authenticatedContext("outsider_messages").firestore();

  const messageRef = doc(collection(owner, "rooms", room.roomId, "messages"));
  await assertSucceeds(runTransaction(owner, async (tx) => {
    tx.set(messageRef, {
      message_id: messageRef.id,
      sender_id: "owner_messages_room",
      sender_name: "Owner",
      text: "Hello room",
      sent_at: serverTimestamp()
    });
  }));

  const outsiderRef = doc(collection(outsider, "rooms", room.roomId, "messages"));
  await assertFails(runTransaction(outsider, async (tx) => {
    tx.set(outsiderRef, {
      message_id: outsiderRef.id,
      sender_id: "outsider_messages",
      sender_name: "Outsider",
      text: "Should be denied",
      sent_at: serverTimestamp()
    });
  }));
});

test("room capacity cannot be exceeded by a direct client transaction", async () => {
  const room = await createPublicRoom({ roomId: "capacity_room", code: "EFG678", maxMembers: 2 });
  const guestDb = env.authenticatedContext("guest_capacity").firestore();
  await assertSucceeds(joinPublicRoom(guestDb, "guest_capacity", room.roomId, room.code));

  const extraDb = env.authenticatedContext("extra_capacity").firestore();
  const roomRef = doc(extraDb, "rooms", room.roomId);
  const memberRef = doc(extraDb, "rooms", room.roomId, "members", "extra_capacity");
  const indexRef = doc(extraDb, "users", "extra_capacity", "room_memberships", room.roomId);
  const limitRef = doc(extraDb, "users", "extra_capacity", "room_join_limits", "default");
  await assertFails(runTransaction(extraDb, async (tx) => {
    const codeSnap = await tx.get(doc(extraDb, "room_codes", room.code));
    const [roomSnap, memberSnap] = await Promise.all([tx.get(roomRef), tx.get(memberRef)]);
    assert.equal(codeSnap.exists(), true);
    assert.equal(memberSnap.exists(), false);
    const row = roomSnap.data();
    tx.set(limitRef, {
      attempts: 1,
      window_started_at: serverTimestamp(),
      last_attempt_at: serverTimestamp()
    });
    tx.update(roomRef, { member_count: row.member_count + 1 });
    tx.set(memberRef, {
      uid: "extra_capacity",
      role: "member",
      join_code: room.code,
      joined_at: serverTimestamp()
    });
    tx.set(indexRef, {
      room_id: room.roomId,
      name: row.name,
      join_code: room.code,
      role: "member",
      joined_at: serverTimestamp()
    });
  }));
});
