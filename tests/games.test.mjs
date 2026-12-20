import test from "node:test";
import assert from "node:assert/strict";
import { GAME_CATALOG, filterGames, getGameById } from "../games.mjs";

test("game shell exposes exactly thirteen uniquely identified classic games", () => {
  assert.equal(GAME_CATALOG.length, 13);
  assert.equal(new Set(GAME_CATALOG.map((game) => game.id)).size, 13);
  assert.ok(GAME_CATALOG.every((game) => game.title && game.description && game.icon));
});

test("each game has a supported mode and player description", () => {
  for (const game of GAME_CATALOG) {
    assert.ok(game.players.length > 0);
    assert.ok(game.modes.length > 0);
    assert.ok(game.modes.every((mode) => ["solo", "multiplayer"].includes(mode)));
  }
});

test("search is case-insensitive and matches titles, genres, descriptions and tags", () => {
  assert.deepEqual(filterGames("SNAKE").map((game) => game.id), ["snake"]);
  assert.ok(filterGames("board").length >= 3);
  assert.ok(filterGames("memory").some((game) => game.id === "memory-match"));
  assert.ok(filterGames("falling shapes").some((game) => game.id === "block-drop"));
});

test("solo and two-player filters return only supported game modes", () => {
  const solo = filterGames("", "solo");
  const multi = filterGames("", "multiplayer");
  assert.ok(solo.length > 0 && solo.every((game) => game.modes.includes("solo")));
  assert.ok(multi.length > 0 && multi.every((game) => game.modes.includes("multiplayer")));
  assert.equal(filterGames("", "unknown").length, 13);
});

test("game lookup returns a known game or null without throwing", () => {
  assert.equal(getGameById("chess").title, "Chess");
  assert.equal(getGameById("not-a-game"), null);
});
