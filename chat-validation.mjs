export const MAX_CHAT_TEXT_LENGTH = 4000;
export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
export const MESSAGE_EDIT_WINDOW_MS = 15 * 60 * 1000;

const BLOCKED_EXTENSIONS = /\.(exe|apk|bat|cmd|com|msi|mjs|js|html?|jar|sh|ps1|vbs|dmg)$/i;
const ALLOWED_MIME = [
  /^image\//,
  /^audio\//,
  /^video\/mp4$/,
  /^text\/plain$/,
  /^application\/pdf$/,
  /^application\/zip$/,
  /^application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation)$/,
  /^application\/(msword|vnd\.ms-excel|vnd\.ms-powerpoint)$/
];

export function validateMessageText(value) {
  const text = String(value ?? "").trim();
  if (!text) return { valid: false, message: "Type a message first." };
  if ([...text].length > MAX_CHAT_TEXT_LENGTH) {
    return { valid: false, message: "Messages must be 4,000 characters or fewer." };
  }
  return { valid: true, value: text };
}

export function validateAttachmentFile(file) {
  if (!file || typeof file !== "object") return { valid: false, message: "Choose a file first." };
  const name = String(file.name ?? "").trim();
  const size = Number(file.size);
  const type = String(file.type ?? "").toLowerCase();
  if (!name) return { valid: false, message: "The file name is missing." };
  if (BLOCKED_EXTENSIONS.test(name)) return { valid: false, message: "That file type is not allowed." };
  if (!Number.isFinite(size) || size <= 0) return { valid: false, message: "This file is empty or invalid." };
  if (size > MAX_ATTACHMENT_BYTES) return { valid: false, message: "Files must be 15 MB or smaller." };
  if (!ALLOWED_MIME.some((pattern) => pattern.test(type))) {
    return { valid: false, message: "This file format is not supported." };
  }
  return { valid: true, name: sanitizeAttachmentName(name), size, type };
}

export function sanitizeAttachmentName(value) {
  const cleaned = String(value ?? "").replace(/[^\w.() -]/g, "_").slice(0, 100);
  return cleaned || "file";
}

function millis(value) {
  if (typeof value === "number") return value;
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return NaN;
}

export function canEditMessage(message, userId, now = Date.now()) {
  if (!message || message.sender_id !== userId || message.deleted_for_all === true) return false;
  if (message.attachment_url) return false;
  const sent = millis(message.sent_at);
  return Number.isFinite(sent) && now >= sent && now - sent <= MESSAGE_EDIT_WINDOW_MS;
}
