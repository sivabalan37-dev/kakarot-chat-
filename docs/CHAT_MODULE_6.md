# Chat module (Module 6)

## Included

- Real-time one-to-one messaging on the existing Firebase/Firestore collections, preserving account IDs and chat IDs.
- A new chat and its first message are written in one Firestore batch.
- The latest 50 messages load in real time; a button fetches 50 older messages at a time.
- Sent, delivered and read timestamps.
- Sender-only editing of text messages for up to 15 minutes.
- Sender-only delete-for-everyone, with attachment metadata cleared and the Storage object removed when the sender owns it.
- Per-account delete-for-me.
- Attachment validation before upload, a 15 MB cap, and stored Firebase object paths.
- Firestore blocks sending in either direction when either participant has blocked the other.
- Firebase Storage reads are limited to chat members; deletion is limited to the uploader.

## Firestore index and deployment

The paginated query filters by `chat_id` and sorts by `sent_at` descending. Its composite index is declared in `firestore.indexes.json` and referenced from `firebase.json`.

Deploy the database rules, index configuration and Storage rules to Firebase project `kakarot-chat`:

```sh
firebase use kakarot-chat
firebase deploy --only firestore:rules,firestore:indexes,storage
```

The composite index may need to finish building before the paginated query works in production.

## Limits and behavior

- Text messages: up to 4,000 characters.
- Attachments: up to 15 MB, with allowed image, audio, MP4, text, PDF, ZIP or Office MIME types.
- Only text-only messages can be edited, and only within 15 minutes of sending.
- Delete-for-me hides a message only from the current account.
- Delete-for-everyone is limited to the original sender.
- This module does not claim end-to-end encryption. The Terms screen states that messages are stored in Firebase and are not secret from the service provider.

## Verification

Automated tests cover validation, member-only reads, atomic first-message creation, both block directions, receipts, editing, deletion and attachment metadata. Emulator tests do not replace testing on two real signed-in devices.

## Manual two-account test

1. Sign in on two devices with separate accounts and start a direct chat.
2. Send text in both directions, close and reopen the chat, and confirm messages load.
3. Scroll up and use **Load older messages** to fetch earlier pages.
4. Confirm sent and read indicators update.
5. Edit a recent text message from the sender account; try editing from the other account and after the 15-minute window.
6. Delete a message for yourself and confirm it remains visible to the other participant.
7. Delete a message for everyone and confirm both devices show the deleted-message placeholder.
8. Send an image and a PDF; delete one for everyone and confirm its file is removed.
9. Block each direction in turn and confirm new messages are rejected while the block is active.
10. Confirm existing chat history remains visible and one-to-one chat IDs have not changed.
