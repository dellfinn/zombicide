import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeHiddenSpawnEnemyIds,
  type RoundPresentationItem,
} from "../../visual/studio/roundPresentationQueue.ts";
import type { ActiveDiceRoll } from "../helpers.ts";
import { resolvePresentationGate } from "../presentationGate.ts";

const SAMPLE_DOOR_DICE_ROLL: ActiveDiceRoll = {
  id: "door-attempt-1",
  title: "Abrir porta",
  rolls: [5],
  threshold: 4,
  hits: 1,
  subtitle: "Samson (Martelo) — Porta aberta • +1 barulho",
};

const SAMPLE_SPAWN_QUEUE: readonly RoundPresentationItem[] = [
  {
    id: "spawn-card-1",
    kind: "spawn_card",
    zoneId: "t0:ne",
    activeLevel: "blue",
    zoneLabel: "Sala t0:ne",
    cards: [
      {
        cardCode: "bp-01",
        title: "INVASÃO DE ZUMBIS",
        rows: {
          blue: "2 Lerdos",
          yellow: "3 Lerdos",
          orange: "1 Balofo",
          red: "2 Balofos",
        },
        rowEnemies: {
          blue: "walker",
          yellow: "walker",
          orange: "fatty",
          red: "fatty",
        },
      },
    ],
    multiplier: 1,
    revealedEnemyIds: ["walker#10", "walker#11", "fatty#4"],
  },
];

describe("gameTable/presentationGate — adiar spawns enquanto dialog de dados está aberto", () => {
  it("bloqueia início de apresentação, reveal de miniaturas e foco de câmera enquanto diceRoll != null", () => {
    const gate = resolvePresentationGate({
      diceRoll: SAMPLE_DOOR_DICE_ROLL,
      presentationQueue: SAMPLE_SPAWN_QUEUE,
      revealedPresentationItemId: "spawn-card-1",
    });

    assert.equal(gate.isDeferredByDiceDialog, true);
    assert.equal(gate.shouldRenderPresentation, false);
    assert.equal(gate.activePresentationItem, null);
    assert.equal(gate.activeSpawnRevealId, null);
    assert.equal(gate.isHeadSpawnRevealed, false);

    // Todos os zumbis gerados pelo spawn devem permanecer ocultos no tabuleiro 3D
    const hidden = computeHiddenSpawnEnemyIds(SAMPLE_SPAWN_QUEUE, {
      revealHead: gate.isHeadSpawnRevealed,
    });
    assert.equal(hidden.has("walker#10"), true);
    assert.equal(hidden.has("walker#11"), true);
    assert.equal(hidden.has("fatty#4"), true);
  });

  it("inicia apresentação e agenda reveal assim que o dialog de dados é fechado (diceRoll === null)", () => {
    const beforeReveal = resolvePresentationGate({
      diceRoll: null,
      presentationQueue: SAMPLE_SPAWN_QUEUE,
      revealedPresentationItemId: null,
    });

    assert.equal(beforeReveal.isDeferredByDiceDialog, false);
    assert.equal(beforeReveal.shouldRenderPresentation, true);
    assert.equal(beforeReveal.activePresentationItem?.id, "spawn-card-1");
    assert.equal(beforeReveal.activeSpawnRevealId, "spawn-card-1");
    assert.equal(beforeReveal.isHeadSpawnRevealed, false);

    const afterReveal = resolvePresentationGate({
      diceRoll: null,
      presentationQueue: SAMPLE_SPAWN_QUEUE,
      revealedPresentationItemId: "spawn-card-1",
    });

    assert.equal(afterReveal.isHeadSpawnRevealed, true);
    const hiddenAfter = computeHiddenSpawnEnemyIds(SAMPLE_SPAWN_QUEUE, {
      revealHead: afterReveal.isHeadSpawnRevealed,
    });
    assert.equal(hiddenAfter.size, 0);
  });

  it("mantém tudo inativo quando a fila de apresentação está vazia", () => {
    const gate = resolvePresentationGate({
      diceRoll: null,
      presentationQueue: [],
      revealedPresentationItemId: null,
    });

    assert.equal(gate.isDeferredByDiceDialog, false);
    assert.equal(gate.shouldRenderPresentation, false);
    assert.equal(gate.activePresentationItem, null);
    assert.equal(gate.activeSpawnRevealId, null);
    assert.equal(gate.isHeadSpawnRevealed, false);
  });
});
