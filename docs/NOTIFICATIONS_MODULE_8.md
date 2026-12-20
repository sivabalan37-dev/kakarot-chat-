# Kakarot Chat — Module 8: Notifications

## Implemented

- A private in-app notification inbox with an unread badge.
- New one-to-one text messages create an inbox notification for the recipient in the same Firestore batch as the message.
- File and image attachment messages also create inbox notifications in the same batch.
- Selecting an alert marks it read and opens the corresponding direct chat.
- The inbox listens only to the signed-in user's own notification subcollection.
- Firestore rules bind each new notification to a real message created by the authenticated sender for that recipient. Only the recipient can read or mark it read.

## Scope and delivery limitations

This module currently delivers **in-app message notifications** while the user is signed in and the app is running. It does not yet send remote push notifications while the app is closed or in the background. The existing Capacitor/Firebase Messaging code can register a device token, but there is no trusted FCM sender service in this repository. Saving a token alone does not deliver a push. A future backend (for example, a secured Firebase Cloud Function or equivalent service) must validate events and send FCM messages without exposing server credentials in the app.

Room invitations, game invitations, and missed-call alerts are not yet generated as inbox notification types. The notification schema is intentionally restricted to message alerts in this module.

## Security and privacy

- Notification records live at `users/{recipientUid}/notifications/{notificationId}`.
- A sender can create an alert only when the referenced message exists after the same Firestore write and its sender, receiver, and chat match the notification.
- Only the recipient can list/read their notifications or mark an unread item as read.
- The preview is limited to 120 characters. Notifications do not copy attachment URLs or file contents.
- Users can delete their own notification records.

Deploy the updated rules:

```sh
firebase use kakarot-chat
firebase deploy --only firestore:rules
```

## Verification

CI checks the notification inbox UI, text/attachment notification creation, and Firestore ownership rules. Emulator tests cover recipient-only reads, recipient-only read updates, and rejecting a forged alert linked to another user's message.

After deployment, sign in with two accounts on separate devices, send a text message and an attachment, then confirm the recipient sees an unread badge, opens the correct chat from the inbox, and the badge clears after the alert is read.
