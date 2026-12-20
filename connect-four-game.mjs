import { createConnectFourState, dropConnectFourDisc } from "./connect-four-logic.mjs";

export function createConnectFourController(root) {
  if (!root) throw new TypeError("Connect Four root element is required.");
  const drops = [...root.querySelectorAll("[data-drop-column]")];
  const slots = [...root.querySelectorAll("[data-slot]")];
  const statusNode = root.querySelector("#connectFourStatus");
  const redScoreNode = root.querySelector("#connectFourRedScore");
  const yellowScoreNode = root.querySelector("#connectFourYellowScore");
  const drawScoreNode = root.querySelector("#connectFourDrawScore");
  const roundButton = root.querySelector("#connectFourNewRound");
  const resetButton = root.querySelector("#connectFourResetMatch");
  let state = createConnectFourState();
  let scores = { R: 0, Y: 0, draws: 0 };
  let counted = false;
  let destroyed = false;

  function render() {
    slots.forEach((slot, index) => {
      const value = state.board[index];
      slot.classList.toggle("red", value === "R");
      slot.classList.toggle("yellow", value === "Y");
      slot.classList.toggle("winning", state.winningCells.includes(index));
      slot.setAttribute("aria-label", "Row " + (Math.floor(index / 7) + 1) + ", column " + (index % 7 + 1) + ": " + (value === "R" ? "red" : value === "Y" ? "yellow" : "empty"));
    });
    drops.forEach((button, column) => {
      const full = state.board[column] !== null;
      button.disabled = destroyed || state.status !== "playing" || full;
    });
    if (state.status === "won") {
      statusNode.textContent = (state.winner === "R" ? "Red" : "Yellow") + " wins this round!";
      roundButton.textContent = "Next round";
    } else if (state.status === "draw") {
      statusNode.textContent = "The board is full — it's a draw!";
      roundButton.textContent = "Next round";
    } else {
      statusNode.textContent = (state.currentPlayer === "R" ? "Red" : "Yellow") + "'s turn";
      roundButton.textContent = "New round";
    }
    redScoreNode.textContent = String(scores.R);
    yellowScoreNode.textContent = String(scores.Y);
    drawScoreNode.textContent = String(scores.draws);
  }

  function drop(column) {
    if (destroyed) return;
    const previous = state;
    state = dropConnectFourDisc(state, column);
    if (state === previous) return;
    if (!counted && state.status !== "playing") {
      counted = true;
      if (state.status === "won") scores[state.winner]++;
      else scores.draws++;
    }
    render();
  }
  const handlers = drops.map((button, column) => {
    const handler = () => drop(column);
    button.addEventListener("click", handler);
    return [button, handler];
  });
  function newRound() {
    if (destroyed) return;
    state = createConnectFourState(state.startingPlayer === "R" ? "Y" : "R");
    counted = false;
    render();
  }
  function resetMatch() {
    if (destroyed) return;
    scores = { R: 0, Y: 0, draws: 0 };
    state = createConnectFourState();
    counted = false;
    render();
  }
  function newRoundHandler() { newRound(); }
  function resetHandler() { resetMatch(); }
  roundButton.addEventListener("click", newRoundHandler);
  resetButton.addEventListener("click", resetHandler);
  render();
  return {
    start() { if (!destroyed) { state = createConnectFourState(); counted = false; render(); } },
    newRound,
    resetMatch,
    getState: () => state,
    getScores: () => ({ ...scores }),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      handlers.forEach(([button, handler]) => button.removeEventListener("click", handler));
      roundButton.removeEventListener("click", newRoundHandler);
      resetButton.removeEventListener("click", resetHandler);
    }
  };
}
