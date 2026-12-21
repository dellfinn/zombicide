import { useEffect } from "react";
import { resolveActionShortcut } from "../actionShortcuts";
import { createHudActionIntent } from "../formatters";
import type {
  ActivatableSkillView,
  CharacterSheetViewModel,
  HudActionButtonView,
  HudActionIntent,
  HudActionKind,
} from "../types";

export interface UseActionBarShortcutsParams {
  readonly sheet: CharacterSheetViewModel | null;
  readonly pendingAction: HudActionKind | null;
  readonly hasInspectedEntry: boolean;
  readonly isBackpackOpen: boolean;
  readonly activatableSkills: readonly ActivatableSkillView[];
  readonly onActivateSkill?: (skillId: string) => void;
  readonly onCloseInspector: () => void;
  readonly onCloseBackpack: () => void;
  readonly onIntent: (intent: HudActionIntent) => void;
  readonly byKind: ReadonlyMap<HudActionKind, HudActionButtonView>;
}

export function useActionBarShortcuts({
  sheet,
  pendingAction,
  hasInspectedEntry,
  isBackpackOpen,
  activatableSkills,
  onActivateSkill,
  onCloseInspector,
  onCloseBackpack,
  onIntent,
  byKind,
}: UseActionBarShortcutsParams): void {
  const attackEnabled = Boolean(byKind.get("attack")?.enabled);
  const searchEnabled = Boolean(byKind.get("search")?.enabled);
  const doorEnabled = Boolean(byKind.get("open_door")?.enabled);
  const makeNoiseEnabled = Boolean(byKind.get("make_noise")?.enabled);
  const interactEnabled = Boolean(byKind.get("interact")?.enabled);
  const equipEnabled = Boolean(byKind.get("equip")?.enabled);
  const tradeEnabled = Boolean(byKind.get("trade")?.enabled);
  const moveEnabled = Boolean(byKind.get("move")?.enabled);
  const endTurnEnabled = Boolean(byKind.get("end_turn")?.enabled);

  // Atalhos de teclado preservados: A, B, P, F, I, T, M, Enter, Escape, H
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sheet || pendingAction !== null) return;

      const target = e.target instanceof HTMLElement ? e.target : null;
      const isDialogOpen =
        typeof document !== "undefined" &&
        document.querySelector(
          '[role="dialog"][aria-modal="true"], dialog[open][aria-modal="true"]',
        ) !== null;

      if (
        e.key === "Enter" &&
        target instanceof HTMLElement &&
        (target.tagName === "BUTTON" || target.tagName === "A")
      ) {
        return;
      }

      if (e.key === "Escape" && hasInspectedEntry) {
        onCloseInspector();
        return;
      }

      if (e.key === "Escape" && isBackpackOpen) {
        onCloseBackpack();
        return;
      }

      const primarySkill = activatableSkills[0];
      if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.repeat &&
        !isDialogOpen &&
        target?.isContentEditable !== true &&
        target?.tagName !== "INPUT" &&
        target?.tagName !== "TEXTAREA" &&
        target?.tagName !== "SELECT" &&
        (e.key === "h" || e.key === "H") &&
        primarySkill !== undefined &&
        primarySkill.enabled &&
        onActivateSkill !== undefined
      ) {
        e.preventDefault();
        onActivateSkill(primarySkill.skillId);
        return;
      }

      const resolved = resolveActionShortcut(
        {
          key: e.key,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          repeat: e.repeat,
          targetTagName: target?.tagName ?? null,
          targetIsContentEditable: target?.isContentEditable ?? false,
          isDialogOpen,
        },
        {
          attack: attackEnabled,
          search: searchEnabled,
          open_door: doorEnabled,
          make_noise: makeNoiseEnabled,
          interact: interactEnabled,
          equip: equipEnabled,
          trade: tradeEnabled,
          move: moveEnabled,
          end_turn: endTurnEnabled,
        },
      );

      if (resolved) {
        e.preventDefault();
        onIntent(createHudActionIntent(resolved, sheet.characterId));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    sheet,
    pendingAction,
    hasInspectedEntry,
    isBackpackOpen,
    activatableSkills,
    onActivateSkill,
    onCloseInspector,
    onCloseBackpack,
    attackEnabled,
    searchEnabled,
    doorEnabled,
    makeNoiseEnabled,
    interactEnabled,
    equipEnabled,
    tradeEnabled,
    moveEnabled,
    endTurnEnabled,
    onIntent,
  ]);
}
