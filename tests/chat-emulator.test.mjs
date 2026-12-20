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
  query,
  where,
  writeBatch,
  setDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-kakarot-chat",
  firestore: { rules }
});

after(async () => {
  await env.cleanup();
});

function chatIdFor(a, b) {
  return [a, b].sort().join("_");
}

async function createChatAndMessage(senderUid, receiverUid, options = {}) {
  const db = env.authenticatedContext(senderUid).firestore();
  const chatId = chatIdFor(senderUid, receiverUid);
  const chatRef = doc(db, "chats", chatId);
  const msgRef = doc(collection(db, "messages"));
  const text = options.text ?? "Hello";
  const now = serverTimestamp();
  const chatData = {
    chat_id: chatId,
    participants: [senderUid, receiverUid].sort(),
    created_at: now,
    last_message_at: now,
    last_message_text: text.slice(0, 200)
  };
  const messageData = {
    message_id: msgRef.id,
    chat_id: chatId,
    sender_id: senderUid,
    receiver_id: receiverUid,
    text,
    attachment_url: options.attachment_url ?? "",
    sent_at: now,
    delivered_at: null,
    read_at: null,
    deleted_for: []
  };
  if (options.attachment_url) {
    messageData.attachment_path = options.attachment_path ?? `chat_uploads/${chatId}/${senderUid}/photo.png`;
    messageData.attachment_name = options.attachment_name ?? "photo.png";
    messageData.attachment_type = options.attachment_type ?? "image/png";
    messageData.attachment_size = options.attachment_size ?? 1024;
  }
  const batch = writeBatch(db);
  batch.set(chatRef, chatData);
  batch.set(msgRef, messageData);
  await assertSucceeds(batch.commit());
  return { db, chatId, chatRef, messageRef: msgRef, receiverUid, senderUid };
}

test("sender can create a new one-to-one chat and its first message atomically", async () => {
  const result = await createChatAndMessage("alice_atomic", "bob_atomic");
  const chat = await assertSucceeds(getDoc(doc(result.db, "chats", result.chatId)));
  const messages = await assertSucceeds(getDocs(query(
    collection(result.db, "messages"),
    where("chat_id", "==", result.chatId)
  )));
  assert.equal(chat.data().participants.length, 2);
  assert.equal(messages.size, 1);
});

test("only the two chat participants can read messages", async () => {
  const result = await createChatAndMessage("alice_reads", "bob_reads");
  const bob = env.authenticatedContext("bob_reads").firestore();
  const outsider = env.authenticatedContext("mallory_reads").firestore();
  await assertSucceeds(getDocs(query(collection(bob, "messages"), where("chat_id", "==", result.chatId))));
  await assertFails(getDocs(query(collection(outsider, "messages"), where("chat_id", "==", result.chatId))));
  await assertFails(getDoc(doc(outsider, "chats", result.chatId)));
});

test("a sender cannot message someone they blocked", async () => {
  const sender = env.authenticatedContext("alice_blocks").firestore();
  await assertSucceeds(setDoc(doc(sender, "users", "alice_blocks", "blocked", "bob_blocks"), {
    blocked_at: serverTimestamp()
  }));
  const ids = ["alice_blocks", "bob_blocks"].sort();
  const chatId = ids.join("_");
  const chatRef = doc(sender, "chats", chatId);
  const messageRef = doc(collection(sender, "messages"));
  const now = serverTimestamp();
  const batch = writeBatch(sender);
  batch.set(chatRef, {
    chat_id: chatId, participants: ids, created_at: now,
    last_message_at: now, last_message_text: "Blocked"
  });
  batch.set(messageRef, {
    message_id: messageRef.id, chat_id: chatId,
    sender_id: "alice_blocks", receiver_id: "bob_blocks",
    text: "Blocked", attachment_url: "", sent_at: now,
    delivered_at: null, read_at: null, deleted_for: []
  });
  await assertFails(batch.commit());
});

test("a sender cannot message someone who has blocked them", async () => {
  const receiver = env.authenticatedContext("bob_blocks_sender").firestore();
  await assertSucceeds(setDoc(doc(receiver, "users", "bob_blocks_sender", "blocked", "alice_blocked_sender"), {
    blocked_at: serverTimestamp()
  }));
  const sender = env.authenticatedContext("alice_blocked_sender").firestore();
  const ids = ["alice_blocked_sender", "bob_blocks_sender"].sort();
  const chatId = ids.join("_");
  const chatRef = doc(sender, "chats", chatId);
  const messageRef = doc(collection(sender, "messages"));
  const now = serverTimestamp();
  const batch = writeBatch(sender);
  batch.set(chatRef, {
    chat_id: chatId, participants: ids, created_at: now,
    last_message_at: now, last_message_text: "Should be blocked"
  });
  batch.set(messageRef, {
    message_id: messageRef.id, chat_id: chatId,
    sender_id: "alice_blocked_sender", receiver_id: "bob_blocks_sender",
    text: "Should be blocked", attachment_url: "", sent_at: now,
    delivered_at: null, read_at: null, deleted_for: []
  });
  await assertFails(batch.commit());
});

