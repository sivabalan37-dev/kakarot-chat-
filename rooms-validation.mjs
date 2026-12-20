export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeRoomCode(value) {
  return String(value ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

export function validateRoomName(value) {
  const name = String(value ?? "").trim();
  if (!name) return { valid: false, message: "Enter a room name." };
  if ([...name].length > 40) return { valid: false, message: "Room names must be 40 characters or fewer." };
  return { valid: true, value: name };
}

export function validateMemberLimit(value) {
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 2 || limit > 50) {
    return { valid: false, message: "Choose a member limit from 2 to 50." };
  }
  return { valid: true, value: limit };
}

export function generateRoomCode(randomFill = (bytes) => globalThis.crypto.getRandomValues(bytes)) {
  const bytes = randomFill(new Uint8Array(6));
  if (!bytes || bytes.length !== 6) throw new Error("Room code generator requires six random bytes.");
  return Array.from(bytes, (byte) => ROOM_CODE_ALPHABET[byte & 31]).join("");
}
