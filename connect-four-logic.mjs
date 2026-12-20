export const CONNECT_FOUR_ROWS = 6;
export const CONNECT_FOUR_COLUMNS = 7;
export const CONNECT_FOUR_WIN_LENGTH = 4;

export function createConnectFourState(startingPlayer = "R") {
  const first = startingPlayer === "Y" ? "Y" : "R";
  return {
    board: Array(CONNECT_FOUR_ROWS * CONNECT_FOUR_COLUMNS).fill(null),
    currentPlayer: first,
    startingPlayer: first,
    status: "playing",
    winner: null,
    winningCells: [],
    moves: 0
  };
}

export function getConnectFourOutcome(board) {
  if (!Array.isArray(board) || board.length !== CONNECT_FOUR_ROWS * CONNECT_FOUR_COLUMNS) {
    throw new TypeError("Connect Four board must contain 42 cells.");
  }
  const directions = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
    for (let col = 0; col < CONNECT_FOUR_COLUMNS; col++) {
      const start = row * CONNECT_FOUR_COLUMNS + col;
      const player = board[start];
      if (!player) continue;
      for (const [dr, dc] of directions) {
        const cells = [];
        for (let step = 0; step < CONNECT_FOUR_WIN_LENGTH; step++) {
          const r = row + dr * step;
          const c = col + dc * step;
          if (r < 0 || r >= CONNECT_FOUR_ROWS || c < 0 || c >= CONNECT_FOUR_COLUMNS) break;
          const index = r * CONNECT_FOUR_COLUMNS + c;
          if (board[index] !== player) break;
          cells.push(index);
        }
        if (cells.length === CONNECT_FOUR_WIN_LENGTH) {
          return { status: "won", winner: player, winningCells: cells };
        }
      }
    }
  }
  if (board.every((cell) => cell === "R" || cell === "Y")) {
    return { status: "draw", winner: null, winningCells: [] };
  }
  return { status: "playing", winner: null, winningCells: [] };
}

export function dropConnectFourDisc(state, column) {
  if (!state || state.status !== "playing") return state;
  if (!Number.isInteger(column) || column < 0 || column >= CONNECT_FOUR_COLUMNS) return state;
  let row = CONNECT_FOUR_ROWS - 1;
  while (row >= 0 && state.board[row * CONNECT_FOUR_COLUMNS + column] !== null) row--;
  if (row < 0) return state;
  const board = [...state.board];
  board[row * CONNECT_FOUR_COLUMNS + column] = state.currentPlayer;
  const outcome = getConnectFourOutcome(board);
  return {
    ...state,
    board,
    moves: state.moves + 1,
    currentPlayer: state.currentPlayer === "R" ? "Y" : "R",
    ...outcome
  };
}
