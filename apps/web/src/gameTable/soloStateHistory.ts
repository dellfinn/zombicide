import type { SoloMatchState } from "../../../../packages/engine/singleplayer";

export const DEFAULT_MAX_SOLO_HISTORY = 60;

export interface SoloStateHistory {
  readonly past: readonly SoloMatchState[];
  readonly present: SoloMatchState;
  readonly future: readonly SoloMatchState[];
}

export interface SoloStateHistoryTransition {
  readonly history: SoloStateHistory;
  readonly changed: boolean;
}

export type UndoRedoIntent = "undo" | "redo" | null;

export interface UndoRedoKeyEventLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

export function createSoloStateHistory(initial: SoloMatchState): SoloStateHistory {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushSoloStateHistory(
  history: SoloStateHistory,
  next: SoloMatchState,
  maxEntries = DEFAULT_MAX_SOLO_HISTORY,
): SoloStateHistory {
  if (next === history.present) {
    return history;
  }
  const limit = Math.max(1, maxEntries);
  const nextPast =
    history.past.length >= limit
      ? [...history.past.slice(history.past.length - limit + 1), history.present]
      : [...history.past, history.present];
  return {
    past: nextPast,
    present: next,
    future: [],
  };
}

export function undoSoloStateHistory(
  history: SoloStateHistory,
  maxEntries = DEFAULT_MAX_SOLO_HISTORY,
): SoloStateHistoryTransition {
  const previous = history.past.at(-1);
  if (previous === undefined) {
    return { history, changed: false };
  }
  const limit = Math.max(1, maxEntries);
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [history.present, ...history.future].slice(0, limit);
  return {
    history: {
      past: nextPast,
      present: previous,
      future: nextFuture,
    },
    changed: true,
  };
}

export function redoSoloStateHistory(
  history: SoloStateHistory,
  maxEntries = DEFAULT_MAX_SOLO_HISTORY,
): SoloStateHistoryTransition {
  if (history.future.length === 0) {
    return { history, changed: false };
  }
  const limit = Math.max(1, maxEntries);
  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  const nextPast =
    history.past.length >= limit
      ? [...history.past.slice(history.past.length - limit + 1), history.present]
      : [...history.past, history.present];
  return {
    history: {
      past: nextPast,
      present: next,
      future: nextFuture,
    },
    changed: true,
  };
}

export function classifyUndoRedoKeyEvent(event: UndoRedoKeyEventLike): UndoRedoIntent {
  if (event.altKey) return null;
  if (!event.ctrlKey && !event.metaKey) return null;
  const key = event.key.toLowerCase();
  if (key === "z") {
    return event.shiftKey ? "redo" : "undo";
  }
  if (key === "y" && !event.shiftKey) {
    return "redo";
  }
  return null;
}

export function isEditableKeyboardTarget(target: unknown): boolean {
  if (target === null || typeof target !== "object") return false;
  if ("isContentEditable" in target && target.isContentEditable === true) return true;
  if (!("tagName" in target) || typeof target.tagName !== "string") return false;
  const tag = target.tagName.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}
