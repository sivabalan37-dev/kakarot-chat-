export const SUDOKU_SIZE = 9;
export const SUDOKU_CELLS = 81;
export const SUDOKU_ALL_DIGITS = 0x3fe;

function randomInt(random, max) {
  const value = Number(random());
  const normalized = Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
  return Math.floor(normalized * max);
}

function shuffle(values, random) {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(random, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function boxOf(index) {
  return Math.floor(Math.floor(index / 9) / 3) * 3 + Math.floor((index % 9) / 3);
}

function bitCount(mask) {
  let count = 0;
  while (mask) {
    mask &= mask - 1;
    count++;
  }
  return count;
}

function createSolvedGrid(random) {
  const bands = shuffle([0, 1, 2], random);
  const stacks = shuffle([0, 1, 2], random);
  const rows = bands.flatMap((band) => shuffle([0, 1, 2], random).map((offset) => band * 3 + offset));
  const columns = stacks.flatMap((stack) => shuffle([0, 1, 2], random).map((offset) => stack * 3 + offset));
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random);
  const transpose = randomInt(random, 2) === 1;
  const solution = [];

  for (let row = 0; row < 9; row++) {
    for (let column = 0; column < 9; column++) {
      const sourceRow = transpose ? columns[column] : rows[row];
      const sourceColumn = transpose ? rows[row] : columns[column];
      const baseDigit = (sourceRow * 3 + Math.floor(sourceRow / 3) + sourceColumn) % 9;
      solution.push(digits[baseDigit]);
    }
  }
  return solution;
}

export function countSudokuSolutions(board, limit = 2) {
  if (!Array.isArray(board) || board.length !== SUDOKU_CELLS ||
      !Number.isInteger(limit) || limit < 1) return 0;

  const grid = board.slice();
  const rowMasks = Array(9).fill(0);
  const columnMasks = Array(9).fill(0);
  const boxMasks = Array(9).fill(0);

  for (let index = 0; index < SUDOKU_CELLS; index++) {
    const digit = grid[index];
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) return 0;
    if (digit === 0) continue;
    const bit = 1 << digit;
    const row = Math.floor(index / 9);
    const column = index % 9;
    const box = boxOf(index);
    if ((rowMasks[row] & bit) || (columnMasks[column] & bit) || (boxMasks[box] & bit)) return 0;
    rowMasks[row] |= bit;
    columnMasks[column] |= bit;
    boxMasks[box] |= bit;
  }

  function search() {
    let bestIndex = -1;
    let bestOptions = 0;
    let bestCount = 10;

    for (let index = 0; index < SUDOKU_CELLS; index++) {
      if (grid[index] !== 0) continue;
      const row = Math.floor(index / 9);
      const column = index % 9;
      const box = boxOf(index);
      const options = SUDOKU_ALL_DIGITS & ~(rowMasks[row] | columnMasks[column] | boxMasks[box]);
      const count = bitCount(options);
      if (count === 0) return 0;
      if (count < bestCount) {
        bestIndex = index;
        bestOptions = options;
        bestCount = count;
        if (count === 1) break;
      }
    }

    if (bestIndex < 0) return 1;
    const row = Math.floor(bestIndex / 9);
    const column = bestIndex % 9;
    const box = boxOf(bestIndex);
    let found = 0;
    let options = bestOptions;

    while (options && found < limit) {
      const bit = options & -options;
      options ^= bit;
      const digit = 31 - Math.clz32(bit);
      grid[bestIndex] = digit;
      rowMasks[row] |= bit;
      columnMasks[column] |= bit;
      boxMasks[box] |= bit;

      found += search();

      grid[bestIndex] = 0;
      rowMasks[row] ^= bit;
      columnMasks[column] ^= bit;
      boxMasks[box] ^= bit;
    }
    return found;
  }

  return search();
}

export function createSudokuState(random = Math.random, requestedBlanks = 40) {
  const solution = createSolvedGrid(random);
  const puzzle = solution.slice();
  const blanks = Number.isInteger(requestedBlanks) ? Math.min(48, Math.max(30, requestedBlanks)) : 40;
  const positions = shuffle(Array.from({ length: SUDOKU_CELLS }, (_, index) => index), random);
  let removed = 0;

  for (const index of positions) {
    if (removed >= blanks) break;
    const previous = puzzle[index];
    puzzle[index] = 0;
    if (countSudokuSolutions(puzzle, 2) === 1) {
      removed++;
    } else {
      puzzle[index] = previous;
    }
  }

  return {
    solution,
    puzzle,
    board: puzzle.slice(),
    selected: puzzle.findIndex((value) => value === 0),
    status: "playing"
  };
}

export function getSudokuConflicts(board) {
  const conflicts = new Set();
  if (!Array.isArray(board) || board.length !== SUDOKU_CELLS) return conflicts;

  const inspectGroup = (indices) => {
    const seen = new Map();
    for (const index of indices) {
      const digit = board[index];
      if (!Number.isInteger(digit) || digit < 1 || digit > 9) continue;
      if (!seen.has(digit)) seen.set(digit, []);
      seen.get(digit).push(index);
    }
    for (const positions of seen.values()) {
      if (positions.length > 1) positions.forEach((index) => conflicts.add(index));
    }
  };

  for (let row = 0; row < 9; row++) inspectGroup(Array.from({ length: 9 }, (_, column) => row * 9 + column));
  for (let column = 0; column < 9; column++) inspectGroup(Array.from({ length: 9 }, (_, row) => row * 9 + column));
  for (let boxRow = 0; boxRow < 3; boxRow++) {
    for (let boxColumn = 0; boxColumn < 3; boxColumn++) {
      const indices = [];
      for (let row = 0; row < 3; row++) {
        for (let column = 0; column < 3; column++) {
          indices.push((boxRow * 3 + row) * 9 + boxColumn * 3 + column);
        }
      }
      inspectGroup(indices);
    }
  }
  return conflicts;
}

export function isSudokuComplete(board, solution) {
  return Array.isArray(board) && Array.isArray(solution) &&
    board.length === SUDOKU_CELLS && solution.length === SUDOKU_CELLS &&
    board.every((value, index) => Number.isInteger(value) && value === solution[index] && value >= 1 && value <= 9) &&
    getSudokuConflicts(board).size === 0;
}

export function selectSudokuCell(state, index) {
  if (!state || state.status !== "playing" || !Number.isInteger(index) || index < 0 || index >= SUDOKU_CELLS) return state;
  if (state.selected === index) return state;
  return { ...state, selected: index };
}

export function setSudokuCell(state, value) {
  if (!state || state.status !== "playing" ||
      !Number.isInteger(state.selected) || state.selected < 0 || state.selected >= SUDOKU_CELLS ||
      !Number.isInteger(value) || value < 0 || value > 9 ||
      !Array.isArray(state.puzzle) || state.puzzle[state.selected] !== 0) return state;

  const board = state.board.slice();
  board[state.selected] = value;
  return {
    ...state,
    board,
    status: isSudokuComplete(board, state.solution) ? "won" : "playing"
  };
}

export function resetSudokuState(state) {
  if (!state || !Array.isArray(state.puzzle) || !Array.isArray(state.solution)) return state;
  return {
    ...state,
    board: state.puzzle.slice(),
    selected: state.puzzle.findIndex((value) => value === 0),
    status: "playing"
  };
}
