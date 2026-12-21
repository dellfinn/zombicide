import assert from "node:assert/strict";
import test from "node:test";
import { createSoloMatch } from "../../../../../../packages/engine/singleplayer/index.ts";
import {
  debugRunFullRoundEnd,
  formatZombieCardEffect,
} from "../../../../../../packages/engine/singleplayer/debugSimulation.ts";
import {
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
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

test("buildRoundPresentationQueue inclui armor_roll para defesa e zombie_attack para dano direto/ignorado", () => {
  const queue = buildRoundPresentationQueue({
    survivorNamesById: { clovis: "Clovis" },
    enemyAttacks: [
      {
        enemyId: "walker-1",
        targetSurvivorId: "clovis",
        zoneId: "T1_Z0",
        damageApplied: 0,
        remainingHealth: 3,
        armorRolls: [5],
        armorThreshold: 4,
        blockedByArmor: true,
        armorIgnored: false,
      },
      {
        enemyId: "abomination-1",
        targetSurvivorId: "clovis",
        zoneId: "T1_Z0",
        damageApplied: 1,
        remainingHealth: 2,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: true,
      },
    ],
  });

  assert.equal(queue.length, 2);
  assert.equal(queue[0].kind, "armor_roll");
  if (queue[0].kind === "armor_roll") {
    assert.equal(queue[0].survivorName, "Clovis");
    assert.equal(queue[0].armorTarget, 4);
    assert.deepEqual(queue[0].rolls, [5]);
  }
  assert.equal(queue[1].kind, "zombie_attack");
  if (queue[1].kind === "zombie_attack") {
    assert.equal(queue[1].survivorName, "Clovis");
    assert.equal(queue[1].totalDamage, 1);
    assert.equal(queue[1].remainingHealth, 2);
    assert.equal(queue[1].armorIgnored, true);
  }
});

test("buildRoundPresentationQueue e computePresentationEnemyState coreografam 3 atos (ataque -> ondas de movimento -> spawn)", () => {
  const state = makeBaseState();
  const z08 = state.zombieDeck.cardsById["Z08"];
  assert.notEqual(z08, undefined);

  const queue = buildRoundPresentationQueue({
    survivorNamesById: { clovis: "Clovis" },
    enemyAttacks: [
      {
        enemyId: "walker-atk",
        targetSurvivorId: "clovis",
        zoneId: "t0:s",
        damageApplied: 1,
        remainingHealth: 2,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: false,
      },
    ],
    enemyMoves: [
      {
        enemyId: "walker-1",
        typeId: "walker",
        fromZoneId: "t5:e",
        toZoneId: "t4:s",
        step: "first_action",
      },
      {
        enemyId: "runner-1",
        typeId: "runner",
        fromZoneId: "t5:e",
        toZoneId: "t4:s",
        step: "first_action",
      },
      {
        enemyId: "runner-1",
        typeId: "runner",
        fromZoneId: "t4:s",
        toZoneId: "t3:s",
        step: "runner_second_action",
      },
    ],
    drawnCards: [
      {
        card: z08,
        zoneId: "t5:e",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, "blue"),
        spawnedCount: 1,
        spawnedEnemyIds: ["walker-new"],
      },
    ],
  });

  assert.deepEqual(
    queue.map((i) => i.kind),
    ["zombie_attack", "zombie_movement", "zombie_movement", "spawn_card"],
  );

  const act1State = computePresentationEnemyState(queue);
  assert.equal(act1State.zoneOverrides["walker-1"], "t5:e");
  assert.equal(act1State.zoneOverrides["runner-1"], "t5:e");
  assert.deepEqual(act1State.activeMoveFromZones, {});
  assert.equal(act1State.activeWaveKey, null);

  const wave1State = computePresentationEnemyState(queue.slice(1));
  assert.equal(wave1State.zoneOverrides["walker-1"], "t4:s");
  assert.equal(wave1State.zoneOverrides["runner-1"], "t4:s");
  assert.equal(wave1State.activeMoveFromZones["walker-1"], "t5:e");
  assert.equal(wave1State.activeMoveFromZones["runner-1"], "t5:e");
  assert.ok(wave1State.activeWaveKey !== null && wave1State.activeWaveKey.length > 0);

  const wave2State = computePresentationEnemyState(queue.slice(2));
  assert.equal(wave2State.zoneOverrides["runner-1"], "t3:s");
  assert.equal(wave2State.activeMoveFromZones["runner-1"], "t4:s");
  assert.equal(wave2State.activeMoveFromZones["walker-1"], undefined);

  const act3State = computePresentationEnemyState(queue.slice(3));
  assert.deepEqual(act3State.zoneOverrides, {});
  assert.deepEqual(act3State.activeMoveFromZones, {});
  assert.equal(act3State.activeWaveKey, null);
});

