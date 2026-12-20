# Module 9 — Security hardening

## Changes

- Profile documents can still be fetched by document ID for existing chat/profile views. Collection searches must now include a query limit of 10 or fewer. The username-prefix search is limited to 10 and email-hash lookup to 1.
- Reports are write-only. A report must contain only the five expected fields, be submitted by the authenticated reporter, identify the other participant in an existing direct chat, use a non-empty reason no longer than 500 characters, and use a server timestamp.
- Storage uploads still use the existing private `chat_uploads/{chatId}/{uid}/{fileName}` layout, 15 MiB size cap, and member/uploader checks. Image and audio MIME types are now allow-listed; SVG/SVGZ and generic active image/document types are excluded.
- Attachment links are rendered only for HTTPS Firebase Storage URLs under the chat upload object namespace. When an object path is present, the URL must point to that exact path. Unsafe or legacy malformed URLs are shown as unavailable rather than turned into clickable links.
- Report input is trimmed and empty reports are rejected in the UI.
- No account documents, chat records, message history, or files are deleted or migrated by this module.

## Verification

The security test suites cover safe file MIME types, SVG rejection, attachment URL/path matching, bounded profile queries, strict report validation, and unsafe HTML rendering patterns. The Firestore emulator suite verifies bounded profile reads and accepted/rejected report writes.

Run locally:

```sh
npm install --no-save firebase-tools firebase@11.10.0 @firebase/rules-unit-testing@4.0.1
node --test tests/security.test.mjs
npx firebase emulators:exec --only firestore --project demo-kakarot-chat "node --test tests/security-emulator.test.mjs"
```

## Deploy rules

After reviewing the updated rules, deploy them to the existing Firebase project:

```sh
firebase use kakarot-chat
firebase deploy --only firestore:rules,storage
```

The source changes in GitHub do not publish Firebase rules automatically. Existing signed-in users continue to use the same Firebase Auth accounts, and existing direct-chat documents and message history remain in place.

## Remaining security work / limitations

- Firebase App Check is not configured or enforced in this repository. It should be configured for the actual web domain and Android app, verified in monitor mode, and only then enforced from Firebase Console to avoid locking out legitimate users.
- A limit of 10 bounds each profile search request, but it is not a complete anti-scraping or per-user rate-limit system. Strong abuse throttling requires a trusted backend.
- Reports have strict shape and chat-membership validation but no server-side per-user report-rate limit or moderation dashboard.
- FCM device-token registration still has no trusted message-sending backend. Do not treat saved tokens as proof that background push notifications are being delivered.
- Calls still have no TURN relay; network conditions may prevent some peer connections. TURN credentials need a trusted backend.
- Private password-protected rooms still require server-side verification; client-only password checks are not secure.
- This module does not claim that Firebase rules are deployed or that two-device testing has been completed.
