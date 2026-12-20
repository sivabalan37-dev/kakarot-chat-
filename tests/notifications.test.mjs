import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");

test("home screen includes an accessible notification inbox and unread badge", () => {
  assert.match(app, /id="notificationDialog"/);
  assert.match(app, /id="notificationList"/);
  assert.match(app, /id="notificationBadge"/);
  assert.match(app, /function watchNotifications/);
  assert.match(app, /function renderNotifications/);
});

test("text messages and attachments create recipient inbox alerts atomically", () => {
  assert.equal((app.match(/notificationRef = doc\(collection\(db, "users", c\.p\.user_id, "notifications"\)\)/g) || []).length, 2);
  assert.match(app, /preview: text\.slice\(0, 120\)/);
  assert.match(app, /preview: label/);
});

test("notification access is owner-only and creation is tied to a real chat message", () => {
  assert.match(rules, /match \/notifications\/{notificationId}/);
  assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/messages\/\$\(request\.resource\.data\.message_id\)\)/);
  assert.match(rules, /allow get, list: if mine\(uid\)/);
  assert.match(rules, /request\.resource\.data\.read == true/);
});
