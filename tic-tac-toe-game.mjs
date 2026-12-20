import {
  createTicTacToeState,
  playTicTacToeMove
} from "./tic-tac-toe-logic.mjs";

export function createTicTacToeController(root) {
  if (!root) throw new TypeError("Tic-Tac-Toe root element is required.");
  const cells = [...root.querySelectorAll("[data-cell]")];
  const statusNode = root.querySelector("#tttStatus");
  const xScoreNode = root.querySelector("#tttXScore");
  const oScoreNode = root.querySelector("#tttOScore");
  const drawScoreNode = root.querySelector("#tttDrawScore");
  const roundButton = root.querySelector("#tttNewRound");
  const resetButton = root.querySelector("#tttResetMatch");

  let state = createTicTacToeState();
  let scores = { X: 0, O: 0, draws: 0 };
  let lastRoundCounted = false;
  let destroyed = false;

  function render() {
    cells.forEach((cell, index) => {
      const value = state.board[index];
      cell.textContent = value || "";
      cell.disabled = destroyed || Boolean(value) || state.status !== "playing";
      cell.setAttribute("aria-label", value
        ? "Square " + (index + 1) + ", " + value
        : "Square " + (index + 1) + ", empty");
      cell.setAttribute("aria-pressed", String(Boolean(value)));
      cell.classList.toggle("winning", Boolean(state.winningLine?.includes(index)));
    });

    if (state.status === "won") {
      statusNode.textContent = state.winner + " wins this round!";
      roundButton.textContent = "Next round";
    } else if (state.status === "draw") {
      statusNode.textContent = "It's a draw!";
      roundButton.textContent = "Next round";
    } else {
      statusNode.textContent = "Player " + state.currentPlayer + "'s turn";
      roundButton.textContent = "New round";
    }

    xScoreNode.textContent = String(scores.X);
    oScoreNode.textContent = String(scores.O);
    drawScoreNode.textContent = String(scores.draws);
  }

  function countResult() {
    if (lastRoundCounted || state.status === "playing") return;
    lastRoundCounted = true;
    if (state.status === "won") scores[state.winner] += 1;
    else scores.draws += 1;
  }

  function move(index) {
    if (destroyed) return;
    const previous = state;
    state = playTicTacToeMove(state, index);
    if (state !== previous) {
      countResult();
      render();
    }
  }

  const handlers = cells.map((cell, index) => {
    const handler = () => move(index);
    cell.addEventListener("click", handler);
    return [cell, handler];
  });

  function newRound() {
    if (destroyed) return;
    const nextStarter = state.startingPlayer === "X" ? "O" : "X";
    state = createTicTacToeState(nextStarter);
    lastRoundCounted = false;
    render();
  }

  function resetMatch() {
    if (destroyed) return;
    scores = { X: 0, O: 0, draws: 0 };
    state = createTicTacToeState();
    lastRoundCounted = false;
    render();
  }

  function newRoundHandler() { newRound(); }
  function resetHandler() { resetMatch(); }
  roundButton.addEventListener("click", newRoundHandler);
  resetButton.addEventListener("click", resetHandler);
  render();

  return {
    start() {
      if (destroyed) return;
      state = createTicTacToeState();
      lastRoundCounted = false;
      render();
    },
    newRound,
    resetMatch,
    getState: () => state,
    getScores: () => ({ ...scores }),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      handlers.forEach(([cell, handler]) => cell.removeEventListener("click", handler));
      roundButton.removeEventListener("click", newRoundHandler);
      resetButton.removeEventListener("click", resetHandler);
    }
  };
}
