import { parseRoomCodeFromSearch } from "../visual/lobby/roomCode.ts";
import { buildStudioUrl, isDebugStudioPath } from "../visual/studio/studioCatalog.ts";

export type ViewMode =
  | "home"
  | "solo_setup"
  | "table3d"
  | "lobby"
  | "grimoire"
  | "legacy2d"
  | "debug_studio";

export type NonStudioViewMode = Exclude<ViewMode, "debug_studio">;

export interface LocationLike {
  readonly pathname: string;
  readonly search: string;
}

export interface HistoryLike {
  pushState(data: unknown, unused: string, url?: string | URL | null): void;
}

function getBrowserLocation(): LocationLike | null {
  if (typeof window === "undefined") return null;
  return window.location;
}

export function detectInitialMode(location: LocationLike | null = getBrowserLocation()): ViewMode {
  if (!location) return "home";

  if (isDebugStudioPath(location.pathname, location.search)) {
    return "debug_studio";
  }

  if (location.search.length > 0) {
    const code = parseRoomCodeFromSearch(location.search);
    if (code !== null && code.length > 0) {
      return "lobby";
    }
  }

  return "home";
}

export function resolvePopStateMode(
  currentMode: ViewMode,
  studioReturnMode: NonStudioViewMode,
  location: LocationLike | null = getBrowserLocation(),
): ViewMode | null {
  if (!location) return null;

  if (isDebugStudioPath(location.pathname, location.search)) {
    return "debug_studio";
  }

  if (currentMode === "debug_studio") {
    return studioReturnMode;
  }

  return null;
}

export function pushDebugStudioUrl(
  location: LocationLike | null = getBrowserLocation(),
  history: HistoryLike | null = typeof window !== "undefined" ? window.history : null,
): boolean {
  if (!location || !history) return false;
  if (isDebugStudioPath(location.pathname, location.search)) return false;
  history.pushState({ studio: true }, "", buildStudioUrl());
  return true;
}

export function restoreRootUrlFromDebugStudio(
  location: LocationLike | null = getBrowserLocation(),
  history: HistoryLike | null = typeof window !== "undefined" ? window.history : null,
  doc: { title: string } | null = typeof document !== "undefined" ? document : null,
): boolean {
  if (!location || !history) return false;
  if (!isDebugStudioPath(location.pathname, location.search)) return false;
  history.pushState({}, "", "/");
  if (doc) {
    doc.title = "Vigília de Cinzas";
  }
  return true;
}
