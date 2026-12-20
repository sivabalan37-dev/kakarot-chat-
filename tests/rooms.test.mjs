import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  ROOM_CODE_ALPHABET, normalizeRoomCode, validateRoomName,
  validateMemberLimit, generateRoomCode
} from "../rooms-validation.mjs";

const rules = await readFile(new URL("../firestore.rules", import.meta.url), "utf8");
const app = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("room codes normalize whitespace and case", () => {
  assert.equal(normalizeRoomCode(" abcd23 "), "ABCD23");
});

test("room codes use the unambiguous 32-character alphabet", () => {
  assert.equal(ROOM_CODE_ALPHABET.length, 32);
  assert.doesNotMatch(ROOM_CODE_ALPHABET, /[IO01]/);
});

test("room code generator returns six characters from the approved alphabet", () => {
  const code = generateRoomCode((bytes) => {
    bytes.set([0, 1, 2, 29, 30, 31]);
    return bytes;
  });
  assert.equal(code.length, 6);
  assert.ok([...code].every((char) => ROOM_CODE_ALPHABET.includes(char)));
});

test("room names are trimmed and limited to 40 characters", () => {
  assert.deepEqual(validateRoomName("  Friends  "), { valid: true, value: "Friends" });
  assert.equal(validateRoomName(" ").valid, false);
  assert.equal(validateRoomName("x".repeat(41)).valid, false);
});

test("member limits accept only whole numbers from 2 to 50", () => {
  assert.equal(validateMemberLimit("10").valid, true);
  for (const value of [1, 51, 2.5, "abc"]) assert.equal(validateMemberLimit(value).valid, false);
});

test("room authorization is membership-scoped and code documents cannot be listed", () => {
  assert.match(rules, /match \/rooms\/{roomId}/);
  assert.match(rules, /allow get: if isRoomMember\(roomId\)/);
  assert.match(rules, /memberUid == request\.auth\.uid/);
  assert.match(rules, /resource\.data\.visibility == "public" && resource\.data\.status == "open"/);
  assert.match(rules, /match \/room_codes\/{code}/);
  assert.match(rules, /allow list: if false/);
});

test("joining a room requires an open public room, a valid code mapping and available capacity", () => {
  assert.match(rules, /visibility == "public"/);
  assert.match(rules, /member_count.*max_members/s);
  assert.match(rules, /room_codes/);
  assert.match(rules, /getAfter\(.*member_count/s);
});

test("room joins require a per-user attempt record limited to five in ten minutes", () => {
  assert.match(rules, /match \/room_join_limits\/{limitId}/);
  assert.match(rules, /duration\.value\(10, 'm'\)/);
  assert.match(rules, /request\.resource\.data\.attempts <= 5/);
  assert.match(rules, /getAfter\(roomJoinLimitPath\(request\.auth\.uid\)\)/);
  assert.match(app, /room_join_limits/);
  assert.match(app, /previous\.attempts >= 5/);
});

test("room expiry is immutable and enforced on joins and messages", () => {
  assert.match(rules, /expires_at is timestamp/);
  assert.match(rules, /request\.resource\.data\.expires_at >= request\.time \+ duration\.value\(59, 'm'\)/);
  assert.match(rules, /request\.resource\.data\.expires_at <= request\.time \+ duration\.value\(7, 'd'\)/);
  assert.match(rules, /resource\.data\.expires_at > request\.time/);
  assert.match(app, /roomExpiry/);
  assert.match(app, /Timestamp\.fromMillis\(Date\.now\(\) \+ expiryMs\)/);
});

test("room messages require current membership and an open room to send", () => {
  assert.match(rules, /match \/messages\/{messageId}/);
  const roomRules = rules.slice(rules.indexOf("match /rooms/{roomId} {"));
  assert.ok(roomRules.includes("match /messages/{messageId} {"));
  assert.match(roomRules, /allow read: if isRoomMember\(roomId\)/);
  assert.match(roomRules, /get\([\s\S]*?status == "open"/);
});

test("room UI exposes create, join, member management and room messaging", () => {
  for (const id of ["roomsOpen", "roomCreate", "roomJoin", "myRooms", "roomMembers", "roomComposer", "roomClose", "roomLeave"]) {
    assert.match(app, new RegExp('id="' + id + '"'));
  }
  assert.match(app, /removeRoomMember/);
  assert.match(app, /closeRoom/);
  assert.match(app, /leaveRoom/);
});

test("room owner tools include code rotation, ownership transfer, mute, ban and unban", () => {
  for (const token of ["renameRoom", "regenerateRoomCode", "transferRoomOwnership", "setRoomMemberMuted", "banRoomMember", "unbanRoomMember"]) {
    assert.match(app, new RegExp("function " + token));
  }
  assert.match(rules, /match \/bans\/{bannedUid}/);
  assert.match(rules, /request\.resource\.data\.muted is bool/);
  assert.match(rules, /request\.resource\.data\.role == "owner"/);
  assert.match(rules, /!exists\(roomBanPath\(roomId, memberUid\)\)/);
  assert.match(rules, /\.data\.muted != true/);
});

test("private-room password checks are not faked in the client", () => {
  assert.match(app, /trusted-server password verification/);
  assert.doesNotMatch(app, /password_hash\s*:/);
});
