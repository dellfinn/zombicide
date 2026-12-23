import assert from "node:assert/strict";
import test from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
  getAdjacentClosedDoors,
} from "../../../../../../packages/engine/singleplayer/index.ts";
import {
  debugMoveSurvivor,
  debugRunFullRoundEnd,
  formatZombieCardEffect,
  stackZombieDeckTop,
} from "../../../../../../packages/engine/singleplayer/debugSimulation.ts";
import { audioForSoloResult } from "../../../audio/soloEvents.ts";
import { buildRoundDrawnCardsView } from "../../../gameTable/actionHelpers.ts";
import {
  AUTO_ADVANCE_MS,
  SPAWN_REVEAL_DELAY_MS,
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
  resolveAutoDelayMs,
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

test("computeHiddenSpawnEnemyIds com revealHead:false retém zumbis do spawn atual até a carta virar (inclusive no último passo)", () => {
  assert.ok(SPAWN_REVEAL_DELAY_MS >= 360, "delay de revelação deve acompanhar o flip da carta");
  const state = makeBaseState();
  const z08 = state.zombieDeck.cardsById["Z08"];
  const z11 = state.zombieDeck.cardsById["Z11"];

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
    ],
  });

  const hiddenBeforeFlipStep1 = computeHiddenSpawnEnemyIds(queue, { revealHead: false });
  assert.equal(hiddenBeforeFlipStep1.has("walker-1"), true);
  assert.equal(hiddenBeforeFlipStep1.has("runner-1"), true);

  const hiddenAfterFlipStep1 = computeHiddenSpawnEnemyIds(queue, { revealHead: true });
  assert.equal(hiddenAfterFlipStep1.has("walker-1"), false);
  assert.equal(hiddenAfterFlipStep1.has("runner-1"), true);

  const lastStepQueue = queue.slice(1);
  assert.equal(lastStepQueue.length, 1);
  const hiddenBeforeFlipLast = computeHiddenSpawnEnemyIds(lastStepQueue, { revealHead: false });
  assert.equal(hiddenBeforeFlipLast.has("runner-1"), true);

  const hiddenAfterFlipLast = computeHiddenSpawnEnemyIds(lastStepQueue, { revealHead: true });
  assert.equal(hiddenAfterFlipLast.size, 0);
});

test("open_door expõe drawnSpawnCards com spawnedEnemyIds para coreografia de cartas e adia áudio de horda quando deferSpawnHorde=true", () => {
  const base = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });
  const closedDoor = Object.values(base.match.navigation.graph.doors).find(
    (d) => d.state === "closed" && d.metadata?.isVaultDoor !== true,
  );
  assert.notEqual(closedDoor, undefined);
  if (!closedDoor) return;
  const moved = debugMoveSurvivor(base, "clovis", closedDoor.zones[0]);
  assert.equal(moved.ok, true);
  const stacked = stackZombieDeckTop(moved.state, ["Z08", "Z09", "Z11", "Z08"]);
  assert.equal(stacked.ok, true);
  const adjacentDoors = getAdjacentClosedDoors(stacked.state, "clovis");
  assert.ok(adjacentDoors.includes(closedDoor.id));

  let currentState = stacked.state;
  let openRes = dispatchSoloCommand(currentState, { type: "open_door", doorId: closedDoor.id });
  while (
    openRes.ok &&
    openRes.doorAttempt?.opened === false &&
    currentState.match.characters.clovis.actionsRemaining > 1
  ) {
    currentState = openRes.state;
    openRes = dispatchSoloCommand(currentState, { type: "open_door", doorId: closedDoor.id });
  }
  assert.equal(openRes.ok, true);
  assert.equal(openRes.doorAttempt?.opened, true);
  assert.ok((openRes.doorAttempt?.drawnSpawnCards?.length ?? 0) > 0);
  if (openRes.doorAttempt === undefined) return;

  const drawnView = buildRoundDrawnCardsView(openRes.doorAttempt, openRes.state);
  const doorQueue = buildRoundPresentationQueue({ drawnCards: drawnView });
  assert.ok(doorQueue.length > 0);

  const allSpawnedIds = openRes.doorAttempt.spawnedEnemies.map((e) => e.id);
  assert.ok(
    allSpawnedIds.length > 0,
    "abertura da porta com Z08/Z09/Z11 empilhadas deve gerar zumbis",
  );
  const hiddenAtOpen = computeHiddenSpawnEnemyIds(doorQueue, { revealHead: false });
  for (const enemyId of allSpawnedIds) {
    assert.equal(
      hiddenAtOpen.has(enemyId),
      true,
      "zumbis revelados ao abrir porta devem ficar ocultos até a carta de spawn virar",
    );
  }
  const immediateAudio = audioForSoloResult(
    currentState.match,
    { type: "open_door", doorId: closedDoor.id },
    openRes,
    { deferSpawnHorde: false },
  );
  assert.ok(immediateAudio.some((ev) => ev.type === "horde"));
  const deferredAudio = audioForSoloResult(
    currentState.match,
    { type: "open_door", doorId: closedDoor.id },
    openRes,
    { deferSpawnHorde: true },
  );
  assert.ok(deferredAudio.some((ev) => ev.type === "door"));
  assert.equal(
    deferredAudio.some((ev) => ev.type === "horde"),
    false,
  );
});

