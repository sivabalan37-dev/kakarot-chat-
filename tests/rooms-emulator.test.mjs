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
  serverTimestamp,
  writeBatch,
  setDoc,
  updateDoc,
  deleteDoc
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

  const batch = writeBatch(db);
  batch.set(roomRef, {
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
  batch.set(codeRef, { room_id: roomId, created_at: serverTimestamp() });
  batch.set(memberRef, {
    uid: "owner_" + roomId,
    role: "owner",
    join_code: code,
    joined_at: serverTimestamp()
  });
  batch.set(indexRef, {
    room_id: roomId,
    name: "Test Room",
    join_code: code,
    role: "owner",
    joined_at: serverTimestamp()
  });
  await assertSucceeds(batch.commit());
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
  await assertSucceeds(setDoc(messageRef, {
    message_id: messageRef.id,
    sender_id: "owner_messages_room",
    sender_name: "Owner",
    text: "Hello room",
    sent_at: serverTimestamp()
  }));

  const outsiderRef = doc(collection(outsider, "rooms", room.roomId, "messages"));
  await assertFails(setDoc(outsiderRef, {
    message_id: outsiderRef.id,
    sender_id: "outsider_messages",
    sender_name: "Outsider",
    text: "Should be denied",
    sent_at: serverTimestamp()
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


test("owner can rename a room and atomically rotate its invite code", async () => {
  const room = await createPublicRoom({ roomId: "rotate_room", code: "ABC567" });
  const roomRef = doc(room.ownerDb, "rooms", room.roomId);
  await assertSucceeds(updateDoc(roomRef, { name: "Renamed Room" }));

  const nextCode = "GJH789";
  await assertSucceeds(runTransaction(room.ownerDb, async (tx) => {
    const nextCodeRef = doc(room.ownerDb, "room_codes", nextCode);
    const [roomSnap, codeSnap] = await Promise.all([tx.get(roomRef), tx.get(nextCodeRef)]);
    assert.equal(codeSnap.exists(), false);
    tx.update(roomRef, { join_code: nextCode });
    tx.set(nextCodeRef, { room_id: room.roomId, created_at: serverTimestamp() });
    tx.delete(doc(room.ownerDb, "room_codes", room.code));
  }));

  const renamed = await assertSucceeds(getDoc(roomRef));
  assert.equal(renamed.data().name, "Renamed Room");
  assert.equal(renamed.data().join_code, nextCode);
  assert.equal((await assertSucceeds(getDoc(doc(room.ownerDb, "room_codes", nextCode)))).exists(), true);
  assert.equal((await assertSucceeds(getDoc(doc(room.ownerDb, "room_codes", room.code)))).exists(), false);
});

test("owner can mute a member and the muted member cannot send messages", async () => {
  const room = await createPublicRoom({ roomId: "mute_room", code: "BCD678" });
  const guestUid = "guest_mute";
  const guestDb = env.authenticatedContext(guestUid).firestore();
  await assertSucceeds(joinPublicRoom(guestDb, guestUid, room.roomId, room.code));

  const memberRef = doc(room.ownerDb, "rooms", room.roomId, "members", guestUid);
  await assertSucceeds(updateDoc(memberRef, { muted: true }));

  const blockedMessage = doc(collection(guestDb, "rooms", room.roomId, "messages"));
  await assertFails(setDoc(blockedMessage, {
    message_id: blockedMessage.id,
    sender_id: guestUid,
    sender_name: "Guest",
    text: "Muted message",
    sent_at: serverTimestamp()
  }));

  await assertSucceeds(updateDoc(memberRef, { muted: false }));
  const allowedMessage = doc(collection(guestDb, "rooms", room.roomId, "messages"));
  await assertSucceeds(setDoc(allowedMessage, {
    message_id: allowedMessage.id,
    sender_id: guestUid,
    sender_name: "Guest",
    text: "Unmuted message",
    sent_at: serverTimestamp()
  }));
});

test("owner can ban a member; the user cannot rejoin until unbanned", async () => {
  const room = await createPublicRoom({ roomId: "ban_room", code: "CDE789" });
  const guestUid = "guest_ban";
  const guestDb = env.authenticatedContext(guestUid).firestore();
  await assertSucceeds(joinPublicRoom(guestDb, guestUid, room.roomId, room.code));

  const roomRef = doc(room.ownerDb, "rooms", room.roomId);
  const memberRef = doc(room.ownerDb, "rooms", room.roomId, "members", guestUid);
  const indexRef = doc(room.ownerDb, "users", guestUid, "room_memberships", room.roomId);
  const banRef = doc(room.ownerDb, "rooms", room.roomId, "bans", guestUid);
  await assertSucceeds(runTransaction(room.ownerDb, async (tx) => {
    const [roomSnap, memberSnap, banSnap] = await Promise.all([tx.get(roomRef), tx.get(memberRef), tx.get(banRef)]);
    assert.equal(roomSnap.exists(), true);
    assert.equal(memberSnap.exists(), true);
    assert.equal(banSnap.exists(), false);
    tx.update(roomRef, { member_count: roomSnap.data().member_count - 1, last_removed_uid: guestUid });
    tx.delete(memberRef);
    tx.delete(indexRef);
    tx.set(banRef, { uid: guestUid, reason: "Test ban", created_at: serverTimestamp() });
  }));

  const ownBan = await assertSucceeds(getDoc(doc(guestDb, "rooms", room.roomId, "bans", guestUid)));
  assert.equal(ownBan.exists(), true);
  await assertFails(joinPublicRoom(guestDb, guestUid, room.roomId, room.code));

  await assertSucceeds(deleteDoc(banRef));
  await assertSucceeds(joinPublicRoom(guestDb, guestUid, room.roomId, room.code));
});

test("owner can transfer ownership only to an existing room member", async () => {
  const room = await createPublicRoom({ roomId: "transfer_room", code: "DEF789" });
  const oldOwnerUid = "owner_transfer_room";
  const newOwnerUid = "guest_transfer";
  const guestDb = env.authenticatedContext(newOwnerUid).firestore();
  await assertSucceeds(joinPublicRoom(guestDb, newOwnerUid, room.roomId, room.code));

  const roomRef = doc(room.ownerDb, "rooms", room.roomId);
  const oldMemberRef = doc(room.ownerDb, "rooms", room.roomId, "members", oldOwnerUid);
  const newMemberRef = doc(room.ownerDb, "rooms", room.roomId, "members", newOwnerUid);
  await assertSucceeds(runTransaction(room.ownerDb, async (tx) => {
    const [roomSnap, oldMemberSnap, newMemberSnap] = await Promise.all([
      tx.get(roomRef), tx.get(oldMemberRef), tx.get(newMemberRef)
    ]);
    assert.equal(roomSnap.data().owner_id, oldOwnerUid);
    assert.equal(oldMemberSnap.exists(), true);
    assert.equal(newMemberSnap.exists(), true);
    tx.update(roomRef, { owner_id: newOwnerUid });
    tx.update(oldMemberRef, { role: "member" });
    tx.update(newMemberRef, { role: "owner" });
  }));

  const after = await assertSucceeds(getDoc(doc(guestDb, "rooms", room.roomId)));
  assert.equal(after.data().owner_id, newOwnerUid);
  await assertSucceeds(updateDoc(doc(guestDb, "rooms", room.roomId), { name: "New Owner Room" }));
  await assertFails(updateDoc(roomRef, { name: "Old Owner Cannot Rename" }));
});
