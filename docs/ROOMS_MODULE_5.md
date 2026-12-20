# Rooms module (Module 5)

## Included in this repository commit

- Public room creation with a 1–40 character name and a 2–50 member limit.
- Six-character room codes using an unambiguous 32-character alphabet.
- Collision-safe code allocation using a Firestore transaction and a dedicated `room_codes` mapping.
- Joining by code, with transactionally updated membership counts and per-user room indexes.
- Five room-join attempts per signed-in user per ten-minute window, checked in the membership transaction. Known code documents remain readable to authenticated users; direct read-abuse and per-IP throttling require a trusted backend or edge layer.
- Room expiry options of 1 hour, 24 hours or 7 days; expired rooms reject new joins and messages.
- Member-only room and message reads, member-only message sending, owner removal, room closure, and leaving.
- Existing one-to-one `chats` and `messages` collections are unchanged.

## Important security boundary

Private rooms are not enabled in this release. The current app has no trusted room-authentication backend that can verify a password without exposing a reusable password verifier to clients. A client-only password or a readable Firestore hash would not provide real protection. The UI therefore supports public rooms only and explicitly explains this limitation.

The optional `cloud_server.js` process is currently an encrypted message relay, not a Firebase-authenticated room-membership service. It must not be treated as the private-room verifier without adding and deploying authenticated server endpoints.

## Deploy Firestore rules

Deploy the updated repository rules to Firebase project `kakarot-chat` before testing rooms:

```sh
firebase use kakarot-chat
firebase deploy --only firestore:rules
```

## Manual two-account test

1. Sign in with account A and create a public room with a member limit of 2.
2. Copy the six-character code and join from account B.
3. Send messages from both accounts and confirm both receive live updates.
4. Confirm a room stops accepting joins and messages after its expiry time.
4. Try joining a full room with a third account; it must be rejected.
5. Confirm a non-member cannot read the room, members list, or messages.
6. Confirm only the owner can remove other members or close the room.
7. Confirm leaving removes the room from that account's room list.
8. Confirm the existing one-to-one chat list and messages still work.

The Firestore rules enforce per-user attempt throttling. Per-IP throttling is not provided by direct Firestore access; that requires a trusted backend or another edge enforcement layer.

Automated tests verify the room-code helpers, UI hooks and security-rule structure. They do not replace Firebase Emulator or two-device integration tests.
