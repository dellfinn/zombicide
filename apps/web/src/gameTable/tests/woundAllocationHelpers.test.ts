import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../../../../packages/engine/navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  stackZombieDeckTop,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer/index.ts";
import {
  areAllZoneWoundsAllocated,
  buildWoundAllocationMap,
  collectPendingWoundAllocationZones,
  createDefaultZoneAllocations,
  willEndTurnTriggerZombiesPhase,
} from "../woundAllocationHelpers.ts";

function withActiveSurvivorsAndEnemies(
  base: SoloMatchState,
  overrides: {
    readonly activePlayerId?: string;
    readonly activatedPlayerIdsThisRound?: readonly string[];
    readonly invisibleSurvivorIds?: readonly string[];
    readonly enemies?: SoloMatchState["match"]["enemies"];
  },
): SoloMatchState {
  return {
    ...base,
    activatedPlayerIdsThisRound:
      overrides.activatedPlayerIdsThisRound ?? base.activatedPlayerIdsThisRound,
    invisibleSurvivorIds: overrides.invisibleSurvivorIds ?? base.invisibleSurvivorIds,
    match: {
      ...base.match,
      activePlayerId: overrides.activePlayerId ?? base.match.activePlayerId,
      enemies: overrides.enemies ?? base.match.enemies,
    },
  };
}

