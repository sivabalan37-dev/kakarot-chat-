import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import {
  addDoc, collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc
} from "firebase/firestore";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-kakarot-chat",
  firestore: { rules }
});
after(async () => { await env.cleanup(); });

test("profile documents can be fetched directly, but directory queries require a limit of ten", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (let i = 0; i < 12; i++) {
      await setDoc(doc(db, "profiles", "profile_" + i), {
        user_id: "profile_" + i, username: "User " + i, username_lower: "user_" + i,
        profile_photo: "", email_hash: "a".repeat(64), status: "offline"
      });
    }
  });
  const db = env.authenticatedContext("profile_reader").firestore();
  await assertSucceeds(getDoc(doc(db, "profiles", "profile_1")));
  const bounded = await assertSucceeds(getDocs(query(collection(db, "profiles"), limit(10))));
  assert.equal(bounded.size, 10);
  await assertFails(getDocs(query(collection(db, "profiles"))));
  await assertFails(getDocs(query(collection(db, "profiles"), limit(11))));
});

test("a participant can submit a bounded report about the other direct-chat participant", async () => {
  const chatId = "report_user_a_report_user_b";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "chats", chatId), {
      chat_id: chatId, participants: ["report_user_a", "report_user_b"], created_at: serverTimestamp()
    });
  });
  const db = env.authenticatedContext("report_user_a").firestore();
  await assertSucceeds(addDoc(collection(db, "reports"), {
    reporter_id: "report_user_a", reported_id: "report_user_b", chat_id: chatId,
    reason: "Repeated unwanted messages", created_at: serverTimestamp()
  }));
  await assertFails(addDoc(collection(db, "reports"), {
    reporter_id: "report_user_a", reported_id: "report_outsider", chat_id: chatId,
    reason: "Not a participant", created_at: serverTimestamp()
  }));
  await assertFails(addDoc(collection(db, "reports"), {
    reporter_id: "report_impersonated", reported_id: "report_user_b", chat_id: chatId,
    reason: "Spoofed reporter", created_at: serverTimestamp()
  }));
  await assertFails(addDoc(collection(db, "reports"), {
    reporter_id: "report_user_a", reported_id: "report_user_b", chat_id: chatId,
    reason: "x".repeat(501), created_at: serverTimestamp()
  }));
  await assertFails(addDoc(collection(db, "reports"), {
    reporter_id: "report_user_a", reported_id: "report_user_b", chat_id: chatId,
    reason: "Unexpected field", details: "not allowed", created_at: serverTimestamp()
  }));
  await assertFails(getDocs(collection(db, "reports")));
});