test("only the receiver can set delivered and read timestamps", async () => {
  const result = await createChatAndMessage("alice_receipt", "bob_receipt");
  const bob = env.authenticatedContext("bob_receipt").firestore();
  const alice = env.authenticatedContext("alice_receipt").firestore();
  await assertSucceeds(updateDoc(doc(bob, "messages", result.messageRef.id), {
    delivered_at: serverTimestamp(),
    read_at: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(alice, "messages", result.messageRef.id), {
    read_at: serverTimestamp()
  }));
});

test("sender can edit text within the allowed window but receiver cannot", async () => {
  const result = await createChatAndMessage("alice_edit", "bob_edit");
  await assertSucceeds(updateDoc(result.messageRef, {
    text: "Edited text",
    edited: true,
    edited_at: serverTimestamp()
  }));
  const bob = env.authenticatedContext("bob_edit").firestore();
  await assertFails(updateDoc(doc(bob, "messages", result.messageRef.id), {
    text: "Tampered text",
    edited: true,
    edited_at: serverTimestamp()
  }));
});

test("sender can delete a message for everyone but receiver cannot", async () => {
  const result = await createChatAndMessage("alice_delete", "bob_delete");
  await assertSucceeds(updateDoc(result.messageRef, {
    text: "This message was deleted",
    attachment_url: "",
    attachment_path: "",
    attachment_name: "",
    attachment_type: "",
    attachment_size: 0,
    deleted_for_all: true,
    deleted_at: serverTimestamp()
  }));
  const bob = env.authenticatedContext("bob_delete").firestore();
  const another = doc(bob, "messages", result.messageRef.id);
  await assertFails(updateDoc(another, {
    text: "I changed the message",
    attachment_url: "",
    attachment_path: "",
    attachment_name: "",
    attachment_type: "",
    attachment_size: 0,
    deleted_for_all: true,
    deleted_at: serverTimestamp()
  }));
});

test("participants can delete only for their own account", async () => {
  const result = await createChatAndMessage("alice_local_delete", "bob_local_delete");
  const bob = env.authenticatedContext("bob_local_delete").firestore();
  await assertSucceeds(updateDoc(doc(bob, "messages", result.messageRef.id), {
    deleted_for: arrayUnion("bob_local_delete")
  }));
  await assertFails(updateDoc(doc(bob, "messages", result.messageRef.id), {
    deleted_for: ["alice_local_delete", "bob_local_delete"]
  }));
});

test("attachment messages require a valid sender-owned chat object path and size", async () => {
  const goodUrl = "https://firebasestorage.googleapis.com/v0/b/demo/o/chat_uploads%2Fchat_attach_alice_attach%2Falice_attach%2Ffile.png?alt=media";
  const good = await createChatAndMessage("alice_attach", "bob_attach", {
    attachment_url: goodUrl,
    attachment_path: "chat_uploads/alice_attach_bob_attach/alice_attach/file.png",
    attachment_name: "file.png",
    attachment_type: "image/png",
    attachment_size: 1024
  });
  assert.equal((await assertSucceeds(getDoc(good.messageRef))).exists(), true);

  const sender = env.authenticatedContext("alice_bad_attach").firestore();
  const chatId = chatIdFor("alice_bad_attach", "bob_bad_attach");
  const batch = writeBatch(sender);
  const now = serverTimestamp();
  const chatRef = doc(sender, "chats", chatId);
  const messageRef = doc(collection(sender, "messages"));
  batch.set(chatRef, {
    chat_id: chatId,
    participants: ["alice_bad_attach", "bob_bad_attach"].sort(),
    created_at: now,
    last_message_at: now,
    last_message_text: "bad attachment"
  });
  batch.set(messageRef, {
    message_id: messageRef.id, chat_id: chatId,
    sender_id: "alice_bad_attach", receiver_id: "bob_bad_attach",
    text: "📎 bad", attachment_url: goodUrl,
    attachment_path: "chat_uploads/not-their-chat/alice_bad_attach/file.png",
    attachment_name: "file.png", attachment_type: "image/png",
    attachment_size: 16 * 1024 * 1024,
    sent_at: now, delivered_at: null, read_at: null, deleted_for: []
  });
  await assertFails(batch.commit());
});
