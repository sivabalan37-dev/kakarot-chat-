const RATIONALES = {
  camera: { title: "Allow camera access?", reason: "Kakarot needs your camera for video calls and photos." },
  microphone: { title: "Allow microphone access?", reason: "Kakarot needs your mic so others can hear you." },
  notifications: { title: "Turn on notifications?", reason: "Get alerts for new messages, room invites and game invites." }
};

async function nativePlugin(name) {
  const cap = window.Capacitor;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return null;
  try {
    // Capacitor 7 plugins must be imported through their package entry points.
    // The Android build creates this local bundle; web builds never need it.
    if (!window.KCPermissionPlugins) await import("./native-permissions.js");
  } catch (error) {
    console.warn("Native permission plugin bundle unavailable:", error);
  }
  const plugins = window.KCPermissionPlugins || cap.Plugins || {};
  return plugins[name] || null;
}

function explainPermission(name) {
  const item = RATIONALES[name];
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "permission-dialog";
    const icon = name === "camera" ? "📷" : name === "microphone" ? "🎙️" : "🔔";
    const title = document.createElement("h2");
    title.textContent = icon + " " + item.title;
    const reason = document.createElement("p");
    reason.textContent = item.reason;
    const actions = document.createElement("div");
    actions.className = "permission-actions";
    const later = document.createElement("button");
    later.type = "button";
    later.textContent = "Not now";
    const allow = document.createElement("button");
    allow.type = "button";
    allow.className = "pri";
    allow.textContent = "Allow";
    later.addEventListener("click", () => { dialog.close(); dialog.remove(); resolve(false); });
    allow.addEventListener("click", () => { dialog.close(); dialog.remove(); resolve(true); });
    actions.append(later, allow);
    dialog.append(title, reason, actions);
    document.body.append(dialog);
    dialog.addEventListener("cancel", () => { dialog.remove(); resolve(false); }, { once: true });
    dialog.showModal();
  });
}

async function browserStatus(name) {
  if (name === "notifications") {
    if (!("Notification" in window)) return "unsupported";
    return Notification.permission;
  }
  if (!navigator.permissions || !navigator.permissions.query) return "unknown";
  try { return (await navigator.permissions.query({ name })).state; }
  catch { return "unknown"; }
}

async function status(name) {
  if (name === "camera" || name === "microphone") {
    const plugin = await nativePlugin("Camera");
    if (name === "camera" && plugin && plugin.checkPermissions) {
      const p = await plugin.checkPermissions();
      return p.camera || p.photos || "unknown";
    }
    const p = await nativePlugin("Microphone");
    if (name === "microphone" && p && p.checkPermissions) {
      const result = await p.checkPermissions();
      return result.microphone || result.audio || "unknown";
    }
  }
  const push = await nativePlugin("PushNotifications");
  if (name === "notifications" && push && push.checkPermissions) {
    const p = await push.checkPermissions();
    return p.receive || "unknown";
  }
  return browserStatus(name);
}

async function openSettings() {
  // Capacitor App has no cross-platform open-settings method. Give accurate
  // manual directions instead of calling a nonexistent plugin API.
  window.alert("Open your phone Settings → Apps → Kakarot Chat → Permissions, then allow the permission. For the website, open your browser's site settings.");
}

async function request(name) {
  if (!(await explainPermission(name))) return "not-now";
  try {
    if (name === "notifications") {
      const push = await nativePlugin("PushNotifications");
      if (push && push.requestPermissions) {
        const result = await push.requestPermissions();
        return result.receive || "unknown";
      }
      if (!("Notification" in window)) return "unsupported";
      return await Notification.requestPermission();
    }

    const pluginName = name === "camera" ? "Camera" : "Microphone";
    const plugin = await nativePlugin(pluginName);
    if (plugin && plugin.requestPermissions) {
      const result = await plugin.requestPermissions();
      return result[name] || result.camera || result.microphone || "unknown";
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return "unsupported";
    const stream = await navigator.mediaDevices.getUserMedia(
      name === "camera" ? { video: true, audio: false } : { audio: true, video: false }
    );
    stream.getTracks().forEach((track) => track.stop());
    return "granted";
  } catch (error) {
    if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) return "denied";
    console.error("Permission request failed:", name, error);
    return "error";
  }
}

export async function requestPermission(name) {
  if (!RATIONALES[name]) throw new Error("Unsupported permission");
  const result = await request(name);
  if (result === "denied") {
    const go = window.confirm("Permission is blocked. Open your device or browser settings to change it?");
    if (go) await openSettings();
  }
  return result;
}

// Request a live stream only after a call is started or accepted. Unlike the settings
// permission check, this returns the stream so WebRTC can use it without prompting twice.
export async function requestCallMedia(kind) {
  if (kind !== "audio" && kind !== "video") throw new Error("Unsupported call type");
  const permissions = kind === "video" ? ["microphone", "camera"] : ["microphone"];
  for (const name of permissions) {
    if (!(await explainPermission(name))) return null;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Live calls are not supported in this browser or app version.");
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: kind === "video"
        ? { facingMode: { ideal: "user" }, width: { ideal: 640 }, height: { ideal: 480 } }
        : false
    });
  } catch (error) {
    if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) {
      const go = window.confirm("Camera or microphone access is blocked. Open your device or browser settings to change it?");
      if (go) await openSettings();
    }
    throw error;
  }
}

export async function getPermissionStatus(name) {
  if (!RATIONALES[name]) throw new Error("Unsupported permission");
  return status(name);
}

export async function showPermissionSettings(render) {
  const names = ["camera", "microphone", "notifications"];
  const values = await Promise.all(names.map(async (name) => [name, await status(name)]));
  render(Object.fromEntries(values));
}

export async function askForNotificationsOnce() {
  if (localStorage.getItem("kc_notification_prompt_v1") === "shown") return;
  localStorage.setItem("kc_notification_prompt_v1", "shown");
  if (await status("notifications") === "granted") return "granted";
  return requestPermission("notifications");
}
