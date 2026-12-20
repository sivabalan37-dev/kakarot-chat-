# Module 11.7 — Sudoku

## Included
- Offline single-player 9×9 Sudoku board with bold 3×3 box boundaries.
- New puzzles are generated from a valid randomized completed grid.
- The generator removes clues only when a backtracking solution counter confirms the puzzle still has exactly one solution.
- Select a cell and enter digits 1–9 with the on-screen number pad or a physical keyboard.
- Given clues cannot be changed. Erase clears an entered value.
- Duplicate entries are highlighted across rows, columns and 3×3 boxes.
- Restart restores the same puzzle; New puzzle creates another puzzle.
- Completion is checked against the generated solution.
- Game state remains local to the device; no chat, profile, Firestore or Storage data is accessed.

## Files
- \`sudoku-logic.mjs\` — puzzle generation, uniqueness solver, selection, entry, conflict detection and reset logic.
- \`sudoku-game.mjs\` — accessible screen controller and number-pad interactions.
- \`tests/sudoku.test.mjs\` — logic and app integration tests.

## Verification
Run:

\`\`\`sh
node --check sudoku-logic.mjs
node --check sudoku-game.mjs
node --test tests/sudoku.test.mjs
\`\`\`

The Android build workflow also syntax-checks and runs the Sudoku tests before packaging the web assets.
