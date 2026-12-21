import type { HudActionKind } from "./types";

export interface KeyboardShortcutEventLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly repeat?: boolean;
  readonly targetTagName?: string | null;
  readonly targetIsContentEditable?: boolean;
  readonly isDialogOpen?: boolean;
}

export interface ActionShortcutAvailability {
  readonly attack: boolean;
  readonly search: boolean;
  readonly open_door: boolean;
  readonly make_noise?: boolean;
  readonly interact: boolean;
  readonly equip: boolean;
  readonly trade: boolean;
  readonly move: boolean;
  readonly end_turn: boolean;
}

export const ACTION_SHORTCUT_KEYS: Readonly<Record<HudActionKind, string>> = {
  attack: "A",
  search: "B",
  open_door: "P",
  make_noise: "N",
  interact: "F",
  equip: "I",
  trade: "T",
  move: "M",
  end_turn: "Enter",
};

export const CAMERA_SHORTCUT_KEYS: readonly string[] = ["Q", "E", "R", "C", "+", "-"];

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function isTypingShortcutTarget(
  targetTagName: string | null | undefined,
  targetIsContentEditable?: boolean,
): boolean {
  if (targetIsContentEditable === true) return true;
  if (targetTagName === null || targetTagName === undefined || targetTagName === "") return false;
  return TYPING_TAGS.has(targetTagName.toUpperCase());
}

/**
 * Resolve qual ação do HUD deve ser disparada por um evento de teclado.
 * Retorna `null` se o evento estiver bloqueado (campo de texto, modificador, repetição,
 * modal aberto ou ação indisponível no turno atual).
 */
export function resolveActionShortcut(
  event: KeyboardShortcutEventLike,
  availability: ActionShortcutAvailability,
): HudActionKind | null {
  if (
    event.ctrlKey === true ||
    event.metaKey === true ||
    event.altKey === true ||
    event.repeat === true
  ) {
    return null;
  }
  if (event.isDialogOpen === true) {
    return null;
  }
  if (isTypingShortcutTarget(event.targetTagName, event.targetIsContentEditable)) {
    return null;
  }

  const normalized = event.key.toLowerCase();

  if (normalized === "a") {
    return availability.attack ? "attack" : null;
  }
  if (normalized === "b") {
    return availability.search ? "search" : null;
  }
  if (normalized === "p") {
    return availability.open_door ? "open_door" : null;
  }
  if (normalized === "n") {
    return availability.make_noise === true ? "make_noise" : null;
  }
  if (normalized === "f") {
    return availability.interact ? "interact" : null;
  }
  if (normalized === "i") {
    if (availability.equip) return "equip";
    if (availability.trade) return "trade";
    return null;
  }
  if (normalized === "t") {
    return availability.trade ? "trade" : null;
  }
  if (normalized === "m") {
    return availability.move ? "move" : null;
  }
  if (normalized === "enter") {
    return availability.end_turn ? "end_turn" : null;
  }

  return null;
}
