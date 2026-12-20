import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../permissions.js", import.meta.url), "utf8");

test("all three permission rationales are present", () => {
  assert.match(source, /Kakarot needs your camera for video calls and photos\./);
  assert.match(source, /Kakarot needs your mic so others can hear you\./);
  assert.match(source, /Get alerts for new messages, room invites and game invites\./);
});

test("permission rationale offers Not now and Allow before requesting", () => {
  assert.match(source, /later\.textContent = "Not now"/);
  assert.match(source, /allow\.textContent = "Allow"/);
  assert.ok(source.indexOf("await explainPermission(name)") < source.indexOf("Notification.requestPermission()"));
});

test("camera and microphone requests stop temporary media tracks", () => {
  assert.match(source, /navigator\.mediaDevices\.getUserMedia/);
  assert.match(source, /stream\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/);
});

test("notification onboarding prompt is shown only once per browser installation", () => {
  assert.match(source, /kc_notification_prompt_v1/);
  assert.match(source, /askForNotificationsOnce/);
});

test("permission settings can read status without requesting access", () => {
  assert.match(source, /export async function getPermissionStatus/);
  assert.match(source, /export async function showPermissionSettings/);
  assert.doesNotMatch(source, /function status\(name\)[\s\S]*?requestPermissions\(\)/);
});

test("denied permissions offer a route to device or browser settings", () => {
  assert.match(source, /if \(result === "denied"\)/);
  assert.match(source, /Open your device or browser settings/);
});

test("permission requests are exposed through a named allow action", () => {
  assert.match(source, /export async function requestPermission\(name\)/);
  assert.match(source, /if \(!\(await explainPermission\(name\)\)\) return "not-now"/);
});
