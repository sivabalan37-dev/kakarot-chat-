import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  countSudokuSolutions,
  createSudokuState,
  getSudokuConflicts,
  isSudokuComplete,
  resetSudokuState,
  selectSudokuCell,
  setSudokuCell
} from "../sudoku-logic.mjs";
import { getGameById } from "../games.mjs";

function groupsOf(board) {
  const groups = [];
  for (let row = 0; row < 9; row++) groups.push(board.slice(row * 9, row * 9 + 9));
  for (let column = 0; column < 9; column++) groups.push(Array.from({ length: 9 }, (_, row) => board[row * 9 + column]));
  for (let boxRow = 0; boxRow < 3; boxRow++) {
    for (let boxColumn = 0; boxColumn < 3; boxColumn++) {
      const group = [];
      for (let row = 0; row < 3; row++) {
        for (let column = 0; column < 3; column++) {
          group.push(board[(boxRow * 3 + row) * 9 + boxColumn * 3 + column]);
        }
      }
      groups.push(group);
    }
  }
  return groups;
}

const solved = Array.from({ length: 81 }, (_, index) => {
  const row = Math.floor(index / 9);
  const column = index % 9;
  return (row * 3 + Math.floor(row / 3) + column) % 9 + 1;
});

function fixture() {
  const puzzle = solved.slice();
  puzzle[0] = 0;
  puzzle[1] = 0;
  return {
    solution: solved.slice(),
    puzzle,
    board: puzzle.slice(),
    selected: 0,
    status: "playing"
  };
}

test("generates a valid completed Sudoku solution", () => {
  const state = createSudokuState(() => 0.37);
  for (const group of groupsOf(state.solution)) {
    assert.deepEqual([...group].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  }
});

test("generated puzzle keeps solution clues and has a unique solution", () => {
  const state = createSudokuState(() => 0.21);
  assert.equal(state.puzzle.length, 81);
  for (let index = 0; index < 81; index++) {
    if (state.puzzle[index] !== 0) assert.equal(state.puzzle[index], state.solution[index]);
  }
  assert.equal(countSudokuSolutions(state.puzzle, 2), 1);
  assert.ok(state.puzzle.filter((value) => value === 0).length >= 30);
});

test("solution counter rejects invalid and contradictory boards", () => {
  assert.equal(countSudokuSolutions([], 2), 0);
  const invalid = solved.slice();
  invalid[0] = 12;
  assert.equal(countSudokuSolutions(invalid, 2), 0);
  const duplicate = solved.slice();
  duplicate[1] = duplicate[0];
  assert.equal(countSudokuSolutions(duplicate, 2), 0);
});

test("selects a valid cell and ignores invalid selections", () => {
  const state = fixture();
  assert.equal(selectSudokuCell(state, 90), state);
  assert.equal(selectSudokuCell(state, -1), state);
  assert.equal(selectSudokuCell(state, 1).selected, 1);
});

test("does not allow changing a given clue", () => {
  const state = fixture();
  const given = { ...state, selected: 2 };
  assert.equal(setSudokuCell(given, 9), given);
});

test("enters and clears a digit in the selected empty cell", () => {
  let state = fixture();
  state = setSudokuCell(state, 1);
  assert.equal(state.board[0], 1);
  state = setSudokuCell(state, 0);
  assert.equal(state.board[0], 0);
});

test("rejects invalid digits and writes without an editable selection", () => {
  const state = fixture();
  assert.equal(setSudokuCell(state, 10), state);
  assert.equal(setSudokuCell(state, -1), state);
  assert.equal(setSudokuCell(state, 1.5), state);
  assert.equal(setSudokuCell({ ...state, selected: null }, 1).selected, null);
});

test("detects duplicate values in rows, columns and boxes", () => {
  const row = fixture();
  row.board[0] = 1;
  row.board[1] = 1;
  assert.ok(getSudokuConflicts(row.board).has(0));
  assert.ok(getSudokuConflicts(row.board).has(1));

  const column = fixture();
  column.board[0] = 1;
  column.board[9] = 1;
  assert.ok(getSudokuConflicts(column.board).has(0));
  assert.ok(getSudokuConflicts(column.board).has(9));

  const box = fixture();
  box.board[0] = 1;
  box.board[10] = 1;
  assert.ok(getSudokuConflicts(box.board).has(0));
  assert.ok(getSudokuConflicts(box.board).has(10));
});

test("does not mark an incomplete board as solved", () => {
  const state = fixture();
  assert.equal(isSudokuComplete(state.board, state.solution), false);
  assert.equal(state.status, "playing");
});

test("marks the puzzle complete only after every correct digit is entered", () => {
  let state = fixture();
  state = setSudokuCell(state, solved[0]);
  state = selectSudokuCell(state, 1);
  state = setSudokuCell(state, solved[1]);
  assert.equal(state.status, "won");
  assert.equal(isSudokuComplete(state.board, state.solution), true);
  assert.equal(setSudokuCell(state, 0), state);
});

test("restart restores the original puzzle and a playable state", () => {
  let state = fixture();
  state = setSudokuCell(state, 5);
  const restarted = resetSudokuState(state);
  assert.deepEqual(restarted.board, restarted.puzzle);
  assert.equal(restarted.status, "playing");
  assert.equal(restarted.selected, 0);
});

test("Sudoku is playable from the Game Library and has a connected screen", () => {
  const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.equal(getGameById("sudoku").players, "1 player");
  assert.equal(getGameById("sudoku").playable, true);
  assert.match(app, /id="sudokuGame"/);
  assert.match(app, /createSudokuController/);
  assert.match(app, /sudokuNumberPad/);
});
