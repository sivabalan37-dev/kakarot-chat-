export const TIC_TAC_TOE_WIN_LINES = Object.freeze([
  Object.freeze([0, 1, 2]),
  Object.freeze([3, 4, 5]),
  Object.freeze([6, 7, 8]),
  Object.freeze([0, 3, 6]),
  Object.freeze([1, 4, 7]),
  Object.freeze([2, 5, 8]),
  Object.freeze([0, 4, 8]),
  Object.freeze([2, 4, 6])
]);

export function createTicTacToeState(startingPlayer = "X") {
  const first = startingPlayer === "O" ? "O" : "X";
  return {
    board: Array(9).fill(null),
    currentPlayer: first,
    startingPlayer: first,
    status: "playing",
    winner: null,
    winningLine: null,
    moves: 0
  };
}

export function getTicTacToeOutcome(board) {
  if (!Array.isArray(board) || board.length !== 9) {
    throw new TypeError("Tic-Tac-Toe board must contain exactly nine cells.");
  }
  for (const line of TIC_TAC_TOE_WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { status: "won", winner: board[a], winningLine: [...line] };
    }
  }
  if (board.every((cell) => cell === "X" || cell === "O")) {
    return { status: "draw", winner: null, winningLine: null };
  }
  return { status: "playing", winner: null, winningLine: null };
}

export function playTicTacToeMove(state, index) {
  if (!state || state.status !== "playing") return state;
  if (!Number.isInteger(index) || index < 0 || index > 8) return state;
  if (state.board[index] !== null) return state;

  const board = [...state.board];
  board[index] = state.currentPlayer;
  const outcome = getTicTacToeOutcome(board);
  return {
    ...state,
    board,
    moves: state.moves + 1,
    currentPlayer: state.currentPlayer === "X" ? "O" : "X",
    ...outcome
  };
}