test("resolveAutoDelayMs avança automaticamente todas as cartas de spawn, necromante e ativação extra sem clique obrigatório", () => {
  const baseCard = {
    cardCode: "Z08",
    rows: { blue: "1 Lerdo", yellow: "2 Lerdos", orange: "3 Lerdos", red: "4 Lerdos" },
  };
  const singleMs = resolveAutoDelayMs({
    id: "s1",
    kind: "spawn_card",
    zoneId: "t5:e",
    activeLevel: "blue",
    zoneLabel: "Zona t5:e",
    cards: [baseCard],
    multiplier: 1,
    revealedEnemyIds: ["walker-1"],
  });
  const doubleOriginMs = resolveAutoDelayMs({
    id: "d0",
    kind: "spawn_card",
    zoneId: "t5:e",
    activeLevel: "blue",
    zoneLabel: "Zona t5:e",
    cards: [baseCard],
    multiplier: 2,
    doubleSpawnStage: "origin",
    revealedEnemyIds: [],
  });
  const doubleTargetMs = resolveAutoDelayMs({
    id: "d1",
    kind: "spawn_card",
    zoneId: "t4:a",
    activeLevel: "blue",
    zoneLabel: "Zona t4:a",
    cards: [baseCard, baseCard],
    multiplier: 2,
    doubleSpawnStage: "target",
    revealedEnemyIds: ["walker-1", "walker-2"],
  });
  const necroMs = resolveAutoDelayMs({
    id: "n1",
    kind: "necromancer",
    zoneId: "t5:e",
    zoneLabel: "Zona t5:e",
    bonusEscortText: "Z08",
    activeNecromancersCount: 1,
    revealedEnemyIds: ["necro-1"],
  });
  const extraMs = resolveAutoDelayMs({
    id: "e1",
    kind: "extra_activation",
    zombieTypeLabel: "Lerdos",
    reason: "Ativação extra",
  });
  const armorMs = resolveAutoDelayMs({
    id: "a1",
    kind: "armor_roll",
    survivorName: "Clovis",
    armorTarget: 4,
    rolls: [5],
  });

  assert.equal(singleMs, AUTO_ADVANCE_MS.singleSpawn);
  assert.equal(doubleOriginMs, AUTO_ADVANCE_MS.doubleOrigin);
  assert.equal(doubleTargetMs, AUTO_ADVANCE_MS.doubleSpawn);
  assert.equal(necroMs, AUTO_ADVANCE_MS.necromancer);
  assert.equal(extraMs, AUTO_ADVANCE_MS.extraActivation);
  assert.equal(armorMs, null);
  assert.ok(singleMs !== null && singleMs > SPAWN_REVEAL_DELAY_MS);
  assert.ok(doubleTargetMs !== null && doubleTargetMs > SPAWN_REVEAL_DELAY_MS);
  assert.ok(necroMs !== null && necroMs > SPAWN_REVEAL_DELAY_MS);
});

test("buildRoundPresentationQueue coloca ataques e movimentos de ativação extra após cartas de spawn e banner extra_activation", () => {
  const state = makeBaseState();
  const z08 = state.zombieDeck.cardsById["Z08"];
  const z37 = state.zombieDeck.cardsById["Z37"];
  assert.notEqual(z08, undefined);
  assert.notEqual(z37, undefined);

  const queue = buildRoundPresentationQueue({
    survivorNamesById: { clovis: "Clovis" },
    enemyAttacks: [
      {
        enemyId: "walker-main",
        targetSurvivorId: "clovis",
        zoneId: "t0:s",
        damageApplied: 1,
        remainingHealth: 2,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: false,
      },
      {
        enemyId: "walker-extra",
        targetSurvivorId: "clovis",
        zoneId: "t0:s",
        damageApplied: 1,
        remainingHealth: 1,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: false,
        extraActivation: true,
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
        enemyId: "walker-1",
        typeId: "walker",
        fromZoneId: "t4:s",
        toZoneId: "t3:s",
        step: "first_action",
        extraActivation: true,
      },
    ],
    drawnCards: [
      {
        card: z08,
        zoneId: "t5:e",
        dangerLevel: "yellow",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, "yellow"),
        spawnedCount: 2,
        spawnedEnemyIds: ["walker-new-1", "walker-new-2"],
      },
      {
        card: z37,
        zoneId: "t4:a",
        dangerLevel: "yellow",
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z37, "yellow"),
        spawnedCount: 0,
        spawnedEnemyIds: [],
      },
    ],
    extraActivations: ["walker"],
  });

  assert.deepEqual(
    queue.map((i) => i.kind),
    [
      "zombie_attack",
      "zombie_movement",
      "spawn_card",
      "extra_activation",
      "zombie_attack",
      "zombie_movement",
    ],
  );

  // Durante spawn_card e banner extra_activation, walker-1 permanece em t4:s (antes do movimento extra).
  const duringSpawnCard = computePresentationEnemyState(queue.slice(2));
  assert.equal(duringSpawnCard.zoneOverrides["walker-1"], "t4:s");
  assert.deepEqual(duringSpawnCard.activeMoveFromZones, {});

  const duringExtraBanner = computePresentationEnemyState(queue.slice(3));
  assert.equal(duringExtraBanner.zoneOverrides["walker-1"], "t4:s");
  assert.deepEqual(duringExtraBanner.activeMoveFromZones, {});

  // Na onda de movimento extra, walker-1 anima de t4:s para t3:s.
  const duringExtraMove = computePresentationEnemyState(queue.slice(5));
  assert.equal(duringExtraMove.zoneOverrides["walker-1"], "t3:s");
  assert.equal(duringExtraMove.activeMoveFromZones["walker-1"], "t4:s");
});

