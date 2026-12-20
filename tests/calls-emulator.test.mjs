import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  initializeTestEnvironment, assertSucceeds, assertFails
} from "@firebase/rules-unit-testing";
import {
  collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc, deleteDoc, serverTimestamp
} from "firebase/firestore";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const env = await initializeTestEnvironment({
  projectId: "demo-kakarot-chat",
  firestore: { rules }
});

after(async () => { await env.cleanup(); });

function callData(callId, caller, callee, chatId) {
  return {
    call_id: callId,
    chat_id: chatId,
    caller_id: caller,
    callee_id: callee,
    caller_username: "Alice",
    kind: "audio",
    status: "ringing",
    offer_sdp: "v=0\\r\\nmock-offer",
    answer_sdp: "",
    created_at: serverTimestamp(),
    answered_at: null,
    ended_at: null,
    ended_by: ""
  };
}

async function seedChat(a, b) {
  const chatId = [a, b].sort().join("_");
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "chats", chatId), {
      chat_id: chatId,
      participants: [a, b].sort(),
      created_at: serverTimestamp()
    });
  });
  return chatId;
}

test("only a direct-chat participant can create and read a call", async () => {
  const chatId = await seedChat("caller_one", "callee_one");
  const caller = env.authenticatedContext("caller_one").firestore();
  const callee = env.authenticatedContext("callee_one").firestore();
  const outsider = env.authenticatedContext("outsider_one").firestore();
  const callRef = doc(collection(caller, "calls"));
  await assertSucceeds(setDoc(callRef, callData(callRef.id, "caller_one", "callee_one", chatId)));
  await assertSucceeds(getDoc(doc(callee, "calls", callRef.id)));
  await assertFails(getDoc(doc(outsider, "calls", callRef.id)));
  const incoming = await assertSucceeds(getDocs(query(
    collection(callee, "calls"), where("callee_id", "==", "callee_one")
  )));
  assert.equal(incoming.size, 1);
  await assertFails(getDocs(query(
    collection(outsider, "calls"), where("callee_id", "==", "callee_one")
  )));
});

test("only the callee can accept and write answer ICE while caller writes offer ICE", async () => {
  const chatId = await seedChat("caller_two", "callee_two");
  const caller = env.authenticatedContext("caller_two").firestore();
  const callee = env.authenticatedContext("callee_two").firestore();
  const outsider = env.authenticatedContext("outsider_two").firestore();
  const callRef = doc(collection(caller, "calls"));
  await assertSucceeds(setDoc(callRef, callData(callRef.id, "caller_two", "callee_two", chatId)));

  await assertFails(updateDoc(doc(caller, "calls", callRef.id), {
    status: "accepted", answer_sdp: "v=0\\r\\nanswer", answered_at: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(doc(callee, "calls", callRef.id), {
    status: "accepted", answer_sdp: "v=0\\r\\nanswer", answered_at: serverTimestamp()
  }));

  const candidate = {
    candidate: "candidate:1", sdp_mid: "0", sdp_m_line_index: 0, created_at: serverTimestamp()
  };
  await assertSucceeds(setDoc(doc(caller, "calls", callRef.id, "offerCandidates", "offer1"), candidate));
  await assertFails(setDoc(doc(callee, "calls", callRef.id, "offerCandidates", "offer2"), candidate));
  await assertSucceeds(setDoc(doc(callee, "calls", callRef.id, "answerCandidates", "answer1"), candidate));
  await assertFails(setDoc(doc(caller, "calls", callRef.id, "answerCandidates", "answer2"), candidate));
  await assertFails(getDoc(doc(outsider, "calls", callRef.id, "offerCandidates", "offer1")));
});

test("only the callee can decline a ringing call and either participant can end it", async () => {
  const chatId = await seedChat("caller_three", "callee_three");
  const caller = env.authenticatedContext("caller_three").firestore();
  const callee = env.authenticatedContext("callee_three").firestore();
  const callRef = doc(collection(caller, "calls"));
  await assertSucceeds(setDoc(callRef, callData(callRef.id, "caller_three", "callee_three", chatId)));
  await assertFails(updateDoc(doc(caller, "calls", callRef.id), {
    status: "declined", ended_by: "caller_three", ended_at: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(doc(callee, "calls", callRef.id), {
    status: "declined", ended_by: "callee_three", ended_at: serverTimestamp()
  }));

  const secondRef = doc(collection(caller, "calls"));
  await assertSucceeds(setDoc(secondRef, callData(secondRef.id, "caller_three", "callee_three", chatId)));
  await assertSucceeds(updateDoc(doc(caller, "calls", secondRef.id), {
    status: "ended", ended_by: "caller_three", ended_at: serverTimestamp()
  }));
});

test("calls are denied when either participant has blocked the other", async () => {
  const chatId = await seedChat("caller_four", "callee_four");
  const caller = env.authenticatedContext("caller_four").firestore();
  const callee = env.authenticatedContext("callee_four").firestore();
  const blockCaller = doc(caller, "users", "caller_four", "blocked", "callee_four");
  await assertSucceeds(setDoc(blockCaller, { blocked_at: serverTimestamp() }));
  const firstCall = doc(collection(caller, "calls"));
  await assertFails(setDoc(firstCall, callData(firstCall.id, "caller_four", "callee_four", chatId)));

  await assertSucceeds(deleteDoc(blockCaller));
  await assertSucceeds(setDoc(doc(callee, "users", "callee_four", "blocked", "caller_four"), {
    blocked_at: serverTimestamp()
  }));
  const secondCall = doc(collection(caller, "calls"));
  await assertFails(setDoc(secondCall, callData(secondCall.id, "caller_four", "callee_four", chatId)));
});

test("participants can delete ended-call ICE and scrub SDP descriptions", async () => {
  const chatId = await seedChat("caller_five", "callee_five");
  const caller = env.authenticatedContext("caller_five").firestore();
  const callee = env.authenticatedContext("callee_five").firestore();
  const callRef = doc(collection(caller, "calls"));
  await assertSucceeds(setDoc(callRef, callData(callRef.id, "caller_five", "callee_five", chatId)));
  const candidateRef = doc(caller, "calls", callRef.id, "offerCandidates", "cleanup1");
  await assertSucceeds(setDoc(candidateRef, {
    candidate: "candidate:cleanup", sdp_mid: "0", sdp_m_line_index: 0, created_at: serverTimestamp()
  }));
  await assertSucceeds(updateDoc(doc(callee, "calls", callRef.id), {
    status: "declined", ended_by: "callee_five", ended_at: serverTimestamp()
  }));
  await assertSucceeds(deleteDoc(doc(callee, "calls", callRef.id, "offerCandidates", "cleanup1")));
  await assertSucceeds(updateDoc(doc(caller, "calls", callRef.id), {
    offer_sdp: "", answer_sdp: ""
  }));
  const stored = await assertSucceeds(getDoc(doc(caller, "calls", callRef.id)));
  assert.equal(stored.data().offer_sdp, "");
  assert.equal(stored.data().answer_sdp, "");
});
