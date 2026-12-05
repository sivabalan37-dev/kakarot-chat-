# Voice/video calling and private 15 MB file sharing

This feature branch adds the Flutter chat conversation screen, one-to-one voice/video calling, and cloud attachment transfer. It is based on `flutter-migration`; it does not modify production `main`.

## Implemented in this branch

- Chat list and user-search results open one-to-one Firestore conversations using the existing legacy-compatible `chats` and `messages` collection shapes.
- Voice/video call invitations are stored in `calls/{callId}`. The callee sees an in-app accept/decline prompt while Kakarot Chat is open.
- WebRTC uses microphone media for voice calls and camera + microphone for video calls. Kakarot Chat explains the requested permissions before Android requests them.
- Call controls include mute/unmute, camera on/off, and end call.
- File selection asks for confirmation before upload, enforces a 15 MB maximum, and uses Firebase Storage resumable upload tasks with progress, pause, resume, and cancel.
- The receiving participant must choose **Accept and download**. The app puts the temporary copy in the app's cache directory, not Gallery or Downloads. Temporary copies are deleted when the conversation screen closes; users can also delete a copy from the attachment card.
- Firestore and Storage rules in this branch restrict calls, signalling and files to authenticated chat participants.

## Existing account and data compatibility

- The app continues to initialize the existing Firebase project selected by the Android configuration and uses Firebase Auth's signed-in UID.
- Conversation IDs remain the existing sorted `uid_uid` form; messages remain in the existing top-level `messages` collection.
- No Firebase user, existing chat, message, or Storage object is deleted or migrated by these changes.
- This feature branch is not merged into `main`, and its Firebase rules have not been deployed.

## Required setup before end-to-end use

1. Confirm the Flutter app and Android `google-services.json` point to the same intended Firebase project. The migration workflow validates a specific project and Android package; check the Firebase Console before deploying anything.
2. Check that the Firebase project is on the **Blaze** billing plan and has Storage enabled. Large transfers consume storage and network egress and can incur charges. A 15 MB per-file maximum still uses Firebase Storage and may incur storage and network charges.
3. Back up Firestore and export/record the existing Storage rules before deploying the branch's rules.
4. Review and test `firestore.rules` and `storage.rules` in the Firebase Emulator Suite, then deploy only to the confirmed project:
   ```bash
   firebase use <confirmed-project-id>
   firebase deploy --only firestore:rules,storage
   ```
5. For reliable calls across restrictive mobile networks, configure a TURN service and add its authenticated ICE server credentials to `call_screen.dart`. The current example has a public STUN server only; some networks will not establish peer-to-peer media using STUN alone.
6. Push notifications for incoming calls while the app is closed/backgrounded are not included yet. The incoming-call prompt currently works while Kakarot Chat is running in the foreground.
7. Test on two physical Android devices with two existing test accounts: call accept/reject, permission denied, voice, video, mute, camera toggle, call end, interrupted network, small file, large file, pause/resume, cancel, declined download, temporary cleanup, and access from a non-member account.

## Important release status

This is an implementation branch, not a production-ready replacement release. Do not merge it into production or distribute an updated APK until CI passes, Firestore/Storage rules are reviewed and deployed to the correct project, TURN is configured, incoming-call notifications are added as needed, and two-device tests pass.
