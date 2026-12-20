import { validateCallRequest, validateIceCandidate } from "./calls-validation.mjs";

const RING_TIMEOUT_MS = 45000;
const STUN_SERVERS = [{ urls: "stun:stun.l.google.com:19302" }];

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function callErrorMessage(error) {
  const name = error && error.name;
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Camera or microphone permission was denied. Check your phone or browser settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No usable microphone or camera was found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The microphone or camera is already being used by another app.";
  }
  return (error && error.message) || "The call could not start.";
}

export function createCallsController(options) {
  const {
    db, uid, username, firestore, requestMedia, onChange,
    PeerConnection = globalThis.RTCPeerConnection,
    MediaStreamConstructor = globalThis.MediaStream
  } = options;
  const {
    doc, collection, query, where, limit, onSnapshot,
    setDoc, updateDoc, addDoc, getDocs, writeBatch, serverTimestamp
  } = firestore;

  let active = null;
  let pendingIncoming = null;
  let incomingUnsub = null;
  let started = false;

  function emit(stage, extra = {}) {
    const a = active;
    const incoming = pendingIncoming;
    onChange({
      stage,
      callId: a ? a.callId : incoming ? incoming.callId : null,
      kind: a ? a.kind : incoming ? incoming.kind : null,
      direction: a ? (a.isCaller ? "outgoing" : "incoming") : "incoming",
      peer: a ? a.peer : incoming ? incoming.peer : null,
      localStream: a ? a.localStream : null,
      remoteStream: a ? a.remoteStream : null,
      muted: !!(a && a.muted),
      cameraEnabled: a ? a.cameraEnabled : false,
      ...extra
    });
  }

  function makeCandidatePayload(candidate) {
    const raw = candidate && typeof candidate.toJSON === "function" ? candidate.toJSON() : candidate;
    const data = {
      candidate: raw.candidate,
      sdp_mid: raw.sdpMid == null ? null : raw.sdpMid,
      sdp_m_line_index: raw.sdpMLineIndex == null ? 0 : raw.sdpMLineIndex
    };
    const checked = validateIceCandidate({
      candidate: data.candidate,
      sdpMid: data.sdp_mid,
      sdpMLineIndex: data.sdp_m_line_index
    });
    if (!checked.valid) return null;
    if (typeof raw.usernameFragment === "string" && raw.usernameFragment.length <= 128) {
      data.username_fragment = raw.usernameFragment;
    }
    return data;
  }

  function closePeer(a) {
    if (!a) return;
    if (a.timer) clearTimeout(a.timer);
    if (a.callUnsub) a.callUnsub();
    (a.candidateUnsubs || []).forEach((stop) => stop());
    if (a.pc) {
      a.pc.onicecandidate = null;
      a.pc.ontrack = null;
      a.pc.onconnectionstatechange = null;
      try { a.pc.close(); } catch {}
    }
    if (a.localStream) a.localStream.getTracks().forEach((track) => track.stop());
  }

  async function purgeSignaling(a) {
    if (!a || !a.docCreated || !a.callRef) return;
    for (const side of ["offerCandidates", "answerCandidates"]) {
      try {
        const candidates = await getDocs(collection(db, "calls", a.callId, side));
        if (!candidates.empty) {
          const batch = writeBatch(db);
          candidates.docs.forEach((item) => batch.delete(item.ref));
          await batch.commit();
        }
      } catch (error) {
        console.warn("Could not remove ended-call candidates:", error);
      }
    }
    try {
      await updateDoc(a.callRef, { offer_sdp: "", answer_sdp: "" });
    } catch (error) {
      console.warn("Could not clear ended-call SDP:", error);
    }
  }

  function finish(message) {
    const old = active;
    if (old && old.docReady && !old.docCreated && typeof old.docReady.reject === "function") {
      old.docReady.reject(new Error("Call ended before signaling began."));
    }
    closePeer(old);
    if (old) void purgeSignaling(old);
    active = null;
    pendingIncoming = null;
    emit("ended", { message: message || "Call ended" });
  }

  function failActive(message, error) {
    if (error) console.warn("Kakarot call error:", error);
    emit("error", { message: message || callErrorMessage(error) });
  }

  async function flushRemoteCandidates(a) {
    if (!a.pc || !a.pc.remoteDescription) return;
    while (a.pendingCandidates.length) {
      const candidate = a.pendingCandidates.shift();
      try { await a.pc.addIceCandidate(candidate); }
      catch (error) { console.warn("Could not add a remote call candidate:", error); }
    }
  }

  function listenForCandidates(a, side) {
    const stop = onSnapshot(collection(db, "calls", a.callId, side), (snapshot) => {
      if (active !== a || !a.pc) return;
      snapshot.docs.forEach((item) => {
        if (a.seenCandidates.has(item.id)) return;
        a.seenCandidates.add(item.id);
        const d = item.data();
        const candidate = {
          candidate: d.candidate,
          sdpMid: d.sdp_mid,
          sdpMLineIndex: d.sdp_m_line_index
        };
        if (d.username_fragment) candidate.usernameFragment = d.username_fragment;
        if (a.pc.remoteDescription) {
          a.pc.addIceCandidate(candidate).catch((error) => {
            console.warn("Could not add a remote call candidate:", error);
          });
        } else {
          a.pendingCandidates.push(candidate);
        }
      });
    }, (error) => failActive("Call connection signaling could not be loaded.", error));
    a.candidateUnsubs.push(stop);
  }

  function setupPeer(a) {
    if (typeof PeerConnection !== "function") {
      throw new Error("This browser or app version does not support WebRTC calls.");
    }
    const pc = new PeerConnection({ iceServers: STUN_SERVERS });
    a.pc = pc;
    a.candidateUnsubs = [];
    a.pendingCandidates = [];
    a.seenCandidates = new Set();
    a.remoteStream = MediaStreamConstructor ? new MediaStreamConstructor() : null;

    pc.onicecandidate = (event) => {
      if (!event.candidate || active !== a) return;
      const data = makeCandidatePayload(event.candidate);
      if (!data) return;
      const side = a.isCaller ? "offerCandidates" : "answerCandidates";
      a.docReady.promise.then(() => {
        if (active !== a) return;
        data.created_at = serverTimestamp();
        return addDoc(collection(db, "calls", a.callId, side), data);
      }).catch((error) => console.warn("Could not save a call candidate:", error));
    };

    pc.ontrack = (event) => {
      if (active !== a) return;
      if (event.streams && event.streams[0]) a.remoteStream = event.streams[0];
      else if (a.remoteStream && event.track) a.remoteStream.addTrack(event.track);
      emit(a.stage);
    };

    pc.onconnectionstatechange = () => {
      if (active !== a) return;
      if (pc.connectionState === "connected") {
        a.stage = "connected";
        if (a.timer) { clearTimeout(a.timer); a.timer = null; }
        emit("connected");
      } else if (pc.connectionState === "failed") {
        failActive("Could not establish a direct connection. This network may require a TURN relay.", null);
      }
    };

    a.localStream.getTracks().forEach((track) => pc.addTrack(track, a.localStream));
  }

  function watchCallDocument(a) {
    a.callUnsub = onSnapshot(a.callRef, async (snapshot) => {
      if (active !== a || !snapshot.exists()) return;
      const call = snapshot.data();
      if (call.status === "declined") {
        finish("Call declined");
        return;
      }
      if (call.status === "ended") {
        finish(call.ended_by === uid ? "Call ended" : "The other person ended the call");
        return;
      }
      if (a.isCaller && call.status === "accepted" && call.answer_sdp && !a.answerApplied) {
        a.answerApplied = true;
        try {
          await a.pc.setRemoteDescription({ type: "answer", sdp: call.answer_sdp });
          await flushRemoteCandidates(a);
          a.stage = "connecting";
          emit("connecting");
        } catch (error) {
          failActive("The other device returned an invalid call answer.", error);
        }
      }
    }, (error) => failActive("Call status could not be updated.", error));
  }

  async function startCall({ chatId, peer, kind }) {
    if (active || pendingIncoming) throw new Error("Finish the current call before starting another.");
    if (!peer || !peer.user_id || peer.user_id === uid) throw new Error("Choose a valid chat contact.");
    const a = {
      callId: "", callRef: null, chatId, peer, kind, isCaller: true,
      stage: "preparing", localStream: null, remoteStream: null,
      muted: false, cameraEnabled: kind === "video", candidateUnsubs: [],
      pendingCandidates: [], seenCandidates: new Set(), answerApplied: false
    };
    const ready = deferred();
    a.docReady = ready;
    ready.promise.catch(() => {});
    active = a;
    emit("preparing", { message: "Preparing your call…" });
    try {
      a.localStream = await requestMedia(kind);
      if (active !== a) { if (a.localStream) a.localStream.getTracks().forEach((track) => track.stop()); return null; }
      if (!a.localStream) throw new Error("Permission was not granted.");
      a.callRef = doc(collection(db, "calls"));
      a.callId = a.callRef.id;
      setupPeer(a);
      const offer = await a.pc.createOffer();
      await a.pc.setLocalDescription(offer);
      if (active !== a) return null;
      const offerSdp = a.pc.localDescription && a.pc.localDescription.sdp;
      const validation = validateCallRequest({
        chatId, callerId: uid, calleeId: peer.user_id, kind, offerSdp
      });
      if (!validation.valid) throw new Error("The call setup data is invalid: " + validation.reason);
      await setDoc(a.callRef, {
        call_id: a.callId,
        chat_id: chatId,
        caller_id: uid,
        callee_id: peer.user_id,
        caller_username: String(username || "Kakarot user").slice(0, 32),
        kind,
        status: "ringing",
        offer_sdp: offerSdp,
        answer_sdp: "",
        created_at: serverTimestamp(),
        answered_at: null,
        ended_at: null,
        ended_by: ""
      });
      a.docCreated = true;
      ready.resolve();
      if (active !== a) {
        await updateDoc(a.callRef, { status: "ended", ended_by: uid, ended_at: serverTimestamp() }).catch(() => {});
        void purgeSignaling(a);
        return null;
      }
      a.stage = "ringing";
      emit("ringing", { message: "Calling " + (peer.username || "your contact") + "…" });
      watchCallDocument(a);
      listenForCandidates(a, "answerCandidates");
      a.timer = setTimeout(() => {
        if (active === a && a.stage !== "connected") void hangup("No answer");
      }, RING_TIMEOUT_MS);
      return a.callId;
    } catch (error) {
      ready.reject(error);
      finish(callErrorMessage(error));
      throw error;
    }
  }

  async function accept(callId) {
    const incoming = pendingIncoming;
    if (!incoming || incoming.callId !== callId || active) throw new Error("This incoming call is no longer available.");
    const a = {
      callId: incoming.callId,
      callRef: incoming.callRef,
      docCreated: true,
      chatId: incoming.chat_id,
      peer: incoming.peer,
      kind: incoming.kind,
      isCaller: false,
      stage: "connecting",
      localStream: null,
      remoteStream: null,
      muted: false,
      cameraEnabled: incoming.kind === "video",
      candidateUnsubs: [],
      pendingCandidates: [],
      seenCandidates: new Set(),
      answerApplied: false
    };
    a.docReady = { promise: Promise.resolve() };
    active = a;
    pendingIncoming = null;
    emit("connecting", { message: "Connecting…" });
    try {
      a.localStream = await requestMedia(a.kind);
      if (active !== a) { if (a.localStream) a.localStream.getTracks().forEach((track) => track.stop()); return false; }
      if (!a.localStream) throw new Error("Permission was not granted.");
      setupPeer(a);
      await a.pc.setRemoteDescription({ type: "offer", sdp: incoming.offer_sdp });
      if (active !== a) return false;
      await flushRemoteCandidates(a);
      listenForCandidates(a, "offerCandidates");
      const answer = await a.pc.createAnswer();
      await a.pc.setLocalDescription(answer);
      if (active !== a) return false;
      await updateDoc(a.callRef, {
        status: "accepted",
        answer_sdp: a.pc.localDescription && a.pc.localDescription.sdp,
        answered_at: serverTimestamp()
      });
      watchCallDocument(a);
      a.stage = "connecting";
      emit("connecting");
      return true;
    } catch (error) {
      try {
        await updateDoc(a.callRef, {
          status: "declined", ended_by: uid, ended_at: serverTimestamp()
        });
      } catch {}
      finish(callErrorMessage(error));
      throw error;
    }
  }

  async function decline(callId) {
    const incoming = pendingIncoming;
    if (!incoming || incoming.callId !== callId) return false;
    pendingIncoming = null;
    try {
      await updateDoc(incoming.callRef, {
        status: "declined", ended_by: uid, ended_at: serverTimestamp()
      });
      void purgeSignaling(incoming);
      emit("ended", { message: "Call declined" });
      return true;
    } catch (error) {
      emit("ended", { message: "Could not decline the call. It may have already ended." });
      console.warn("Could not decline call:", error);
      return false;
    }
  }

  async function hangup(message = "Call ended") {
    const a = active;
    if (!a) return false;
    try {
      if (a.callRef && a.docCreated) {
        await updateDoc(a.callRef, {
          status: "ended", ended_by: uid, ended_at: serverTimestamp()
        });
      }
    } catch (error) {
      console.warn("Could not update call end status:", error);
    }
    if (active === a) finish(message);
    return true;
  }

  function toggleMute() {
    if (!active || !active.localStream) return false;
    const tracks = active.localStream.getAudioTracks();
    if (!tracks.length) return false;
    const next = tracks.some((track) => track.enabled);
    tracks.forEach((track) => { track.enabled = !next; });
    active.muted = next;
    emit(active.stage);
    return active.muted;
  }

  function toggleCamera() {
    if (!active || !active.localStream || active.kind !== "video") return false;
    const tracks = active.localStream.getVideoTracks();
    if (!tracks.length) return false;
    const next = tracks.some((track) => track.enabled);
    tracks.forEach((track) => { track.enabled = !next; });
    active.cameraEnabled = !next;
    emit(active.stage);
    return active.cameraEnabled;
  }

  function start() {
    if (started || !uid) return;
    started = true;
    incomingUnsub = onSnapshot(query(
      collection(db, "calls"),
      where("callee_id", "==", uid),
      limit(20)
    ), (snapshot) => {
      if (active) return;
      const ringing = snapshot.docs.find((item) => {
        const d = item.data();
        const created = d.created_at && typeof d.created_at.toMillis === "function" ? d.created_at.toMillis() : 0;
        return d.status === "ringing" && created > Date.now() - (RING_TIMEOUT_MS + 15000);
      });
      if (ringing) {
        const d = ringing.data();
        if (!pendingIncoming || pendingIncoming.callId !== ringing.id) {
          pendingIncoming = {
            ...d,
            callId: ringing.id,
            callRef: ringing.ref,
            docCreated: true,
            peer: { user_id: d.caller_id, username: d.caller_username || "Kakarot user" }
          };
          emit("incoming", { message: "Incoming " + d.kind + " call" });
        }
      } else if (pendingIncoming) {
        pendingIncoming = null;
        emit("ended", { message: "This call is no longer available." });
      }
    }, (error) => console.warn("Incoming call listener failed:", error));
  }

  function destroy() {
    if (incomingUnsub) incomingUnsub();
    incomingUnsub = null;
    started = false;
    const a = active;
    if (a) {
      closePeer(a);
      active = null;
    }
    pendingIncoming = null;
    emit("idle");
  }

  return {
    start,
    startCall,
    accept,
    decline,
    hangup,
    toggleMute,
    toggleCamera,
    destroy
  };
}
