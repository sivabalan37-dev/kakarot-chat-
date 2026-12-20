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
  const statusBlock = source.match(/async function status\\(name\\) \\{([\\s\\S]*?)\\n\\}/);\n  assert.ok(statusBlock, "status function must exist");\n  assert.doesNotMatch(statusBlock[1], /requestPermissions\\(/);
});

test("denied permissions offer a route to device or browser settings", () => {
  assert.match(source, /if \(result === "denied"\)/);
  assert.match(source, /Open your device or browser settings/);
});

test("permission requests are exposed through a named allow action", () => {
  assert.match(source, /export async function requestPermission\(name\)/);
  assert.match(source, /if \(!\(await explainPermission\(name\)\)\) return "not-now"/);
});

test("Capacitor 7 permission plugins are imported explicitly for native builds", async () => {
  const bridge = await readFile(new URL("../native-permissions-entry.js", import.meta.url), "utf8");
  assert.match(bridge, /import \{ Camera \} from '@capacitor\/camera'/);
  assert.match(bridge, /import \{ PushNotifications \} from '@capacitor\/push-notifications'/);
  assert.match(bridge, /window\.KCPermissionPlugins = \{ Camera, PushNotifications \}/);
  assert.match(source, /await import\("\.\/native-permissions\.js"\)/);
});

test("permission settings fallback gives accurate manual settings instructions", () => {
  assert.match(source, /phone Settings → Apps → Kakarot Chat → Permissions/);
  assert.doesNotMatch(source, /app\.openUrl\(\{ url: "app-settings:" \}\)/);
});
