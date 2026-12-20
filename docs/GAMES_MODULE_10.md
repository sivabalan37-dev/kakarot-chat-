# Module 10 — Game shell

## What is included

- A new Game Library screen reachable from the signed-in home header.
- A catalogue of 13 classic game concepts grouped under Arcade, Puzzle, Board, and Cards.
- Search by game title, genre, description, and tags.
- All / Solo / 2-player filters.
- A detail preview showing the selected game's description and player mode.
- A clear, disabled launch placeholder. A game is shown as coming soon until its playable game module is integrated.

## Game catalogue

1. Snake — solo arcade
2. Tic-Tac-Toe — two-player board
3. Connect Four — two-player board
4. Memory Match — solo or two-player puzzle
5. 2048 — solo number puzzle
6. Mine Finder — solo logic puzzle
7. Sudoku — solo number puzzle
8. Block Drop — solo arcade puzzle
9. Paddle Rally — solo or two-player arcade
10. Brick Breaker — solo arcade
11. Checkers — two-player board
12. Chess — two-player board
13. Solitaire — solo cards

## Architecture and data

The catalogue is defined in `games.mjs`. Its pure helpers are independently tested. The current shell is client-only and does not write to Firestore, Storage, or user profile documents. It does not introduce game-progress storage, room matchmaking, online game sessions, or game invitations yet.

The Game Library is a separate screen. Leaving it returns to the home screen. Opening it does not change the active chat, room membership, authentication session, call signaling, or message history.

## Verification

The CI workflow checks the games module syntax and runs `tests/games.test.mjs` along with the existing application test suites. The Android packaging workflow copies `games.mjs` into the Capacitor web bundle.

## Scope boundary

This module builds the lobby and shared navigation framework only. The game controls, game loops, scoring, persistence, multiplayer synchronization, room invitations, and game-specific tests will be added in the subsequent game modules. The Play control remains disabled until a playable module is integrated, so the interface does not imply that unfinished games already work.
