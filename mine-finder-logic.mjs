export const MINE_FINDER_ROWS = 9;
export const MINE_FINDER_COLS = 9;
export const MINE_FINDER_MINES = 10;

function randomIndex(random, max) {
  const n = Number(random());
  const value = Number.isFinite(n) ? Math.min(0.999999999, Math.max(0, n)) : 0;
  return Math.floor(value * max);
}
function neighbours(index) {
  const row = Math.floor(index / MINE_FINDER_COLS);
  const col = index % MINE_FINDER_COLS;
  const result = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const r = row + dr, c = col + dc;
    if (r >= 0 && r < MINE_FINDER_ROWS && c >= 0 && c < MINE_FINDER_COLS) result.push(r * MINE_FINDER_COLS + c);
  }
  return result;
}
export function createMineFinderState(random = Math.random) {
  const positions = Array.from({length:81},(_,i)=>i);
  const mines = new Set();
  while (mines.size < MINE_FINDER_MINES) mines.add(positions.splice(randomIndex(random,positions.length),1)[0]);
  const counts = Array(81).fill(0);
  for (const mine of mines) for (const n of neighbours(mine)) counts[n]++;
  return { mines:[...mines], counts, revealed:[], flagged:[], status:"playing", firstReveal:true };
}
function valid(state,index) {
  return Number.isInteger(index) && index>=0 && index<81 && state && state.status==="playing";
}
export function revealMineFinderCell(state,index) {
  if (!valid(state,index) || state.revealed.includes(index) || state.flagged.includes(index)) return state;
  let mines = new Set(state.mines);
  let counts = state.counts;
  if (mines.has(index) && state.firstReveal) {
    const replacement = Array.from({length:81},(_,i)=>80-i).find(i=>i!==index&&!mines.has(i));
    mines.delete(index); mines.add(replacement);
    counts = Array(81).fill(0);
    for (const mine of mines) for (const n of neighbours(mine)) counts[n]++;
  } else if (mines.has(index)) {
    return {...state,revealed:[...state.revealed,index],status:"lost",firstReveal:false};
  }
  const revealed = new Set(state.revealed);
  const queue=[index];
  while(queue.length){
    const cell=queue.shift();
    if(revealed.has(cell)||state.flagged.includes(cell)||mines.has(cell)) continue;
    revealed.add(cell);
    if(counts[cell]===0) for(const n of neighbours(cell)) if(!revealed.has(n)) queue.push(n);
  }
  const won = revealed.size === 81 - mines.size;
  return {...state,revealed:[...revealed],status:won?"won":"playing",firstReveal:false,counts, mines:[...mines]};
}
export function toggleMineFinderFlag(state,index) {
  if (!valid(state,index) || state.revealed.includes(index)) return state;
  const flagged=new Set(state.flagged);
  if(flagged.has(index)) flagged.delete(index);
  else if(flagged.size < MINE_FINDER_MINES) flagged.add(index);
  else return state;
  return {...state,flagged:[...flagged]};
}
export function getMineFinderRemaining(state) {
  return MINE_FINDER_MINES - state.flagged.length;
}
