import test from "node:test";
import assert from "node:assert/strict";
import { createConnectFourState, dropConnectFourDisc, getConnectFourOutcome } from "../connect-four-logic.mjs";

function playColumns(columns) {
  return columns.reduce((state, column) => dropConnectFourDisc(state, column), createConnectFourState());
}

test("starts with an empty 6 by 7 board and red", () => {
  const state = createConnectFourState();
  assert.equal(state.board.length, 42);
  assert.equal(state.currentPlayer, "R");
  assert.equal(state.status, "playing");
});

test("drops discs to the lowest available row and alternates players", () => {
  const state = playColumns([3, 3, 3]);
  assert.equal(state.board[38], "R");
  assert.equal(state.board[31], "Y");
  assert.equal(state.board[24], "R");
  assert.equal(state.currentPlayer, "Y");
});

test("rejects invalid columns and full columns without changing state", () => {
  const state = playColumns([0, 0, 0, 0, 0, 0]);
  assert.equal(dropConnectFourDisc(state, 0), state);
  const before = createConnectFourState();
  assert.equal(dropConnectFourDisc(before, 7), before);
  assert.equal(dropConnectFourDisc(before, -1), before);
});

test("detects horizontal, vertical, and both diagonal wins", () => {
  const horizontal = playColumns([0, 6, 1, 6, 2, 5, 3]);
  assert.equal(horizontal.status, "won");
  assert.equal(horizontal.winner, "R");
  assert.equal(horizontal.winningCells.length, 4);

  const vertical = playColumns([0, 1, 0, 1, 0, 1, 0]);
  assert.equal(vertical.winner, "R");

  const rising = playColumns([0, 1, 1, 2, 4, 2, 2, 3, 4, 3, 5, 3, 3]);
  assert.equal(rising.winner, "R");

  const falling = playColumns([3, 2, 2, 1, 4, 1, 1, 0, 4, 0, 5, 0, 6, 0]);
  assert.equal(falling.winner, "Y");
});

test("does not accept moves after a win", () => {
  const state = playColumns([0, 6, 1, 6, 2, 5, 3]);
  assert.equal(dropConnectFourDisc(state, 4), state);
});

test("returns a draw when the board is full without a winning line", () => {
  const board = Array(42).fill("R");
  assert.throws(() => getConnectFourOutcome([]), TypeError);
  const noWin = [
    "Y","Y","R","R","Y","Y","R",
    "R","Y","Y","R","R","Y","Y",
    "Y","R","R","Y","Y","R","Y",
    "Y","R","Y","Y","R","R","Y",
    "Y","Y","R","Y","Y","R","R",
    "R","Y","Y","R","Y","Y","R"
  ];
  assert.equal(getConnectFourOutcome(noWin).status, "draw");
  assert.equal(board.length, 42);
});

test("new state accepts yellow as the starter", () => {
  assert.equal(createConnectFourState("Y").currentPlayer, "Y");
});
