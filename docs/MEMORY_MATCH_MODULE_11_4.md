# Module 11.4 — Memory Match

## Included
- Single-player 4×4 matching board with eight symbol pairs.
- Cards reveal on tap; matching pairs stay visible and mismatches turn back after a short pause.
- Move counter, matched-pair progress, win message, and restart.
- Accessible card labels and touch-friendly controls.

## Privacy and scope
The game is local to the current device/session. It does not write to Firestore, upload files, or change account/chat data. The deck is freshly shuffled when a new game starts; scores are not uploaded or persisted.

## Validation
Run `node --test tests/memory-match.test.mjs` and the repository onboarding test workflow.
