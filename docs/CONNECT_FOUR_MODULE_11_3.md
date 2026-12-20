# Module 11.3 — Connect Four

## Included
- Local two-player pass-and-play on one device.
- Seven column drop controls and a 6×7 board with gravity.
- Red and yellow turns, horizontal/vertical/diagonal four-in-a-row detection, draw detection, full-column rejection, and winning-disc highlight.
- Round score for Red, Yellow, and draws; next round alternates the starter; reset match clears scores.
- Accessible column controls and board status announcements.

## Privacy and scope
The game is local to the current device/session. It does not create Firestore documents, upload files, or change account/chat data. Online multiplayer and persistent game scores are not included.

## Validation
Run `node --test tests/connect-four.test.mjs` and the repository onboarding test workflow.
