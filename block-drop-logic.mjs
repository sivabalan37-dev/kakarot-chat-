export const BLOCK_DROP_WIDTH = 10;
export const BLOCK_DROP_HEIGHT = 20;
export const BLOCK_DROP_SHAPES = Object.freeze({
  I: Object.freeze([[0,1],[1,1],[2,1],[3,1]]),
  O: Object.freeze([[1,0],[2,0],[1,1],[2,1]]),
  T: Object.freeze([[1,0],[0,1],[1,1],[2,1]]),
  S: Object.freeze([[1,0],[2,0],[0,1],[1,1]]),
  Z: Object.freeze([[0,0],[1,0],[1,1],[2,1]]),
  J: Object.freeze([[0,0],[0,1],[1,1],[2,1]]),
  L: Object.freeze([[2,0],[0,1],[1,1],[2,1]])
});
const TYPES = Object.keys(BLOCK_DROP_SHAPES);
function randomIndex(random, length) {
  const value = Number(random());
  return Math.floor(Math.max(0, Math.min(0.999999999, Number.isFinite(value) ? value : 0)) * length);
}
export function createBlockDropPiece(type, random = Math.random) {
  const chosen = TYPES.includes(type) ? type : TYPES[randomIndex(random, TYPES.length)];
  return { type: chosen, cells: BLOCK_DROP_SHAPES[chosen].map(([x,y]) => [x,y]), x: 3, y: 0 };
}
export function createBlockDropState(random = Math.random) {
  return {
    board: Array.from({length: BLOCK_DROP_HEIGHT}, () => Array(BLOCK_DROP_WIDTH).fill(null)),
    piece: createBlockDropPiece(undefined, random),
    nextPiece: createBlockDropPiece(undefined, random),
    score: 0, lines: 0, level: 1, status: "playing"
  };
}
export function canBlockDropPlace(board, piece, dx = 0, dy = 0, cells = piece?.cells) {
  if (!Array.isArray(board) || !piece || !Array.isArray(cells)) return false;
  return cells.every(([cx,cy]) => {
    const x = piece.x + dx + cx, y = piece.y + dy + cy;
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < 10 && y >= 0 && y < 20 && board[y][x] === null;
  });
}
function spawnNext(state, random) {
  const piece = {...state.nextPiece, cells: state.nextPiece.cells.map(([x,y]) => [x,y]), x: 3, y: 0};
  const next = {...state, piece, nextPiece: createBlockDropPiece(undefined, random)};
  if (!canBlockDropPlace(next.board, piece)) next.status = "over";
  return next;
}
export function lockBlockDropPiece(state, random = Math.random) {
  if (!state || state.status !== "playing" || !state.piece) return state;
  if (!canBlockDropPlace(state.board, state.piece)) return {...state, status:"over"};
  const board = state.board.map(row => row.slice());
  for (const [cx,cy] of state.piece.cells) board[state.piece.y+cy][state.piece.x+cx] = state.piece.type;
  const remaining = board.filter(row => row.some(cell => cell === null));
  const cleared = 20 - remaining.length;
  const lines = state.lines + cleared;
  const points = [0,100,300,500,800][cleared] || 0;
  return spawnNext({
    ...state,
    board: Array.from({length:cleared}, () => Array(10).fill(null)).concat(remaining),
    score: state.score + points * state.level,
    lines,
    level: Math.floor(lines / 10) + 1
  }, random);
}
export function moveBlockDrop(state, dx, dy = 0) {
  if (!state || state.status !== "playing" || !Number.isInteger(dx) || !Number.isInteger(dy)) return state;
  if (!canBlockDropPlace(state.board, state.piece, dx, dy)) return state;
  return {...state, piece:{...state.piece, x:state.piece.x+dx, y:state.piece.y+dy}};
}
export function rotateBlockDrop(state) {
  if (!state || state.status !== "playing" || state.piece.type === "O") return state;
  const rotated = state.piece.cells.map(([x,y]) => [-y,x]);
  const minX = Math.min(...rotated.map(([x])=>x)), minY = Math.min(...rotated.map(([,y])=>y));
  const cells = rotated.map(([x,y])=>[x-minX,y-minY]);
  const width = Math.max(...cells.map(([x])=>x))+1, height = Math.max(...cells.map(([,y])=>y))+1;
  const candidate = {...state.piece,cells};
  for (const kick of [0,-1,1,-2,2]) {
    const moved = {...candidate,x:candidate.x+kick};
    if (moved.x >= 0 && moved.x+width <= 10 && moved.y+height <= 20 && canBlockDropPlace(state.board,moved)) {
      return {...state,piece:moved};
    }
  }
  return state;
}
export function dropBlockDrop(state, random = Math.random) {
  if (!state || state.status !== "playing") return state;
  let current = state;
  while (canBlockDropPlace(current.board,current.piece,0,1)) {
    current = {...current,piece:{...current.piece,y:current.piece.y+1}};
  }
  return lockBlockDropPiece(current,random);
}
export function tickBlockDrop(state, random = Math.random) {
  if (!state || state.status !== "playing") return state;
  if (canBlockDropPlace(state.board,state.piece,0,1)) return {...state,piece:{...state.piece,y:state.piece.y+1}};
  return lockBlockDropPiece(state,random);
}
export function pauseBlockDrop(state) {
  if (!state) return state;
  if (state.status === "playing") return {...state,status:"paused"};
  if (state.status === "paused") return {...state,status:"playing"};
  return state;
}
export function resetBlockDrop(random = Math.random) { return createBlockDropState(random); }
export function getBlockDropCells(state) {
  const cells = state.board.map(row=>row.slice());
  if (state.status !== "over" && state.piece) {
    for (const [cx,cy] of state.piece.cells) {
      const x=state.piece.x+cx,y=state.piece.y+cy;
      if (y>=0 && y<20 && x>=0 && x<10) cells[y][x]=state.piece.type;
    }
  }
  return cells;
}
