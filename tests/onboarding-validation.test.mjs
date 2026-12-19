import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUsername, validateUsername, usernameSuggestions } from "../onboarding-validation.mjs";

test("normalizes usernames case-insensitively", () => {
  assert.equal(normalizeUsername("  Kakarot_77 "), "kakarot_77");
});

test("accepts valid usernames", () => {
  assert.equal(validateUsername("Siva_77").valid, true);
  assert.equal(validateUsername("a12").valid, true);
});

test("rejects usernames outside the length limits", () => {
  assert.equal(validateUsername("ab").valid, false);
  assert.equal(validateUsername("a".repeat(21)).valid, false);
});

test("requires a leading letter and the allowed character set", () => {
  assert.equal(validateUsername("7player").valid, false);
  assert.equal(validateUsername("player-name").valid, false);
  assert.equal(validateUsername("player name").valid, false);
});

test("rejects blocked profanity terms", () => {
  assert.equal(validateUsername("badword_fuck").valid, false);
});

test("returns three well-formed suggestions", () => {
  const suggestions = usernameSuggestions("siva");
  assert.equal(suggestions.length, 3);
  assert.deepEqual(suggestions, ["siva_1", "siva_2", "siva_3"]);
  assert.ok(suggestions.every((name) => validateUsername(name).valid));
});