describe("gameTable/woundAllocationHelpers", () => {
  it("willEndTurnTriggerZombiesPhase retorna false enquanto houver outro sobrevivente vivo sem ativar e true no último", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 101,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);

    // No turno do primeiro jogador (ninguém ativou ainda), encerrar turno passa para o segundo
    assert.equal(willEndTurnTriggerZombiesPhase(solo), false);

    // Após o primeiro jogador ativar e o segundo ser o ativo, encerrar turno dispara a Fase dos Zumbis
    const lastTurn = withActiveSurvivorsAndEnemies(solo, {
      activePlayerId: p2.playerId,
      activatedPlayerIdsThisRound: [p1.playerId],
    });
    assert.equal(willEndTurnTriggerZombiesPhase(lastTurn), true);
  });

  it("collectPendingWoundAllocationZones retorna apenas zonas com >=2 sobreviventes visíveis e >=1 zumbi vivo", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 202,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;

    // Antes do último turno da rodada: nunca solicita alocação
    const notLastTurn = withActiveSurvivorsAndEnemies(solo, {
      enemies: [
        { id: "e-w1", typeId: "walker", zoneId: sharedZone, health: 1 },
        { id: "e-abom", typeId: "abomination", zoneId: sharedZone, health: 3 },
      ],
    });
    assert.deepEqual(collectPendingWoundAllocationZones(notLastTurn), []);

    // No último turno da rodada com 2 sobreviventes visíveis + 1 walker + 1 abomination
    const contested = withActiveSurvivorsAndEnemies(notLastTurn, {
      activePlayerId: p2.playerId,
      activatedPlayerIdsThisRound: [p1.playerId],
    });
    const prompts = collectPendingWoundAllocationZones(contested);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].zoneId, sharedZone);
    assert.equal(prompts[0].totalAttacks, 2);
    assert.equal(prompts[0].hasAbomination, true);
    assert.equal(prompts[0].survivors.length, 2);

    // Se um dos dois sobreviventes estiver invisível (Rotten/Invisibilidade), só 1 é alvo válido -> não abre modal
    const withInvisible = withActiveSurvivorsAndEnemies(contested, {
      invisibleSurvivorIds: [p1.characterId],
    });
    assert.deepEqual(collectPendingWoundAllocationZones(withInvisible), []);
  });

  it("createDefaultZoneAllocations concentra ferimentos no sobrevivente com melhor armadura e valida soma", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 303,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;

    // Dá armadura (Chainmail 4+) para Clovis
    const armoredState: SoloMatchState = {
      ...withActiveSurvivorsAndEnemies(solo, {
        activePlayerId: p2.playerId,
        activatedPlayerIdsThisRound: [p1.playerId],
        enemies: [
          { id: "e1", typeId: "walker", zoneId: sharedZone, health: 1 },
          { id: "e2", typeId: "walker", zoneId: sharedZone, health: 1 },
        ],
      }),
      match: {
        ...solo.match,
        activePlayerId: p2.playerId,
        enemies: [
          { id: "e1", typeId: "walker", zoneId: sharedZone, health: 1 },
          { id: "e2", typeId: "walker", zoneId: sharedZone, health: 1 },
        ],
        inventories: {
          ...solo.match.inventories,
          clovis: {
            ...solo.match.inventories.clovis,
            armor: { instanceId: "armor-test", definitionId: "chainmail-armor" },
          },
        },
      },
    };

    const prompts = collectPendingWoundAllocationZones(armoredState);
    assert.equal(prompts.length, 1);

    const defaults = createDefaultZoneAllocations(prompts);
    assert.equal(areAllZoneWoundsAllocated(prompts, defaults), true);
    assert.equal(defaults[sharedZone].clovis, 2);
    assert.equal(defaults[sharedZone].ann, 0);

    const map = buildWoundAllocationMap(prompts, defaults);
    assert.deepEqual(map[sharedZone], ["clovis", "clovis"]);
  });

  it("end_turn com woundAllocation direciona ataques dos zumbis exatamente para o sobrevivente escolhido", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 404,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;

    const readyForZombiePhase = withActiveSurvivorsAndEnemies(solo, {
      activePlayerId: p2.playerId,
      activatedPlayerIdsThisRound: [p1.playerId],
      enemies: [{ id: "e-test-1", typeId: "walker", zoneId: sharedZone, health: 1 }],
    });

    const prompts = collectPendingWoundAllocationZones(readyForZombiePhase);
    assert.equal(prompts.length, 1);

    // Escolhe explicitamente Clovis (em vez do fallback alfabético Ann)
    const chosenMap = buildWoundAllocationMap(prompts, {
      [sharedZone]: { ann: 0, clovis: 1 },
    });
    const res = dispatchSoloCommand(readyForZombiePhase, {
      type: "end_turn",
      woundAllocation: chosenMap,
    });
    assert.equal(res.ok, true);
    assert.ok(res.roundResolution);
    const attack = res.roundResolution.enemyAttacks.find((a) => a.enemyId === "e-test-1");
    assert.ok(attack);
    assert.equal(attack.targetSurvivorId, "clovis");
  });

  it("collectPendingWoundAllocationZones detecta Corredor adjacente que entra na 1ª ação e ataca na 2ª ação e respeita woundAllocation", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 505,
      skipDifficultyInitialWave: true,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;
    const adjacentZone = getAccessibleZones(solo.match.navigation.graph, sharedZone)[0];
    assert.ok(adjacentZone !== undefined, "zona inicial deve ter ao menos 1 vizinha acessível");

    // Zona dos sobreviventes começa SEM zumbis, mas há 1 Corredor na zona adjacente
    const runnerAdjacentState = withActiveSurvivorsAndEnemies(solo, {
      activePlayerId: p2.playerId,
      activatedPlayerIdsThisRound: [p1.playerId],
      enemies: [{ id: "runner-adj", typeId: "runner", zoneId: adjacentZone, health: 1 }],
    });

    const prompts = collectPendingWoundAllocationZones(runnerAdjacentState);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].zoneId, sharedZone);
    assert.equal(prompts[0].totalAttacks, 1);
    assert.equal(prompts[0].runnerSecondActionAttacks, 1);

    // Escolhe Clovis para receber o ataque do Corredor na 2ª ação
    const chosenMap = buildWoundAllocationMap(prompts, {
      [sharedZone]: { ann: 0, clovis: 1 },
    });
    const res = dispatchSoloCommand(runnerAdjacentState, {
      type: "end_turn",
      woundAllocation: chosenMap,
    });
    assert.equal(res.ok, true);
    const runnerAttack = res.roundResolution?.enemyAttacks.find((a) => a.enemyId === "runner-adj");
    assert.ok(runnerAttack, "Corredor deve ter entrado e atacado na 2ª ação");
    assert.equal(runnerAttack.targetSurvivorId, "clovis");
  });

  it("ataque combinado (1 Lerdo na zona + 1 Corredor entrando na 2ª ação) consome woundAllocation em sequência", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 606,
      skipDifficultyInitialWave: true,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;
    const adjacentZone = getAccessibleZones(solo.match.navigation.graph, sharedZone)[0];
    assert.ok(adjacentZone !== undefined);

    const combinedState = withActiveSurvivorsAndEnemies(solo, {
      activePlayerId: p2.playerId,
      activatedPlayerIdsThisRound: [p1.playerId],
      enemies: [
        { id: "walker-in", typeId: "walker", zoneId: sharedZone, health: 1 },
        { id: "runner-adj", typeId: "runner", zoneId: adjacentZone, health: 1 },
      ],
    });

    const prompts = collectPendingWoundAllocationZones(combinedState);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].totalAttacks, 2);
    assert.equal(prompts[0].runnerSecondActionAttacks, 1);

    // 1 ferimento para Ann, 1 ferimento para Clovis
    const chosenMap = buildWoundAllocationMap(prompts, {
      [sharedZone]: { ann: 1, clovis: 1 },
    });
    const res = dispatchSoloCommand(combinedState, {
      type: "end_turn",
      woundAllocation: chosenMap,
    });
    assert.equal(res.ok, true);
    const walkerAtk = res.roundResolution?.enemyAttacks.find((a) => a.enemyId === "walker-in");
    const runnerAtk = res.roundResolution?.enemyAttacks.find((a) => a.enemyId === "runner-adj");
    assert.ok(walkerAtk && runnerAtk);
    assert.deepEqual([walkerAtk.targetSurvivorId, runnerAtk.targetSurvivorId].toSorted(), [
      "ann",
      "clovis",
    ]);
  });

  it("end_turn com pauseForExtraActivationWounds pausa em Ativação Extra contestada e resolve_extra_activation_wounds respeita escolha", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["ann", "clovis"],
      difficulty: "normal",
      seed: 707,
      skipDifficultyInitialWave: true,
    });
    const [p1, p2] = solo.match.participants;
    assert.ok(p1 !== undefined && p2 !== undefined);
    const sharedZone = solo.match.characters[p1.characterId].zoneId;
    const adjacentZone = getAccessibleZones(solo.match.navigation.graph, sharedZone)[0];
    assert.ok(adjacentZone !== undefined);

    // Eleva Ann ao nível Amarelo (xp = 7) para Z37 ativar Extra Activation de Walkers.
    // Walker começa adjacente: na fase principal anda para sharedZone (sem atacar),
    // e na Ativação Extra (Z37) ataca sharedZone!
    const yellowState: SoloMatchState = {
      ...withActiveSurvivorsAndEnemies(solo, {
        activePlayerId: p2.playerId,
        activatedPlayerIdsThisRound: [p1.playerId],
        enemies: [{ id: "walker-extra", typeId: "walker", zoneId: adjacentZone, health: 1 }],
      }),
      match: {
        ...solo.match,
        activePlayerId: p2.playerId,
        enemies: [{ id: "walker-extra", typeId: "walker", zoneId: adjacentZone, health: 1 }],
        characters: {
          ...solo.match.characters,
          ann: {
            ...solo.match.characters.ann,
            xp: 7,
            dangerLevel: "yellow",
          },
        },
      },
    };
    const stacked = stackZombieDeckTop(yellowState, ["Z37", "Z08", "Z08", "Z08"]);
    assert.equal(stacked.ok, true);

    // Antes do end_turn, o Walker apenas vai andar para sharedZone (0 ataques na fase principal)
    assert.deepEqual(collectPendingWoundAllocationZones(stacked.state), []);

    // end_turn com pauseForExtraActivationWounds pausa antes da Ativação Extra!
    const paused = dispatchSoloCommand(stacked.state, {
      type: "end_turn",
      pauseForExtraActivationWounds: true,
    });
    assert.equal(paused.ok, true);
    assert.ok(
      paused.state.pendingExtraActivationWounds !== null &&
        paused.state.pendingExtraActivationWounds !== undefined,
      "deve pausar aguardando alocação de ferimentos da Ativação Extra",
    );
    assert.equal(paused.state.match.round, 1, "rodada ainda não avançou antes da resolução");

    // Agora collectPendingWoundAllocationZones detecta a Ativação Extra contestada
    const extraPrompts = collectPendingWoundAllocationZones(paused.state);
    assert.equal(extraPrompts.length, 1);
    assert.equal(extraPrompts[0].zoneId, sharedZone);
    assert.equal(extraPrompts[0].isExtraActivation, true);
    assert.equal(extraPrompts[0].totalAttacks, 1);

    // Jogador escolhe Clovis para receber o dano da Ativação Extra
    const chosenMap = buildWoundAllocationMap(extraPrompts, {
      [sharedZone]: { ann: 0, clovis: 1 },
    });
    const resolved = dispatchSoloCommand(paused.state, {
      type: "resolve_extra_activation_wounds",
      woundAllocation: chosenMap,
    });
    assert.equal(resolved.ok, true);
    assert.equal(resolved.state.pendingExtraActivationWounds, null);
    assert.equal(resolved.state.match.round, 2, "rodada avança após resolver Ativação Extra");
    const extraAtk = resolved.roundResolution?.enemyAttacks.find(
      (a) => a.enemyId === "walker-extra" && a.extraActivation === true,
    );
    assert.ok(extraAtk, "ataque da Ativação Extra deve ter sido executado");
    assert.equal(extraAtk.targetSurvivorId, "clovis");
  });
});
