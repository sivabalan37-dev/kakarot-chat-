import {
  createSudokuState,
  getSudokuConflicts,
  resetSudokuState,
  selectSudokuCell,
  setSudokuCell
} from "./sudoku-logic.mjs";

export function createSudokuController(root) {
  if (!root) throw new TypeError("Sudoku root is required.");
  const board = root.querySelector("#sudokuBoard");
  const status = root.querySelector("#sudokuStatus");
  const pad = root.querySelector("#sudokuNumberPad");
  const restartButton = root.querySelector("#sudokuRestart");
  const newButton = root.querySelector("#sudokuNewPuzzle");
  if (!board || !status || !pad || !restartButton || !newButton) {
    throw new Error("Sudoku screen is incomplete.");
  }

  let state = createSudokuState();
  let destroyed = false;

  function render() {
    if (destroyed) return;
    board.replaceChildren();
    const conflicts = getSudokuConflicts(state.board);
    const selected = state.selected;
    const selectedRow = Number.isInteger(selected) ? Math.floor(selected / 9) : -1;
    const selectedColumn = Number.isInteger(selected) ? selected % 9 : -1;
    const selectedBoxRow = Math.floor(selectedRow / 3);
    const selectedBoxColumn = Math.floor(selectedColumn / 3);
    const selectedValue = Number.isInteger(selected) ? state.board[selected] : 0;

    for (let index = 0; index < 81; index++) {
      const row = Math.floor(index / 9);
      const column = index % 9;
      const value = state.board[index];
      const fixed = state.puzzle[index] !== 0;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "sudoku-cell";
      cell.dataset.sudokuCell = String(index);
      cell.textContent = value ? String(value) : "";
      cell.disabled = state.status === "won";
      if (fixed) cell.classList.add("given");
      else if (value) cell.classList.add("entered");
      if (index === selected) cell.classList.add("selected");
      if (selected >= 0 && (row === selectedRow || column === selectedColumn ||
          (Math.floor(row / 3) === selectedBoxRow && Math.floor(column / 3) === selectedBoxColumn))) {
        cell.classList.add("related");
      }
      if (value && selectedValue && value === selectedValue) cell.classList.add("same-number");
      if (conflicts.has(index)) cell.classList.add("conflict");
      cell.setAttribute("aria-label", "Row " + (row + 1) + ", column " + (column + 1) +
        (value ? ", " + value : ", empty") + (fixed ? ", given clue" : ""));
      cell.setAttribute("aria-pressed", String(index === selected));
      board.append(cell);
    }

    const selectedIsEditable = Number.isInteger(selected) && state.puzzle[selected] === 0 && state.status === "playing";
    for (const button of pad.querySelectorAll("[data-sudoku-value]")) {
      button.disabled = !selectedIsEditable;
    }
    const erase = root.querySelector("#sudokuErase");
    if (erase) erase.disabled = !selectedIsEditable;

    if (state.status === "won") {
      status.textContent = "Puzzle solved! Great work.";
    } else if (conflicts.size) {
      status.textContent = "Some entries conflict. Review the highlighted cells.";
    } else if (!Number.isInteger(selected)) {
      status.textContent = "Choose an empty cell, then enter a digit from 1 to 9.";
    } else if (!selectedIsEditable) {
      status.textContent = "That is a given clue. Select an empty cell to enter a digit.";
    } else {
      status.textContent = "Selected row " + (selectedRow + 1) + ", column " + (selectedColumn + 1) + ". Choose a digit.";
    }
  }

  function newPuzzle() {
    state = createSudokuState();
    render();
  }

  function onClick(event) {
    const cell = event.target.closest("[data-sudoku-cell]");
    if (cell && board.contains(cell)) {
      state = selectSudokuCell(state, Number(cell.dataset.sudokuCell));
      render();
      return;
    }

    const digitButton = event.target.closest("[data-sudoku-value]");
    if (digitButton && pad.contains(digitButton)) {
      state = setSudokuCell(state, Number(digitButton.dataset.sudokuValue));
      render();
      return;
    }

    if (event.target.closest("#sudokuErase")) {
      state = setSudokuCell(state, 0);
      render();
      return;
    }
    if (event.target.closest("#sudokuRestart")) {
      state = resetSudokuState(state);
      render();
      return;
    }
    if (event.target.closest("#sudokuNewPuzzle")) newPuzzle();
  }

  function onKeyDown(event) {
    if (/^[1-9]$/.test(event.key)) {
      state = setSudokuCell(state, Number(event.key));
      render();
      event.preventDefault();
    } else if (event.key === "Backspace" || event.key === "Delete") {
      state = setSudokuCell(state, 0);
      render();
      event.preventDefault();
    }
  }

  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKeyDown);
  render();

  return {
    start: render,
    restart: newPuzzle,
    getState: () => state,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKeyDown);
      board.replaceChildren();
    }
  };
}
