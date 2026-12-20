# Module 11.2 — Tic-Tac-Toe

## Playable features

- Local two-player pass-and-play on one device.
- Nine-button 3 × 3 board with accessible square labels.
- Alternating X and O turns.
- Win detection for all 8 rows, columns and diagonals.
- Draw detection when the board is full.
- Winning cells highlighted after a win.
- Round scoreboard for X, O and draws.
- New round alternates which player starts.
- Reset match clears the scoreboard.
- Back navigation returns to the Game Library and destroys the game controller.

## Architecture

- `tic-tac-toe-logic.mjs` contains pure deterministic state functions used by tests.
- `tic-tac-toe-game.mjs` manages the board UI and local match scoreboard.
- `index.html` integrates the screen and enables Tic-Tac-Toe from the Game Library.
- The game does not read or write Firestore, Storage, account profiles, rooms, calls, or chat history.

## Controls

Tap any empty square to place the current player's mark. X and O take turns on the same device. Use **Next round** after a result, or **Reset match** to clear all scores.

## Tests

The unit tests verify turn order, occupied/invalid cells, row/column/diagonal wins, O wins, post-win move rejection, draws, and app integration.

## Scope

This is local pass-and-play. Online matchmaking, invitations, remote synchronization, and cloud score storage are not part of this module.
