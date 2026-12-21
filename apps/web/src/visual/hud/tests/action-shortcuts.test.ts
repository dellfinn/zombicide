import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ACTION_SHORTCUT_KEYS,
  CAMERA_SHORTCUT_KEYS,
  isTypingShortcutTarget,
  resolveActionShortcut,
  type ActionShortcutAvailability,
} from "../actionShortcuts.ts";

const ALL_ENABLED: ActionShortcutAvailability = {
  attack: true,
  search: true,
  open_door: true,
  interact: true,
  equip: true,
  trade: true,
  move: true,
  end_turn: true,
};

const ALL_DISABLED: ActionShortcutAvailability = {
  attack: false,
  search: false,
  open_door: false,
  interact: false,
  equip: false,
  trade: false,
  move: false,
  end_turn: false,
};

describe("HUD action keyboard shortcuts", () => {
  it("mapeia todas as ações do turno (adaga/ataque, buscar, porta, farol, inventário, trocar, mover e encerrar)", () => {
    assert.equal(resolveActionShortcut({ key: "a" }, ALL_ENABLED), "attack");
    assert.equal(resolveActionShortcut({ key: "A" }, ALL_ENABLED), "attack");
    assert.equal(resolveActionShortcut({ key: "b" }, ALL_ENABLED), "search");
    assert.equal(resolveActionShortcut({ key: "B" }, ALL_ENABLED), "search");
    assert.equal(resolveActionShortcut({ key: "p" }, ALL_ENABLED), "open_door");
    assert.equal(resolveActionShortcut({ key: "P" }, ALL_ENABLED), "open_door");
    assert.equal(resolveActionShortcut({ key: "f" }, ALL_ENABLED), "interact");
    assert.equal(resolveActionShortcut({ key: "F" }, ALL_ENABLED), "interact");
    assert.equal(resolveActionShortcut({ key: "i" }, ALL_ENABLED), "equip");
    assert.equal(resolveActionShortcut({ key: "I" }, ALL_ENABLED), "equip");
    assert.equal(resolveActionShortcut({ key: "t" }, ALL_ENABLED), "trade");
    assert.equal(resolveActionShortcut({ key: "m" }, ALL_ENABLED), "move");
    assert.equal(resolveActionShortcut({ key: "Enter" }, ALL_ENABLED), "end_turn");
  });

  it("usa fallback para trocar quando tecla I é pressionada e equip está desabilitado mas trade está habilitado", () => {
    const availability: ActionShortcutAvailability = {
      ...ALL_DISABLED,
      trade: true,
    };
    assert.equal(resolveActionShortcut({ key: "i" }, availability), "trade");
  });

  it("retorna null quando a ação correspondente está indisponível", () => {
    assert.equal(resolveActionShortcut({ key: "a" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "b" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "p" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "f" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "i" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "t" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "m" }, ALL_DISABLED), null);
    assert.equal(resolveActionShortcut({ key: "Enter" }, ALL_DISABLED), null);
  });

  it("ignora modificadores (Ctrl/Meta/Alt), repetição de tecla e diálogos abertos", () => {
    assert.equal(resolveActionShortcut({ key: "a", ctrlKey: true }, ALL_ENABLED), null);
    assert.equal(resolveActionShortcut({ key: "b", metaKey: true }, ALL_ENABLED), null);
    assert.equal(resolveActionShortcut({ key: "p", altKey: true }, ALL_ENABLED), null);
    assert.equal(resolveActionShortcut({ key: "f", repeat: true }, ALL_ENABLED), null);
    assert.equal(resolveActionShortcut({ key: "i", isDialogOpen: true }, ALL_ENABLED), null);
    assert.equal(resolveActionShortcut({ key: "Enter", isDialogOpen: true }, ALL_ENABLED), null);
  });

  it("ignora eventos disparados em campos de entrada de texto ou contentEditable", () => {
    assert.equal(isTypingShortcutTarget("INPUT", false), true);
    assert.equal(isTypingShortcutTarget("textarea", false), true);
    assert.equal(isTypingShortcutTarget("SELECT", false), true);
    assert.equal(isTypingShortcutTarget("DIV", true), true);
    assert.equal(isTypingShortcutTarget("BUTTON", false), false);
    assert.equal(isTypingShortcutTarget(null, false), false);

    assert.equal(resolveActionShortcut({ key: "b", targetTagName: "INPUT" }, ALL_ENABLED), null);
    assert.equal(
      resolveActionShortcut({ key: "Enter", targetTagName: "TEXTAREA" }, ALL_ENABLED),
      null,
    );
    assert.equal(
      resolveActionShortcut(
        { key: "a", targetTagName: "DIV", targetIsContentEditable: true },
        ALL_ENABLED,
      ),
      null,
    );
  });

  it("não possui colisão entre teclas de ação do HUD e teclas de câmera", () => {
    const actionKeys = new Set(Object.values(ACTION_SHORTCUT_KEYS).map((key) => key.toLowerCase()));
    const cameraKeys = new Set(CAMERA_SHORTCUT_KEYS.map((key) => key.toLowerCase()));

    for (const cameraKey of cameraKeys) {
      assert.equal(
        actionKeys.has(cameraKey),
        false,
        `Tecla de câmera "${cameraKey}" colide com atalho de ação do HUD`,
      );
    }
  });
});
