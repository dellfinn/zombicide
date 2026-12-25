import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createDebugScenarioPreset } from "../../../../../packages/engine/singleplayer/debugSimulation.ts";
import {
  classifyUndoRedoKeyEvent,
  createSoloStateHistory,
  isEditableKeyboardTarget,
  pushSoloStateHistory,
  redoSoloStateHistory,
  undoSoloStateHistory,
} from "../soloStateHistory.ts";

function makeState(seed: number) {
  return createDebugScenarioPreset("standard", { scenarioId: 4, seed }).state;
}

describe("soloStateHistory (Ctrl+Z / Ctrl+Y)", () => {
  it("empilha estados, desfaz e refaz mantendo a ordem exata", () => {
    const s0 = makeState(1);
    const s1 = makeState(2);
    const s2 = makeState(3);

    let h = createSoloStateHistory(s0);
    assert.equal(h.present, s0);
    assert.equal(h.past.length, 0);
    assert.equal(h.future.length, 0);

    // Push do mesmo estado não duplica entrada
    assert.equal(pushSoloStateHistory(h, s0), h);

    h = pushSoloStateHistory(h, s1);
    h = pushSoloStateHistory(h, s2);
    assert.equal(h.present, s2);
    assert.equal(h.past.length, 2);
    assert.equal(h.future.length, 0);

    const u1 = undoSoloStateHistory(h);
    assert.equal(u1.changed, true);
    assert.equal(u1.history.present, s1);
    assert.equal(u1.history.past.length, 1);
    assert.equal(u1.history.future.length, 1);

    const u2 = undoSoloStateHistory(u1.history);
    assert.equal(u2.changed, true);
    assert.equal(u2.history.present, s0);
    assert.equal(u2.history.past.length, 0);
    assert.equal(u2.history.future.length, 2);

    // Undo sem histórico é no-op
    const u3 = undoSoloStateHistory(u2.history);
    assert.equal(u3.changed, false);
    assert.equal(u3.history.present, s0);

    // Redo restaura s1 e depois s2
    const r1 = redoSoloStateHistory(u2.history);
    assert.equal(r1.changed, true);
    assert.equal(r1.history.present, s1);

    const r2 = redoSoloStateHistory(r1.history);
    assert.equal(r2.changed, true);
    assert.equal(r2.history.present, s2);

    // Redo sem futuro é no-op
    const r3 = redoSoloStateHistory(r2.history);
    assert.equal(r3.changed, false);
    assert.equal(r3.history.present, s2);
  });

  it("limpa pilha de redo ao registrar nova ação após undo e respeita limite máximo", () => {
    const s0 = makeState(10);
    const s1 = makeState(11);
    const s2 = makeState(12);
    const s3 = makeState(13);

    let h = createSoloStateHistory(s0);
    h = pushSoloStateHistory(h, s1, 2);
    h = pushSoloStateHistory(h, s2, 2);
    h = pushSoloStateHistory(h, s3, 2);

    // Com limite 2, past guarda apenas [s1, s2]
    assert.equal(h.past.length, 2);
    assert.equal(h.past[0], s1);
    assert.equal(h.past[1], s2);

    const undone = undoSoloStateHistory(h, 2);
    assert.equal(undone.history.present, s2);
    assert.equal(undone.history.future.length, 1);

    // Novo push após undo descarta redo anterior
    const branched = pushSoloStateHistory(undone.history, s0, 2);
    assert.equal(branched.present, s0);
    assert.equal(branched.future.length, 0);
  });

  it("classifica atalhos Ctrl+Z, Ctrl+Y, Cmd+Z, Cmd+Shift+Z e ignora campos editáveis", () => {
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
      }),
      "undo",
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "Z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: false,
        altKey: false,
      }),
      "undo",
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "y",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: false,
      }),
      "redo",
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: true,
        altKey: false,
      }),
      "redo",
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "z",
        ctrlKey: false,
        metaKey: true,
        shiftKey: true,
        altKey: false,
      }),
      "redo",
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "z",
        ctrlKey: true,
        metaKey: false,
        shiftKey: false,
        altKey: true,
      }),
      null,
    );
    assert.equal(
      classifyUndoRedoKeyEvent({
        key: "z",
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
      }),
      null,
    );

    assert.equal(isEditableKeyboardTarget({ tagName: "INPUT" }), true);
    assert.equal(isEditableKeyboardTarget({ tagName: "TEXTAREA" }), true);
    assert.equal(isEditableKeyboardTarget({ tagName: "SELECT" }), true);
    assert.equal(
      isEditableKeyboardTarget({
        tagName: "DIV",
        isContentEditable: true,
      }),
      true,
    );
    assert.equal(isEditableKeyboardTarget({ tagName: "BODY" }), false);
    assert.equal(isEditableKeyboardTarget(null), false);
  });
});
