import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createFood, createSnakeState, isReverseDirection, stepSnake,
  SNAKE_DIRECTIONS, SNAKE_GRID_SIZE
} from "../snake-logic.mjs";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const game = await readFile(new URL("../snake-game.mjs", import.meta.url), "utf8");

function playingState(overrides = {}) {
  return { ...createSnakeState(), status: "playing", ...overrides };
}

test("initial state has a three-segment snake on a twenty by twenty board", () => {
  const state = createSnakeState();
  assert.equal(SNAKE_GRID_SIZE, 20);
  assert.equal(state.snake.length, 3);
  assert.equal(state.status, "ready");
  assert.deepEqual(state.direction, SNAKE_DIRECTIONS.right);
});

test("reverse direction is rejected", () => {
  assert.equal(isReverseDirection(SNAKE_DIRECTIONS.right, SNAKE_DIRECTIONS.left), true);
  const state = playingState();
  const next = stepSnake(state, SNAKE_DIRECTIONS.left);
  assert.deepEqual(next.direction, SNAKE_DIRECTIONS.right);
  assert.equal(next.snake[0].x, state.snake[0].x + 1);
});

test("normal movement advances the head and preserves snake length", () => {
  const state = playingState();
  const next = stepSnake(state);
  assert.deepEqual(next.snake[0], { x: 9, y: 10 });
  assert.equal(next.snake.length, state.snake.length);
  assert.equal(next.score, 0);
});

test("eating food grows the snake and awards ten points", () => {
  const state = playingState({ food: { x: 9, y: 10 } });
  const next = stepSnake(state, state.direction, () => 0);
  assert.equal(next.snake.length, 4);
  assert.equal(next.score, 10);
  assert.ok(next.food);
  assert.ok(!next.snake.some((part) => part.x === next.food.x && part.y === next.food.y));
});

test("wall collision ends the game", () => {
  const state = playingState({
    snake: [{ x: 19, y: 4 }, { x: 18, y: 4 }],
    direction: { ...SNAKE_DIRECTIONS.right },
    food: { x: 0, y: 0 }
  });
  assert.equal(stepSnake(state).status, "over");
});

test("self collision ends the game", () => {
  const state = playingState({
    snake: [{ x: 3, y: 3 }, { x: 3, y: 4 }, { x: 4, y: 4 }, { x: 4, y: 3 }, { x: 5, y: 3 }],
    direction: { ...SNAKE_DIRECTIONS.right },
    food: { x: 10, y: 10 }
  });
  assert.equal(stepSnake(state).status, "over");
});

test("moving into the current tail cell is allowed when not growing", () => {
  const state = playingState({
    snake: [{ x: 1, y: 2 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }],
    direction: { ...SNAKE_DIRECTIONS.right },
    food: { x: 10, y: 10 }
  });
  const next = stepSnake(state, SNAKE_DIRECTIONS.right);
  assert.equal(next.status, "playing");
  assert.deepEqual(next.snake[0], { x: 2, y: 2 });
});

test("food placement never overlaps the snake and handles a full board", () => {
  const snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
  const food = createFood(snake, () => 0);
  assert.ok(food);
  assert.ok(!snake.some((part) => part.x === food.x && part.y === food.y));
  const full = [];
  for (let y = 0; y < SNAKE_GRID_SIZE; y += 1) {
    for (let x = 0; x < SNAKE_GRID_SIZE; x += 1) full.push({ x, y });
  }
  assert.equal(createFood(full), null);
});

test("Snake game module includes on-screen directional controls and keyboard support", () => {
  assert.match(app, /id="snakeCanvas"/);
  assert.match(app, /data-direction="up"/);
  assert.match(app, /data-direction="down"/);
  assert.match(app, /data-direction="left"/);
  assert.match(app, /data-direction="right"/);
  assert.match(game, /ArrowUp/);
  assert.match(game, /ArrowDown/);
  assert.match(game, /ArrowLeft/);
  assert.match(game, /ArrowRight/);
});

test("only Snake is launchable from the game catalogue shell", () => {
  assert.match(app, /game\.id === "snake"/);
  assert.match(app, /createSnakeGameController/);
  assert.match(app, /snakeGameController\.start\(\)/);
});
