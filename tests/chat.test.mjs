import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  MAX_CHAT_TEXT_LENGTH, MAX_ATTACHMENT_BYTES, MESSAGE_EDIT_WINDOW_MS,
  validateMessageText, validateAttachmentFile, sanitizeAttachmentName, canEditMessage
} from "../chat-validation.mjs";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const storageRules = await readFile(new URL("../storage.rules", import.meta.url), "utf8");

test("chat text is trimmed and limited to 4,000 characters", () => {
  assert.deepEqual(validateMessageText("  Hello  "), { valid: true, value: "Hello" });
  assert.equal(validateMessageText("  ").valid, false);
  assert.equal(validateMessageText("x".repeat(MAX_CHAT_TEXT_LENGTH + 1)).valid, false);
  assert.equal(MAX_CHAT_TEXT_LENGTH, 4000);
});

test("attachments reject empty, oversized and executable files", () => {
  assert.equal(validateAttachmentFile({ name: "empty.pdf", size: 0, type: "application/pdf" }).valid, false);
  assert.equal(validateAttachmentFile({ name: "big.pdf", size: MAX_ATTACHMENT_BYTES + 1, type: "application/pdf" }).valid, false);
  assert.equal(validateAttachmentFile({ name: "virus.apk", size: 10, type: "application/octet-stream" }).valid, false);
});

test("attachments accept supported image, PDF and Office file types", () => {
  assert.equal(validateAttachmentFile({ name: "photo.png", size: 100, type: "image/png" }).valid, true);
  assert.equal(validateAttachmentFile({ name: "notes.pdf", size: 100, type: "application/pdf" }).valid, true);
  assert.equal(validateAttachmentFile({ name: "sheet.xlsx", size: 100, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }).valid, true);
});

test("attachment names are sanitized and bounded", () => {
  assert.equal(sanitizeAttachmentName("my photo!!.png"), "my photo__.png");
  assert.equal(sanitizeAttachmentName("x".repeat(120)).length, 100);
  assert.equal(sanitizeAttachmentName(""), "file");
});

test("only the sender can edit a non-attachment message inside the 15 minute window", () => {
  const sent = 1_000_000;
  const base = { sender_id: "alice", sent_at: sent, attachment_url: "", deleted_for_all: false };
  assert.equal(canEditMessage(base, "alice", sent + MESSAGE_EDIT_WINDOW_MS - 1), true);
  assert.equal(canEditMessage(base, "alice", sent + MESSAGE_EDIT_WINDOW_MS + 1), false);
  assert.equal(canEditMessage(base, "bob", sent + 1000), false);
  assert.equal(canEditMessage({ ...base, attachment_url: "https://file" }, "alice", sent + 1000), false);
  assert.equal(canEditMessage({ ...base, deleted_for_all: true }, "alice", sent + 1000), false);
});

test("chat UI includes pagination and message-level actions", () => {
  assert.match(app, /id="loadOlder"/);
  assert.match(app, /Delete for everyone/);
  assert.match(app, /Edit message/);
  assert.match(app, /startAfter/);
});

test("Firestore validates both block directions and restricts message edits/deletion", () => {
  assert.match(rules, /users\/\$\(request\.resource\.data\.sender_id\)\/blocked/);
  assert.match(rules, /users\/\$\(request\.resource\.data\.receiver_id\)\/blocked/);
  assert.match(rules, /edited_at/);
  assert.match(rules, /deleted_for_all/);
  assert.match(rules, /duration\.value\(15, 'm'\)/);
});

test("attachments keep a 15 MB server-side limit and allow uploader-only deletion", () => {
  assert.match(storageRules, /request\.resource\.size <= 15 \* 1024 \* 1024/);
  assert.match(storageRules, /allow delete: if isMember\(\) && request\.auth\.uid == uid/);
});
