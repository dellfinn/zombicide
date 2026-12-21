import type { RoomCodeValidationResult } from "./types";

export const ROOM_CODE_MIN_LENGTH = 3;
export const ROOM_CODE_MAX_LENGTH = 16;
export const ROOM_CODE_QUERY_PARAM = "sala";

const ROOM_CODE_PATTERN = /^[A-Za-z0-9]{3,16}$/;
const FRIENDLY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function validateRoomCode(raw: string): RoomCodeValidationResult {
  const normalized = normalizeRoomCode(raw);
  if (normalized.length === 0) {
    return {
      valid: false,
      normalized,
      error: "Informe o código da sala.",
    };
  }
  if (normalized.length < ROOM_CODE_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `O código deve ter pelo menos ${ROOM_CODE_MIN_LENGTH} caracteres.`,
    };
  }
  if (normalized.length > ROOM_CODE_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `O código deve ter no máximo ${ROOM_CODE_MAX_LENGTH} caracteres.`,
    };
  }
  if (!ROOM_CODE_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Use apenas letras e números (sem espaços ou símbolos).",
    };
  }
  return {
    valid: true,
    normalized,
  };
}

export function generateRoomCode(length = 6, random: () => number = Math.random): string {
  const safeLength = Math.max(
    ROOM_CODE_MIN_LENGTH,
    Math.min(ROOM_CODE_MAX_LENGTH, Math.floor(length)),
  );
  let code = "";
  for (let i = 0; i < safeLength; i += 1) {
    const rawIndex = Math.floor(random() * FRIENDLY_ALPHABET.length);
    const index = Math.max(0, Math.min(FRIENDLY_ALPHABET.length - 1, rawIndex));
    code += FRIENDLY_ALPHABET[index];
  }
  return code;
}

export function parseRoomCodeFromSearch(search: string): string | null {
  const trimmed = search.trim();
  if (!trimmed) {
    return null;
  }

  let queryString = trimmed;
  if (trimmed.includes("://")) {
    try {
      queryString = new URL(trimmed).search;
    } catch {
      return null;
    }
  } else {
    const queryIndex = trimmed.indexOf("?");
    if (queryIndex >= 0) {
      queryString = trimmed.slice(queryIndex);
    }
  }

  const params = new URLSearchParams(queryString);
  const candidate = params.get(ROOM_CODE_QUERY_PARAM);
  if (candidate === null || candidate === "") {
    return null;
  }

  const validation = validateRoomCode(candidate);
  return validation.valid ? validation.normalized : null;
}

export function buildShareableRoomUrl(baseUrl: string, roomCode: string): string {
  const validation = validateRoomCode(roomCode);
  if (!validation.valid) {
    throw new Error(validation.error ?? "Código de sala inválido.");
  }

  const url = new URL(baseUrl);
  url.searchParams.set(ROOM_CODE_QUERY_PARAM, validation.normalized);
  return url.toString();
}
