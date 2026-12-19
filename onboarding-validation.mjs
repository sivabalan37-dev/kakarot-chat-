const PROFANITY = new Set(["fuck", "shit", "bitch", "asshole", "bastard"]);

export function normalizeUsername(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function validateUsername(value) {
  const username = String(value ?? "").trim();
  if (username.length < 3 || username.length > 20) {
    return { valid: false, reason: "Username must be 3–20 characters long." };
  }
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(username)) {
    return { valid: false, reason: "Start with a letter; use only letters, numbers and underscores." };
  }
  const words = username.toLowerCase().split(/[_\d]+/).filter(Boolean);
  if (words.some((word) => PROFANITY.has(word))) {
    return { valid: false, reason: "Please choose a different username." };
  }
  return { valid: true, reason: "", username, normalized: normalizeUsername(username) };
}

export function usernameSuggestions(value) {
  const cleaned = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const base = /^[a-z]/.test(cleaned) ? cleaned : "player";
  const prefix = base.slice(0, 16);
  return [1, 2, 3].map((n) => prefix + "_" + n);
}
