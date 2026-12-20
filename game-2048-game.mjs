import {
  create2048State,
  move2048,
  continue2048,
  GAME_2048_BEST_KEY
} from "./game-2048-logic.mjs";

const DIRECTIONS_BY_KEY = Object.freeze({
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
  a: "left", d: "right", w: "up", s: "down",
  A: "left", D: "right", W: "up", S: "down"
});

export function create2048Controller(root) {
  if (!root) throw new TypeError("2048 game root element is required.");
  const board = root.querySelector("#game2048Board");
  const scoreNode = root.querySelector("#game2048Score");
  const bestNode = root.querySelector("#game2048Best");
  const statusNode = root.querySelector("#game2048Status");
  const restartButton = root.querySelector("#game2048Restart");
  const continueButton = root.querySelector("#game2048Continue");
  if (!board || !scoreNode || !bestNode || !statusNode || !restartButton || !continueButton) {
    throw new Error("2048 game screen is missing a required element.");
  }

  let state = create2048State();
  let best = readBest();
  let destroyed = false;

  function readBest() {
    try {
      const value = Number(globalThis.localStorage?.getItem(GAME_2048_BEST_KEY) || 0);
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      globalThis.localStorage?.setItem(GAME_2048_BEST_KEY, String(value));
    } catch {
      // The game remains playable when local storage is unavailable.
    }
  }

  function render() {
    if (destroyed) return;
    board.replaceChildren();
    state.cells.forEach((value, index) => {
      const tile = document.createElement("div");
      tile.className = "game2048-tile" + (value ? " tile-value-" + Math.min(value, 4096) : " tile-empty");
      tile.textContent = value ? String(value) : "";
      tile.setAttribute("role", "gridcell");
      tile.setAttribute("aria-label", value ? String(value) : "Empty");
      tile.dataset.index = String(index);
      board.append(tile);
    });
    scoreNode.textContent = String(state.score);
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    bestNode.textContent = String(best);
    continueButton.hidden = state.status !== "won";
    if (state.status === "won") {
      statusNode.textContent = "You reached 2048! Continue playing or start a new game.";
    } else if (state.status === "over") {
      statusNode.textContent = state.won
        ? "No moves left. You reached 2048 — well done!"
        : "No moves left. Start a new game to try again.";
    } else {
      statusNode.textContent = state.won
        ? "2048 reached. Keep combining tiles!"
        : "Combine matching tiles to make 2048.";
    }
  }

  function move(direction) {
    if (destroyed || root.hidden) return;
    const next = move2048(state, direction);
    if (next === state) return;
    state = next;
    render();
  }

  function restart() {
    if (destroyed) return;
    state = create2048State();
    render();
  }

  function onClick(event) {
    const directionButton = event.target.closest("[data-game2048-direction]");
    if (directionButton && root.contains(directionButton)) {
      move(directionButton.dataset.game2048Direction);
      return;
    }
    if (event.target.closest("#game2048Restart")) restart();
    if (event.target.closest("#game2048Continue")) {
      state = continue2048(state);
      render();
    }
  }

  function onKeyDown(event) {
    if (destroyed || root.hidden) return;
    if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
    const direction = DIRECTIONS_BY_KEY[event.key];
    if (!direction) return;
    event.preventDefault();
    move(direction);
  }

  root.addEventListener("click", onClick);
  window.addEventListener("keydown", onKeyDown);
  render();

  return {
    start() {
      if (!destroyed) render();
    },
    restart,
    getState: () => state,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      root.removeEventListener("click", onClick);
      window.removeEventListener("keydown", onKeyDown);
      board.replaceChildren();
    }
  };
}
