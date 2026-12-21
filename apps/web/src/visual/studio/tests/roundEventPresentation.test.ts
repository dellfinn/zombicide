import assert from "node:assert/strict";
import test from "node:test";
import { createSoloMatch } from "../../../../../../packages/engine/singleplayer/index.ts";
import { formatZombieCardEffect } from "../../../../../../packages/engine/singleplayer/debugSimulation.ts";
import {
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
} from "../roundPresentationQueue.ts";

function makeBaseState() {
  return createSoloMatch({
    scenarioId: 4,
    characterIds: ["clovis", "nelly"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });
}

test("buildRoundPresentationQueue monta overlay de carta normal de spawn", () => {
  const state = makeBaseState();
  const card = state.zombieDeck.cardsById["Z08"];
  assert.notEqual(card, undefined, "Z08 deve existir no baralho");

  const queue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card,
        zoneId: "T1_Z0",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(card, "blue"),
        spawnedCount: 1,
      },
    ],
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].kind, "spawn_card");
  if (queue[0].kind === "spawn_card") {
    assert.equal(queue[0].multiplier, 1);
    assert.equal(queue[0].cards.length, 1);
    assert.equal(queue[0].cards[0].cardCode, "Z08");
    assert.equal(queue[0].cards[0].title, "INVASÃO DE ZUMBIS");
    assert.notEqual(
      queue[0].cards[0].rowEnemies,
      undefined,
      "rowEnemies deve ser preenchido para silhuetas",
    );
    assert.equal(queue[0].cards[0].rowEnemies?.blue, "walker");
    assert.equal(queue[0].zoneLabel, "Zona T1_Z0");
  }
});

test("buildRoundPresentationQueue separa Double Spawn (origin) e zona alvo (target x2/x4) por ponto de spawn", () => {
  const state = makeBaseState();
  const z47 = state.zombieDeck.cardsById["Z47"];
  const z48 = state.zombieDeck.cardsById["Z48"];
  const z08 = state.zombieDeck.cardsById["Z08"];
  const z11 = state.zombieDeck.cardsById["Z11"];
  const z09 = state.zombieDeck.cardsById["Z09"];
  const z07 = state.zombieDeck.cardsById["Z07"];

  const chainedQueue = buildRoundPresentationQueue({
    drawnCards: [z47, z48, z08, z11, z09, z07].map((card, idx) => ({
      card,
      zoneId: idx === 0 ? "T1_Z0" : idx === 1 ? "T2_Z0" : "T3_Z0",
      dangerLevel: "blue" as const,
      wrapAroundPass: false,
      reshuffledBeforeDraw: false,
      effectSummary: formatZombieCardEffect(card, "blue"),
      spawnedCount: idx < 2 ? 0 : 1,
      spawnedEnemyIds: idx < 2 ? [] : [`walker-${idx}`],
    })),
  });

  assert.equal(chainedQueue.length, 3);
  assert.equal(chainedQueue[0].kind, "spawn_card");
  assert.equal(chainedQueue[1].kind, "spawn_card");
  assert.equal(chainedQueue[2].kind, "spawn_card");
  if (
    chainedQueue[0].kind === "spawn_card" &&
    chainedQueue[1].kind === "spawn_card" &&
    chainedQueue[2].kind === "spawn_card"
  ) {
    assert.equal(chainedQueue[0].zoneId, "T1_Z0");
    assert.equal(chainedQueue[0].doubleSpawnStage, "origin");
    assert.equal(chainedQueue[0].multiplier, 2);
    assert.equal(chainedQueue[0].revealedEnemyIds.length, 0);

    assert.equal(chainedQueue[1].zoneId, "T2_Z0");
    assert.equal(chainedQueue[1].doubleSpawnStage, "origin");
    assert.equal(chainedQueue[1].multiplier, 4);

    assert.equal(chainedQueue[2].zoneId, "T3_Z0");
    assert.equal(chainedQueue[2].doubleSpawnStage, "target");
    assert.equal(chainedQueue[2].multiplier, 4);
    assert.equal(chainedQueue[2].cards.length, 4);
    assert.deepEqual(
      chainedQueue[2].cards.map((c) => c.cardCode),
      ["Z08", "Z11", "Z09", "Z07"],
    );
  }

  const singleDoubleQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z47,
        zoneId: "T1_Z0",
        dangerLevel: "yellow" as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z47, "yellow"),
        spawnedCount: 0,
        spawnedEnemyIds: [],
      },
      {
        card: z08,
        zoneId: "T2_Z0",
        dangerLevel: "yellow" as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, "yellow"),
        spawnedCount: 1,
        spawnedEnemyIds: ["walker-1"],
      },
      {
        card: z11,
        zoneId: "T2_Z0",
        dangerLevel: "yellow" as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z11, "yellow"),
        spawnedCount: 1,
        spawnedEnemyIds: ["fatty-1"],
      },
    ],
  });

  assert.equal(singleDoubleQueue.length, 2);
  if (singleDoubleQueue[0].kind === "spawn_card" && singleDoubleQueue[1].kind === "spawn_card") {
    assert.equal(singleDoubleQueue[0].zoneId, "T1_Z0");
    assert.equal(singleDoubleQueue[0].doubleSpawnStage, "origin");
    assert.equal(singleDoubleQueue[0].multiplier, 2);
    assert.equal(singleDoubleQueue[1].zoneId, "T2_Z0");
    assert.equal(singleDoubleQueue[1].doubleSpawnStage, "target");
    assert.equal(singleDoubleQueue[1].multiplier, 2);
    assert.equal(singleDoubleQueue[1].cards.length, 2);
    const hiddenAtOrigin = computeHiddenSpawnEnemyIds(singleDoubleQueue);
    assert.equal(hiddenAtOrigin.has("walker-1"), true);
    assert.equal(hiddenAtOrigin.has("fatty-1"), true);
  }
});