test("computeHiddenSpawnEnemyIds revela zumbis progressivamente a cada ponto de spawn", () => {
  const state = makeBaseState();
  const z08 = state.zombieDeck.cardsById["Z08"];
  const z11 = state.zombieDeck.cardsById["Z11"];
  const z09 = state.zombieDeck.cardsById["Z09"];

  const queue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z08,
        zoneId: "t5:e",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, "blue"),
        spawnedCount: 1,
        spawnedEnemyIds: ["walker-1"],
      },
      {
        card: z11,
        zoneId: "t4:a",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z11, "blue"),
        spawnedCount: 1,
        spawnedEnemyIds: ["runner-1"],
      },
      {
        card: z09,
        zoneId: "t2:b",
        dangerLevel: "blue",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z09, "blue"),
        spawnedCount: 2,
        spawnedEnemyIds: ["walker-2", "walker-3"],
      },
    ],
  });

  assert.equal(queue.length, 3);
  assert.equal(queue[0].kind, "spawn_card");
  if (
    queue[0].kind === "spawn_card" &&
    queue[1].kind === "spawn_card" &&
    queue[2].kind === "spawn_card"
  ) {
    assert.equal(queue[0].zoneId, "t5:e");
    assert.equal(queue[0].spawnStepIndex, 1);
    assert.equal(queue[0].spawnStepTotal, 3);
    assert.equal(queue[1].zoneId, "t4:a");
    assert.equal(queue[1].spawnStepIndex, 2);
    assert.equal(queue[2].zoneId, "t2:b");
    assert.equal(queue[2].spawnStepIndex, 3);
  }

  const hiddenAtStep1 = computeHiddenSpawnEnemyIds(queue);
  assert.equal(hiddenAtStep1.has("walker-1"), false);
  assert.equal(hiddenAtStep1.has("runner-1"), true);
  assert.equal(hiddenAtStep1.has("walker-2"), true);
  assert.equal(hiddenAtStep1.has("walker-3"), true);

  const hiddenAtStep2 = computeHiddenSpawnEnemyIds(queue.slice(1));
  assert.equal(hiddenAtStep2.has("runner-1"), false);
  assert.equal(hiddenAtStep2.has("walker-2"), true);
  assert.equal(hiddenAtStep2.has("walker-3"), true);

  const hiddenAtStep3 = computeHiddenSpawnEnemyIds(queue.slice(2));
  assert.equal(hiddenAtStep3.size, 0);
});

test("debugRunFullRoundEnd registra drawnSpawnCards com zona exata e spawnedEnemyIds por ponto de spawn", () => {
  const base = makeBaseState();
  const activeSpawnCount = base.spawnTokens.filter((t) => t.active).length;
  assert.ok(activeSpawnCount >= 2, "Cenário 4 deve ter múltiplas zonas de spawn ativas");

  const result = debugRunFullRoundEnd(base);
  assert.equal(result.ok, true);
  assert.ok(result.drawnCards.length >= activeSpawnCount);
  assert.notEqual(result.state.lastRoundResolution?.drawnSpawnCards, undefined);

  const queue = buildRoundPresentationQueue({
    drawnCards: result.drawnCards,
    extraActivations: result.extraActivations,
  });
  assert.ok(queue.length > 0);
  for (const item of queue) {
    if (item.kind === "spawn_card" || item.kind === "necromancer") {
      assert.ok(
        item.zoneId.length > 0,
        "cada etapa de spawn deve trazer zoneId para centralizar a câmera",
      );
    }
  }
});