test("open_door executa ativação extra em nível amarelo+ e expõe movimentos/ataques marcados com extraActivation", () => {
  const base = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });
  const closedDoor = Object.values(base.match.navigation.graph.doors).find(
    (d) => d.state === "closed" && d.metadata?.isVaultDoor !== true,
  );
  assert.notEqual(closedDoor, undefined);
  if (!closedDoor) return;

  const moved = debugMoveSurvivor(base, "clovis", closedDoor.zones[0]);
  assert.equal(moved.ok, true);

  // Eleva Clovis ao nível Amarelo (xp = 7) e posiciona um lerdo na mesma zona para sofrer ativação extra.
  const yellowState = {
    ...moved.state,
    match: {
      ...moved.state.match,
      characters: {
        ...moved.state.match.characters,
        clovis: {
          ...moved.state.match.characters.clovis,
          xp: 7,
          dangerLevel: "yellow" as const,
        },
      },
      enemies: [
        ...moved.state.match.enemies,
        {
          id: "walker-door-extra",
          typeId: "walker" as const,
          zoneId: closedDoor.zones[0],
          health: 1,
        },
      ],
    },
  };

  // Empilha Z37 (ativação extra de lerdos no Amarelo+) no topo do baralho.
  const stacked = stackZombieDeckTop(yellowState, ["Z37", "Z37", "Z37", "Z37"]);
  assert.equal(stacked.ok, true);

  let currentState = stacked.state;
  let openRes = dispatchSoloCommand(currentState, { type: "open_door", doorId: closedDoor.id });
  while (
    openRes.ok &&
    openRes.doorAttempt?.opened === false &&
    currentState.match.characters.clovis.actionsRemaining > 1
  ) {
    currentState = openRes.state;
    openRes = dispatchSoloCommand(currentState, { type: "open_door", doorId: closedDoor.id });
  }
  assert.equal(openRes.ok, true);
  assert.equal(openRes.doorAttempt?.opened, true);
  assert.ok(
    openRes.doorAttempt?.extraActivations?.includes("walker") === true,
    "open_door deve registrar ativação extra de walker ao revelar Z37 no nível Amarelo",
  );
  const extraAttacks = openRes.doorAttempt?.enemyAttacks ?? [];
  assert.ok(
    extraAttacks.length > 0 && extraAttacks.every((atk) => atk.extraActivation === true),
    "ataques disparados por ativação extra em open_door devem vir marcados com extraActivation: true",
  );

  if (openRes.doorAttempt === undefined) return;
  const drawnView = buildRoundDrawnCardsView(openRes.doorAttempt, openRes.state);
  const doorQueue = buildRoundPresentationQueue({
    drawnCards: drawnView,
    extraActivations: openRes.doorAttempt.extraActivations,
    enemyAttacks: openRes.doorAttempt.enemyAttacks,
    enemyMoves: openRes.doorAttempt.enemyMoves,
    survivorNamesById: { clovis: "Clovis" },
  });
  const firstExtraBannerIdx = doorQueue.findIndex((it) => it.kind === "extra_activation");
  const firstExtraAttackIdx = doorQueue.findIndex(
    (it) => it.kind === "zombie_attack" || it.kind === "armor_roll",
  );
  assert.ok(firstExtraBannerIdx >= 0, "fila da porta deve exibir banner extra_activation");
  assert.ok(
    firstExtraAttackIdx > firstExtraBannerIdx,
    "ataque da ativação extra deve tocar após o banner extra_activation",
  );
});
