// Module 11.4 coverage: deck composition, pair resolution, and game completion.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryMatchState, flipMemoryCard, resolveMemoryPair, MEMORY_MATCH_SYMBOLS } from "../memory-match-logic.mjs";

test("creates a shuffled deck with exactly two of each symbol", () => {
  const state = createMemoryMatchState(() => 0.5);
  assert.equal(state.cards.length, 16);
  for (const symbol of MEMORY_MATCH_SYMBOLS) assert.equal(state.cards.filter(card => card.symbol === symbol).length, 2);
  assert.equal(state.status, "playing");
});

test("reveals two different cards and counts one move on resolution", () => {
  const state = createMemoryMatchState(() => 0.5);
  const first = flipMemoryCard(state, 0);
  const second = flipMemoryCard(first, 1);
  assert.equal(second.flipped.length, 2);
  const resolved = resolveMemoryPair(second);
  assert.equal(resolved.moves, 1);
  assert.equal(resolved.flipped.length, 0);
});

test("matched pairs stay matched and increment pair count", () => {
  const state = createMemoryMatchState(() => 0.5);
  const symbol = state.cards[0].symbol;
  const mate = state.cards.find(card => card.id !== 0 && card.symbol === symbol);
  const resolved = resolveMemoryPair(flipMemoryCard(flipMemoryCard(state, 0), mate.id));
  assert.equal(resolved.matches, 1);
  assert.equal(resolved.cards[0].matched, true);
  assert.equal(resolved.cards[mate.id].matched, true);
  assert.equal(flipMemoryCard(resolved, 0), resolved);
});

test("rejects repeated, matched, invalid and third flips", () => {
  const state = createMemoryMatchState(() => 0.5);
  const one = flipMemoryCard(state, 0);
  assert.equal(flipMemoryCard(one, 0), one);
  const two = flipMemoryCard(one, 1);
  assert.equal(flipMemoryCard(two, 2), two);
  assert.equal(flipMemoryCard(state, -1), state);
  assert.equal(flipMemoryCard(state, 16), state);
});

test("wins after all eight pairs are resolved", () => {
  let state = createMemoryMatchState(() => 0.5);
  for (const symbol of MEMORY_MATCH_SYMBOLS) {
    const ids = state.cards.filter(card => card.symbol === symbol).map(card => card.id);
    state = resolveMemoryPair(flipMemoryCard(flipMemoryCard(state, ids[0]), ids[1]));
  }
  assert.equal(state.matches, 8);
  assert.equal(state.status, "won");
  assert.equal(flipMemoryCard(state, 0), state);
});
