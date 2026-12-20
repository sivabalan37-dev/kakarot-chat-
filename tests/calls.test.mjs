import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  CALL_KINDS, CALL_STATUSES, MAX_CALL_SDP_LENGTH, MAX_ICE_CANDIDATE_LENGTH,
  validateCallRequest, canAcceptCall, canDeclineCall, canEndCall, validateIceCandidate
} from "../calls-validation.mjs";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const callModule = await readFile(new URL("../calls.js", import.meta.url), "utf8");
const permissions = await readFile(new URL("../permissions.js", import.meta.url), "utf8");
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");

test("call request accepts only a valid direct chat and audio/video offer", () => {
  const valid = { chatId: "alice_bob", callerId: "alice", calleeId: "bob", kind: "video", offerSdp: "v=0\\r\\n" };
  assert.deepEqual(validateCallRequest(valid), { valid: true });
  assert.equal(validateCallRequest({ ...valid, kind: "screen" }).valid, false);
  assert.equal(validateCallRequest({ ...valid, calleeId: "alice" }).valid, false);
  assert.equal(validateCallRequest({ ...valid, offerSdp: "x".repeat(MAX_CALL_SDP_LENGTH + 1) }).valid, false);
});

test("call transitions are restricted to the correct participant and current state", () => {
  const ringing = { caller_id: "alice", callee_id: "bob", status: "ringing", kind: "audio", offer_sdp: "v=0" };
  assert.equal(canAcceptCall(ringing, "bob"), true);
  assert.equal(canAcceptCall(ringing, "alice"), false);
  assert.equal(canDeclineCall(ringing, "bob"), true);
  assert.equal(canDeclineCall({ ...ringing, status: "accepted" }, "bob"), false);
  assert.equal(canEndCall(ringing, "alice"), true);
  assert.equal(canEndCall(ringing, "mallory"), false);
  assert.equal(canEndCall({ ...ringing, status: "declined" }, "alice"), false);
});

test("ICE candidates are bounded and validated", () => {
  assert.equal(validateIceCandidate({ candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 }).valid, true);
  assert.equal(validateIceCandidate({ candidate: "x".repeat(MAX_ICE_CANDIDATE_LENGTH + 1) }).valid, false);
  assert.equal(validateIceCandidate({ candidate: "candidate:1", sdpMLineIndex: -1 }).valid, false);
  assert.equal(validateIceCandidate({ candidate: "" }).valid, false);
});

test("call implementation requests media only from the call flow and includes lifecycle controls", () => {
  assert.match(callModule, /RTCPeerConnection/);
  assert.match(callModule, /offerCandidates/);
  assert.match(callModule, /answerCandidates/);
  assert.match(callModule, /toggleMute/);
  assert.match(callModule, /toggleCamera/);
  assert.match(permissions, /requestCallMedia/);
  assert.match(app, /id="voiceCall"/);
  assert.match(app, /id="videoCall"/);
});

test("Firestore rules make SDP and ICE participant-only with role-specific writes", () => {
  assert.match(rules, /match \/calls\/{callId}/);
  assert.match(rules, /allow get: if isCallParticipant\(callId\)/);
  assert.match(rules, /get\(callPath\(callId\)\)\.data\.caller_id == request\.auth\.uid/);
  assert.match(rules, /get\(callPath\(callId\)\)\.data\.callee_id == request\.auth\.uid/);
  assert.match(rules, /offerCandidates/);
  assert.match(rules, /answerCandidates/);
});

test("call constants expose supported types and bounded signaling sizes", () => {
  assert.deepEqual(CALL_KINDS, ["audio", "video"]);
  assert.deepEqual(CALL_STATUSES, ["ringing", "accepted", "declined", "ended"]);
  assert.equal(MAX_CALL_SDP_LENGTH, 100000);
  assert.equal(MAX_ICE_CANDIDATE_LENGTH, 2048);
});
