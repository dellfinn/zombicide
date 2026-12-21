import { parseRoomCodeFromSearch, validateRoomCode } from "../roomCode.ts";

export function detectInitialRoomCode(
  explicitCode?: string | null,
  searchOverride?: string,
): string | null {
  if (explicitCode !== undefined && explicitCode !== null && explicitCode !== "") {
    const validated = validateRoomCode(explicitCode);
    if (validated.valid) {
      return validated.normalized;
    }
  }
  if (searchOverride !== undefined && searchOverride !== "") {
    return parseRoomCodeFromSearch(searchOverride);
  }
  if (typeof window !== "undefined" && window.location?.search) {
    return parseRoomCodeFromSearch(window.location.search);
  }
  return null;
}

export function resolveDefaultShareBaseUrl(
  explicitBaseUrl?: string,
  hrefOverride?: string,
): string {
  if (explicitBaseUrl !== undefined && explicitBaseUrl !== "") {
    return explicitBaseUrl;
  }
  if (hrefOverride !== undefined && hrefOverride !== "") {
    return hrefOverride;
  }
  if (typeof window !== "undefined" && window.location?.href) {
    return window.location.href;
  }
  return "http://localhost:5173/";
}
