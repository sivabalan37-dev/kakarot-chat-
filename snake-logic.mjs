export const SNAKE_GRID_SIZE = 20;
export const SNAKE_DIRECTIONS = Object.freeze({
  up: Object.freeze({ x: 0, y: -1 }),
  down: Object.freeze({ x: 0, y: 1 }),
  left: Object.freeze({ x: -1, y: 0 }),
  right: Object.freeze({ x: 1, y: 0 })
});

const sameCell = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;

export function createSnakeState() {
  return {
    snake: [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }],
    direction: { ...SNAKE_DIRECTIONS.right },
    food: { x: 14, y: 10 },
    score: 0,
    status: "ready"
  };
}

export function isReverseDirection(current, next) {
  return !!current && !!next
    && current.x + next.x === 0
    && current.y + next.y === 0;
}

export function createFood(snake, random = Math.random, gridSize = SNAKE_GRID_SIZE) {
  const occupied = new Set(snake.map((part) => part.y * gridSize + part.x));
  const openCells = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      if (!occupied.has(y * gridSize + x)) openCells.push({ x, y });
    }
  }
  if (openCells.length === 0) return null;
  const randomValue = Number(random());
  const safeValue = Number.isFinite(randomValue) ? Math.min(Math.max(randomValue, 0), 0.999999999) : 0;
  return openCells[Math.floor(safeValue * openCells.length)];
}

export function stepSnake(state, requestedDirection = state.direction, random = Math.random, gridSize = SNAKE_GRID_SIZE) {
  if (!state || state.status !== "playing" || !Array.isArray(state.snake) || state.snake.length === 0) return state;
  const direction = isReverseDirection(state.direction, requestedDirection)
    ? state.direction
    : requestedDirection;
  const head = {
    x: state.snake[0].x + direction.x,
    y: state.snake[0].y + direction.y
  };
  const ateFood = sameCell(head, state.food);
  const collisionBody = ateFood ? state.snake : state.snake.slice(0, -1);
  const hitWall = head.x < 0 || head.y < 0 || head.x >= gridSize || head.y >= gridSize;
  const hitSelf = collisionBody.some((part) => sameCell(part, head));
  if (hitWall || hitSelf) return { ...state, direction: { ...direction }, status: "over" };

  const snake = [head, ...state.snake];
  if (!ateFood) snake.pop();
  const score = state.score + (ateFood ? 10 : 0);
  const food = ateFood ? createFood(snake, random, gridSize) : state.food;
  return {
    ...state,
    snake,
    direction: { ...direction },
    food,
    score,
    status: ateFood && !food ? "won" : "playing"
  };
}
