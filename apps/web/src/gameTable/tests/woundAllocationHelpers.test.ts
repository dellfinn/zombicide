import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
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
});
