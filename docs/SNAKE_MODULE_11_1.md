# Module 11.1 — Snake

## Playable features

- 20 × 20 grid with a growing snake and food items.
- Ten points for each food item.
- Wall and self-collision game-over rules.
- Keyboard controls: arrow keys or W/A/S/D.
- On-screen directional buttons for touch devices.
- Pause/resume and restart controls.
- Best score saved locally on the device under a versioned game-only key.
- Automatic pause when the app moves into the background.
- Back navigation returns to the Game Library and stops the game timer.

## Architecture

- `snake-logic.mjs` contains deterministic game-state functions used by tests.
- `snake-game.mjs` renders the canvas and attaches the controls.
- `index.html` integrates the Snake screen and enables its Play button. Other catalogue entries remain visibly unavailable until their own modules are implemented.
- No Firestore, Firebase Storage, chat history, user profile, or room data is read or written by Snake.

## Controls

| Action | Control |
|---|---|
| Move | On-screen arrow buttons |
| Move | Keyboard arrows or W/A/S/D |
| Pause/resume | Pause button or Space |
| Restart | Restart button |
| Exit | Back to Games |

## Tests

The game logic tests cover initial state, movement, reverse-direction prevention, food collection, score, wall/self collision, tail movement, and safe food placement. UI integration tests check the launch path and touch/keyboard controls.

## Scope

This module implements the first playable game only. The remaining 12 games, online multiplayer sessions, room invitations, and cloud-synced game scores are not included yet.
