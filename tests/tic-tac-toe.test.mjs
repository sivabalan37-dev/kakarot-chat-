import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createTicTacToeState, getTicTacToeOutcome, playTicTacToeMove,
  TIC_TAC_TOE_WIN_LINES
} from "../tic-tac-toe-logic.mjs";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const controller = await readFile(new URL("../tic-tac-toe-game.mjs", import.meta.url), "utf8");

function play(state, moves) {
  return moves.reduce((current, index) => playTicTacToeMove(current, index), state);
}

test("new match starts with an empty board and X first", () => {
  const state = createTicTacToeState();
  assert.equal(state.board.length, 9);
  assert.ok(state.board.every((cell) => cell === null));
  assert.equal(state.currentPlayer, "X");
  assert.equal(state.status, "playing");
});

test("players alternate turns and occupied or invalid squares are ignored", () => {
  let state = createTicTacToeState();
  state = playTicTacToeMove(state, 4);
  assert.equal(state.board[4], "X");
  assert.equal(state.currentPlayer, "O");
  const unchanged = playTicTacToeMove(state, 4);
  assert.equal(unchanged, state);
  assert.equal(playTicTacToeMove(state, -1), state);
  assert.equal(playTicTacToeMove(state, 9), state);
});

test("detects X wins across a row, column and diagonal", () => {
  const row = play(createTicTacToeState(), [0, 3, 1, 4, 2]);
  assert.deepEqual({status: row.status, winner: row.winner, line: row.winningLine},
    {status: "won", winner: "X", line: [0, 1, 2]});

  const column = play(createTicTacToeState(), [0, 1, 3, 2, 6]);
  assert.equal(column.winner, "X");
  assert.deepEqual(column.winningLine, [0, 3, 6]);

  const diagonal = play(createTicTacToeState(), [0, 1, 4, 2, 8]);
  assert.equal(diagonal.winner, "X");
  assert.deepEqual(diagonal.winningLine, [0, 4, 8]);
});

test("detects O wins and rejects moves after a win", () => {
  const state = play(createTicTacToeState(), [0, 3, 1, 4, 8, 5]);
  assert.equal(state.status, "won");
  assert.equal(state.winner, "O");
  assert.deepEqual(state.winningLine, [3, 4, 5]);
  assert.equal(playTicTacToeMove(state, 2), state);
});

test("detects a draw when all nine squares are filled without a winner", () => {
  const state = play(createTicTacToeState(), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(state.status, "draw");
  assert.equal(state.winner, null);
  assert.equal(state.moves, 9);
});

test("supports O as the starting player and validates board shape", () => {
  assert.equal(createTicTacToeState("O").currentPlayer, "O");
  assert.throws(() => getTicTacToeOutcome([]), TypeError);
  assert.equal(TIC_TAC_TOE_WIN_LINES.length, 8);
});

test("Tic-Tac-Toe game screen is wired into the catalogue and app navigation", () => {
  assert.match(app, /id="ticTacToeGame"/);
  assert.match(app, /data-cell=/);
  assert.match(app, /game\.id === "tic-tac-toe"/);
  assert.match(app, /createTicTacToeController/);
  assert.match(app, /ticTacToeController\.start\(\)/);
  assert.match(app, /id="ticTacToeBack"/);
  assert.match(controller, /tttNewRound/);
  assert.match(controller, /tttResetMatch/);
});
