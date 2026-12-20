import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getGameById } from "../games.mjs";
import {
  create2048State, move2048, continue2048, canMove2048
} from "../game-2048-logic.mjs";

const fixedRandom = () => 0;
function lastEmptyRandom() {
  const values = [0.999999, 0];
  return () => values.shift() ?? 0;
}
function boardState(cells, score = 0, extra = {}) {
  return { cells: [...cells], score, status: "playing", won: false, continued: false, ...extra };
}
function countTiles(cells) { return cells.filter(value => value !== 0).length; }

test("starts with exactly two tiles valued 2 or 4", () => {
  const state = create2048State(fixedRandom);
  assert.equal(state.cells.length, 16);
  assert.equal(countTiles(state.cells), 2);
  assert.ok(state.cells.filter(Boolean).every(value => value === 2 || value === 4));
  assert.equal(state.score, 0);
  assert.equal(state.status, "playing");
});

test("slides and compacts tiles in all four directions", () => {
  const base = [0, 2, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0];
  const left = move2048(boardState(base), "left", lastEmptyRandom());
  assert.deepEqual(left.cells.slice(0, 4), [2, 0, 0, 0]);
  assert.deepEqual(left.cells.slice(8, 12), [4, 0, 0, 0]);
  const right = move2048(boardState(base), "right", lastEmptyRandom());
  assert.deepEqual(right.cells.slice(0, 4), [0, 0, 0, 2]);
  assert.deepEqual(right.cells.slice(8, 12), [0, 0, 0, 4]);
  const up = move2048(boardState(base), "up", lastEmptyRandom());
  assert.equal(up.cells[1], 2);
  assert.equal(up.cells[5], 4);
  const down = move2048(boardState(base), "down", lastEmptyRandom());
  assert.equal(down.cells[9], 2);
  assert.equal(down.cells[13], 4);
});

test("merges equal neighbours once per move and adds merged values to score", () => {
  const cells = [2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const next = move2048(boardState(cells), "left", lastEmptyRandom());
  assert.deepEqual(next.cells.slice(0, 4), [4, 4, 0, 0]);
  assert.equal(next.score, 8);
  assert.equal(countTiles(next.cells), 3);
});

test("a newly merged tile cannot merge a second time in the same move", () => {
  const cells = [2, 2, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const next = move2048(boardState(cells), "left", lastEmptyRandom());
  assert.deepEqual(next.cells.slice(0, 4), [4, 4, 0, 0]);
  assert.equal(next.score, 4);
});

test("does not spawn a tile or change score when a move has no effect", () => {
  const cells = [2, 4, 8, 16, 4, 8, 16, 32, 8, 16, 32, 64, 16, 32, 64, 128];
  const state = boardState(cells, 123);
  assert.equal(move2048(state, "left", fixedRandom), state);
  assert.equal(state.score, 123);
});

test("rejects invalid directions and moves after the game is no longer playing", () => {
  const state = boardState(Array(16).fill(0));
  assert.equal(move2048(state, "diagonal", fixedRandom), state);
  const won = { ...state, status: "won" };
  assert.equal(move2048(won, "left", fixedRandom), won);
  const over = { ...state, status: "over" };
  assert.equal(move2048(over, "left", fixedRandom), over);
});

test("detects the 2048 tile and allows the player to continue", () => {
  const cells = [1024, 1024, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const won = move2048(boardState(cells), "left", fixedRandom);
  assert.equal(won.cells[0], 2048);
  assert.equal(won.status, "won");
  assert.equal(won.won, true);
  const continued = continue2048(won);
  assert.equal(continued.status, "playing");
  assert.equal(continued.won, true);
  assert.equal(continued.continued, true);
  const afterContinue = move2048(continued, "down", fixedRandom);
  assert.notEqual(afterContinue, continued);
  assert.equal(afterContinue.status, "playing");
  assert.equal(afterContinue.won, true);
});

test("detects a full board with no legal moves", () => {
  const cells = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
  const state = boardState(cells);
  assert.equal(canMove2048(state), false);
  assert.equal(move2048(state, "left", fixedRandom), state);
});

test("marks game over after a successful move leaves no available moves", () => {
  const cells = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 2, 4, 2, 0];
  const values = [0, 0.95];
  const spawnFour = () => values.shift() ?? 0;
  const next = move2048(boardState(cells), "right", spawnFour);
  assert.equal(next.status, "over");
  assert.equal(canMove2048(next), false);
});

test("does not allow continuing when the game has not been won", () => {
  const state = boardState(Array(16).fill(0));
  assert.equal(continue2048(state), state);
});

test("2048 is enabled and wired to its mobile game screen", () => {
  const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const game = getGameById("2048");
  assert.equal(game.players, "1 player");
  assert.ok(game.modes.includes("solo"));
  assert.match(app, /id="game2048Game"/);
  assert.match(app, /create2048Controller/);
  assert.match(app, /data-game2048-direction="left"/);
  assert.match(app, /game2048Back/);
  assert.match(app, /game\.id === "2048"/);
});
