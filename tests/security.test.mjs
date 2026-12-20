import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateAttachmentFile, isSafeAttachmentUrl } from "../chat-validation.mjs";

const app = await readFile(new URL("../index.html", import.meta.url), "utf8");
const firestore = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const storage = await readFile(new URL("../storage.rules", import.meta.url), "utf8");

test("attachment validator accepts common passive image formats and rejects SVG", () => {
  assert.equal(validateAttachmentFile({ name: "photo.png", type: "image/png", size: 1024 }).valid, true);
  assert.equal(validateAttachmentFile({ name: "photo.webp", type: "image/webp", size: 1024 }).valid, true);
  assert.equal(validateAttachmentFile({ name: "diagram.svg", type: "image/svg+xml", size: 1024 }).valid, false);
  assert.equal(validateAttachmentFile({ name: "diagram.svgz", type: "image/svg+xml", size: 1024 }).valid, false);
  assert.equal(validateAttachmentFile({ name: "page.html", type: "text/html", size: 1024 }).valid, false);
});

test("attachment URL validation requires HTTPS Firebase Storage and the expected object path", () => {
  const url = "https://firebasestorage.googleapis.com/v0/b/demo/o/chat_uploads%2Fchat_one%2Fuser_one%2Ffile.png?alt=media&token=test";
  assert.equal(isSafeAttachmentUrl(url, "chat_uploads/chat_one/user_one/file.png"), true);
  assert.equal(isSafeAttachmentUrl(url, "chat_uploads/other_chat/user_one/file.png"), false);
  assert.equal(isSafeAttachmentUrl("https://example.com/file.png"), false);
  assert.equal(isSafeAttachmentUrl("http://firebasestorage.googleapis.com/v0/b/demo/o/chat_uploads%2Fx"), false);
  assert.equal(isSafeAttachmentUrl("javascript:alert(1)"), false);
});

test("message rendering never creates attachment links without URL and path validation", () => {
  assert.match(app, /isSafeAttachmentUrl\(m\.attachment_url, m\.attachment_path \|\| ""\)/);
  assert.match(app, /Attachment unavailable/);
  assert.match(app, /rel: "noopener noreferrer"/);
  assert.doesNotMatch(app, /\binnerHTML\s*=|\bouterHTML\s*=|insertAdjacentHTML\s*\(/);
});

test("profile directory listing is bounded and both profile-search branches set limits", () => {
  assert.match(firestore, /allow list: if signedIn\(\)\s*&& request\.query\.limit != null\s*&& request\.query\.limit <= 10/);
  assert.match(app, /where\("email_hash", "==", await sha\(t\)\), limit\(1\)/);
  assert.match(app, /endAt\(t \+ "\\uf8ff"\), limit\(10\)/);
});

test("report writes are restricted to a real direct-chat participant pair", () => {
  const reports = firestore.slice(firestore.indexOf("match /reports/{reportId}"));
  assert.match(reports, /keys\(\)\.hasAll/);
  assert.match(reports, /keys\(\)\.hasOnly/);
  assert.match(reports, /request\.auth\.uid in get\(chatPath\(request\.resource\.data\.chat_id\)\)\.data\.participants/);
  assert.match(reports, /request\.resource\.data\.reported_id in get\(chatPath\(request\.resource\.data\.chat_id\)\)\.data\.participants/);
  assert.match(reports, /request\.resource\.data\.reason\.size\(\) <= 500/);
  assert.match(reports, /request\.resource\.data\.created_at == request\.time/);
});

test("Storage rules exclude wildcard image and audio types", () => {
  assert.match(storage, /image\/\(png\|jpeg\|gif\|webp\|avif\|heic\|heif\)/);
  assert.match(storage, /audio\/\(mpeg\|mp4\|ogg\|wav\|webm\|aac\|flac\|x-m4a\)/);
  assert.doesNotMatch(storage, /contentType\.matches\('image\/\.\*'\)/);
  assert.doesNotMatch(storage, /contentType\.matches\('audio\/\.\*'\)/);
});