test("buildRoundPresentationQueue gera overlay de Necromante com carta de escolta", () => {
  const state = makeBaseState();
  const z41 = state.zombieDeck.cardsById["Z41"];
  const z08 = state.zombieDeck.cardsById["Z08"];

  const queue = buildRoundPresentationQueue({
    activeNecromancersCount: 2,
    drawnCards: [
      {
        card: z41,
        zoneId: "T1_Z0",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z41, "blue"),
        spawnedCount: 1,
      },
      {
        card: z08,
        zoneId: "T1_Z0",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, "blue"),
        spawnedCount: 1,
      },
    ],
  });

  assert.equal(queue.length, 1);
  assert.equal(queue[0].kind, "necromancer");
  if (queue[0].kind === "necromancer") {
    assert.equal(queue[0].activeNecromancersCount, 2);
    assert.match(queue[0].bonusEscortText, /Z08/);
  }
});

test("buildRoundPresentationQueue diferencia Extra Activation no Amarelo (banner) vs Azul (card)", () => {
  const state = makeBaseState();
  const z37 = state.zombieDeck.cardsById["Z37"];

  const yellowQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z37,
        zoneId: "T1_Z0",
        dangerLevel: "yellow",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z37, "yellow"),
        spawnedCount: 0,
      },
    ],
  });

  assert.equal(yellowQueue.length, 1);
  assert.equal(yellowQueue[0].kind, "extra_activation");

  const blueQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z37,
        zoneId: "T1_Z0",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z37, "blue"),
        spawnedCount: 0,
      },
    ],
  });

  assert.equal(blueQueue.length, 1);
  assert.equal(blueQueue[0].kind, "spawn_card");
  if (blueQueue[0].kind === "spawn_card") {
    assert.equal(blueQueue[0].cards[0].title, "QUANDO PARECIA QUE NÃO PODIA PIORAR!");
    assert.equal(blueQueue[0].cards[0].rowEnemies?.blue, null);
    assert.equal(blueQueue[0].cards[0].rowEnemies?.yellow, "walker");
    assert.equal(blueQueue[0].cards[0].rowEnemies?.orange, "walker");
    assert.equal(blueQueue[0].cards[0].rowEnemies?.red, "walker");
  }
});
