export const CALL_KINDS = Object.freeze(["audio", "video"]);
export const CALL_STATUSES = Object.freeze(["ringing", "accepted", "declined", "ended"]);
export const MAX_CALL_SDP_LENGTH = 100000;
export const MAX_ICE_CANDIDATE_LENGTH = 2048;

function boundedString(value, max) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

export function validateCallRequest({ chatId, callerId, calleeId, kind, offerSdp }) {
  if (!boundedString(chatId, 256) || !boundedString(callerId, 128) || !boundedString(calleeId, 128)) {
    return { valid: false, reason: "invalid-participants" };
  }
  if (callerId === calleeId || chatId !== [callerId, calleeId].sort().join("_")) {
    return { valid: false, reason: "invalid-chat" };
  }
  if (!CALL_KINDS.includes(kind)) return { valid: false, reason: "invalid-kind" };
  if (!boundedString(offerSdp, MAX_CALL_SDP_LENGTH)) return { valid: false, reason: "invalid-offer" };
  return { valid: true };
}

export function canAcceptCall(call, uid) {
  return !!call && call.status === "ringing" && call.callee_id === uid &&
    boundedString(call.offer_sdp, MAX_CALL_SDP_LENGTH) && CALL_KINDS.includes(call.kind);
}

export function canDeclineCall(call, uid) {
  return !!call && call.status === "ringing" && call.callee_id === uid;
}

export function canEndCall(call, uid) {
  return !!call && ["ringing", "accepted"].includes(call.status) &&
    (call.caller_id === uid || call.callee_id === uid);
}

export function validateIceCandidate(candidate) {
  if (!candidate || !boundedString(candidate.candidate, MAX_ICE_CANDIDATE_LENGTH)) {
    return { valid: false, reason: "invalid-candidate" };
  }
  if (candidate.sdpMid != null && (typeof candidate.sdpMid !== "string" || candidate.sdpMid.length > 64)) {
    return { valid: false, reason: "invalid-sdp-mid" };
  }
  if (candidate.sdpMLineIndex != null && (!Number.isInteger(candidate.sdpMLineIndex) ||
      candidate.sdpMLineIndex < 0 || candidate.sdpMLineIndex > 255)) {
    return { valid: false, reason: "invalid-sdp-line-index" };
  }
  return { valid: true };
}
