import { LOOPING_CLIP_NAMES, LOOPING_CLIP_PREFIXES, type VisualAnimationState } from "./types.ts";

export function isLoopingClipName(clipKey: string): boolean {
  return (
    LOOPING_CLIP_NAMES.has(clipKey) ||
    LOOPING_CLIP_PREFIXES.some((prefix) => clipKey.startsWith(`${prefix}_`))
  );
}

export function normalizeItemList(items?: readonly string[] | null): readonly string[] {
  if (!items || items.length === 0) return [];
  return items
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim().toLowerCase());
}

export function areItemListsEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function isLoopingVisualState(state: VisualAnimationState): boolean {
  return state === "IDLE" || state === "WALKING" || state === "RUNNING";
}
