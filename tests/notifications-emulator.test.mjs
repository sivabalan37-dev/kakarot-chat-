import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-kakarot-chat",
  firestore: { rules }
});
after(async () => { await env.cleanup(); });

test("only the intended recipient can read and mark a message notification read", async () => {
  const chatId = "notify_sender_notify_receiver";
  const messageId = "notification_message_1";
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "chats", chatId), {
      chat_id: chatId, participants: ["notify_receiver", "notify_sender"], created_at: serverTimestamp()
    });
    await setDoc(doc(db, "messages", messageId), {
      message_id: messageId, chat_id: chatId, sender_id: "notify_sender",
      receiver_id: "notify_receiver", text: "Hello", attachment_url: "",
      sent_at: serverTimestamp(), delivered_at: null, read_at: null, deleted_for: []
    });
  });
  const sender = env.authenticatedContext("notify_sender").firestore();
  const recipient = env.authenticatedContext("notify_receiver").firestore();
  const outsider = env.authenticatedContext("notify_outsider").firestore();
  const ref = doc(sender, "users", "notify_receiver", "notifications", "alert1");
  await assertSucceeds(setDoc(ref, {
    notification_id: "alert1", type: "message", chat_id: chatId, message_id: messageId,
    sender_id: "notify_sender", sender_username: "Sender", preview: "Hello",
    created_at: serverTimestamp(), read: false, read_at: null
  }));
  const recipientRef = doc(recipient, "users", "notify_receiver", "notifications", "alert1");
  await assertSucceeds(getDoc(recipientRef));
  await assertFails(getDoc(doc(outsider, "users", "notify_receiver", "notifications", "alert1")));
  await assertFails(updateDoc(ref, { read: true, read_at: serverTimestamp() }));
  await assertSucceeds(updateDoc(recipientRef, { read: true, read_at: serverTimestamp() }));
});

test("a sender cannot create an alert that points to another user's message", async () => {
  const chatId = "notify_sender2_notify_receiver2";
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "chats", chatId), {
      chat_id: chatId, participants: ["notify_receiver2", "notify_sender2"], created_at: serverTimestamp()
    });
    await setDoc(doc(db, "messages", "other_message"), {
      message_id: "other_message", chat_id: chatId, sender_id: "notify_receiver2",
      receiver_id: "notify_sender2", text: "Reply", attachment_url: "",
      sent_at: serverTimestamp(), delivered_at: null, read_at: null, deleted_for: []
    });
  });
  const sender = env.authenticatedContext("notify_sender2").firestore();
  await assertFails(setDoc(doc(sender, "users", "notify_receiver2", "notifications", "fake"), {
    notification_id: "fake", type: "message", chat_id: chatId, message_id: "other_message",
    sender_id: "notify_sender2", sender_username: "Sender", preview: "Fake",
    created_at: serverTimestamp(), read: false, read_at: null
  }));
});
