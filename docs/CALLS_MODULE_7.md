# Kakarot Chat — Module 7: Voice and Video Calls

## Implemented

- One-to-one audio and video calls from an existing direct chat.
- Incoming call prompt while the recipient is signed in and the app is open.
- Accept, decline, end-call, mute/unmute microphone, and turn the camera on/off.
- The caller creates a WebRTC offer; the recipient returns an answer. Firestore carries signaling only.
- Each call uses separate caller-offer and callee-answer ICE candidate subcollections.
- Microphone and camera explanation dialogs appear only after the user starts or accepts a call. The live stream is requested once and passed to WebRTC.
- Local and remote video previews for video calls; remote audio playback for voice calls.
- A 45-second unanswered-call timeout.
- When a call ends, both participants may delete ICE candidate documents and clear the stored SDP offer/answer. Call metadata remains as a minimal terminal record.

## Architecture and limitations

Calls use browser WebRTC peer-to-peer media. Firestore stores call state, SDP descriptions, and ICE candidates; it does not carry the audio/video stream. The current controller has a public STUN server configured, but **no TURN relay**. Calls may connect directly on some Wi-Fi/mobile networks and fail on restrictive NATs, carrier networks, or firewalls. Reliable cross-network calling requires a TURN service and protected TURN credentials issued by a trusted backend. No TURN credentials are included or invented in this module.

Incoming call ringing is delivered through a live Firestore listener while the recipient is signed in with the app open. This module does not yet provide background incoming-call push notifications, group calls, call history UI, speaker selection, or camera switching. A test on two physical Android devices is still required.

## Security rules

The Firestore rules require an authenticated caller and a pre-existing one-to-one chat containing both participants. Calls are denied if either user has blocked the other. Only the two participants can read call documents and signaling candidates. Only the caller can create offer candidates; only the callee can create answer candidates. Only the callee can accept or decline; either participant can end a call. Candidate writes stop after the call ends, and only participants can remove terminal-call candidates or clear the stored SDP.

Deploy the updated rules to the `kakarot-chat` Firebase project:

```sh
firebase use kakarot-chat
firebase deploy --only firestore:rules
```

## Verification

CI runs:

- Call validation and controller/UI tests in `tests/calls.test.mjs`.
- Firestore emulator tests in `tests/calls-emulator.test.mjs`, covering participant-only reads, call creation, role-limited accept/decline, candidate ownership, block enforcement, ending, and signaling cleanup.
- Syntax checks for `calls.js`, `calls-validation.mjs`, the permissions module, and the inline app module.

After deploying rules, sign in with two different Firebase accounts on two phones. Open the direct chat, test an audio call and then a video call, accept/decline, mute/unmute, camera on/off, and hang up from both sides. Repeat on different networks to identify where a TURN relay is required.

## Android permissions

The Android build declares `CAMERA`, `RECORD_AUDIO`, and `MODIFY_AUDIO_SETTINGS` for WebView media capture. Capacitor's Android WebChromeClient routes WebView camera/microphone requests through Android permission prompts. The user-facing explanation dialog is shown before the browser requests the actual live stream.

The current Android workflow still validates the Firebase native sign-in configuration. An APK is not considered build-ready until the repository's `GOOGLE_SERVICES_JSON` or `GOOGLE_SERVICES_JSON_BASE64` GitHub Actions secret contains the correct `kakarot-chat` configuration for package `com.kakarot.chat`.
