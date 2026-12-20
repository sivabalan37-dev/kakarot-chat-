export const GAME_2048_SIZE = 4;
export const GAME_2048_TARGET = 2048;
export const GAME_2048_BEST_KEY = "kakarot.2048.best.v1";

const DIRECTIONS = new Set(["left", "right", "up", "down"]);

function randomValue(random) {
  const value = Number(random());
  return Number.isFinite(value) ? Math.min(0.999999999, Math.max(0, value)) : 0;
}

function spawnTile(cells, random) {
  const empty = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] === 0) empty.push(i);
  if (!empty.length) return cells;
  const index = empty[Math.floor(randomValue(random) * empty.length)];
  const value = randomValue(random) < 0.9 ? 2 : 4;
  const next = [...cells];
  next[index] = value;
  return next;
}

export function create2048State(random = Math.random) {
  let cells = Array(GAME_2048_SIZE * GAME_2048_SIZE).fill(0);
  cells = spawnTile(cells, random);
  cells = spawnTile(cells, random);
  return { cells, score: 0, status: "playing", won: false, continued: false };
}

export function canMove2048(state) {
  if (!state || !Array.isArray(state.cells) || state.cells.length !== 16) return false;
  if (state.cells.some(value => value === 0)) return true;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const value = state.cells[row * 4 + col];
      if (col < 3 && value === state.cells[row * 4 + col + 1]) return true;
      if (row < 3 && value === state.cells[(row + 1) * 4 + col]) return true;
    }
  }
  return false;
}

function indexesForDirection(direction) {
  const lines = [];
  for (let line = 0; line < 4; line++) {
    const indexes = [];
    for (let offset = 0; offset < 4; offset++) {
      if (direction === "left") indexes.push(line * 4 + offset);
      if (direction === "right") indexes.push(line * 4 + (3 - offset));
      if (direction === "up") indexes.push(offset * 4 + line);
      if (direction === "down") indexes.push((3 - offset) * 4 + line);
    }
    lines.push(indexes);
  }
  return lines;
}

function mergeLine(values) {
  const compact = values.filter(value => value !== 0);
  const merged = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i++) {
    if (compact[i] === compact[i + 1]) {
      const value = compact[i] * 2;
      merged.push(value);
      gained += value;
      i++;
    } else {
      merged.push(compact[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { values: merged, gained };
}

export function move2048(state, direction, random = Math.random) {
  if (!state || state.status !== "playing" || !DIRECTIONS.has(direction)
    || !Array.isArray(state.cells) || state.cells.length !== 16) return state;

  const cells = [...state.cells];
  let gained = 0;
  for (const indexes of indexesForDirection(direction)) {
    const result = mergeLine(indexes.map(index => cells[index]));
    gained += result.gained;
    indexes.forEach((index, position) => { cells[index] = result.values[position]; });
  }
  if (cells.every((value, index) => value === state.cells[index])) return state;

  const spawned = spawnTile(cells, random);
  const reachedTarget = spawned.some(value => value >= GAME_2048_TARGET);
  const won = Boolean(state.won) || reachedTarget;
  const continued = Boolean(state.continued);
  return {
    ...state,
    cells: spawned,
    score: state.score + gained,
    won,
    continued,
    status: reachedTarget && !continued ? "won" : canMove2048({ cells: spawned }) ? "playing" : "over"
  };
}

export function continue2048(state) {
  if (!state || state.status !== "won") return state;
  return {
    ...state,
    status: canMove2048(state) ? "playing" : "over",
    won: true,
    continued: true
  };
}
