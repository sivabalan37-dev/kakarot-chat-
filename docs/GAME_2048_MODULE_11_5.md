# Module 11.5 — 2048

## Included

- Single-player 4×4 number puzzle with two starting tiles.
- Mobile controls using four on-screen directional buttons.
- Keyboard controls using arrow keys or W/A/S/D.
- Equal adjacent tiles merge once per move.
- Merge values add to the score. A new 2 or 4 tile appears only after a board-changing move.
- Win state when a 2048 tile is created, with an explicit Continue option.
- Game-over detection when the board is full and no adjacent equal tiles can merge.
- Restart control and a best score stored locally under the versioned key kakarot.2048.best.v1.

## Files

- game-2048-logic.mjs — UI-independent board and move rules.
- game-2048-game.mjs — accessible controller, keyboard and touch controls, score display.
- tests/game-2048.test.mjs — movement, merges, spawning, win and game-over tests.

## Data and privacy

The game is local to the current device. Board state and score are not written to Firestore, chat records, account profiles, or file storage. Only the best score is kept in this browser's local storage. Clearing app/browser storage resets that best score.

## Verification

The repository test workflow checks JavaScript syntax, runs the standalone game tests, and runs the existing Firestore emulator suites. Android packaging remains separately dependent on the valid Firebase Android configuration secret.
