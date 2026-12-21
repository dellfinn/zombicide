import assert from "node:assert/strict";
import test from "node:test";
import {
  findShortestPath,
  getAccessibleZones,
  type ZoneId,
} from "../../../../packages/engine/navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  executeSoloCommandSequence,
  getInteractableEnemyIds,
  hasOnlyMeleeWeaponsEquipped,
  planMeleeChargeAndAttack,
  planMultiStepMove,
  type SoloMatchState,
} from "../../../../packages/engine/singleplayer/index.ts";

function findZoneAtExactDistance(
  state: SoloMatchState,
  originZone: ZoneId,
  targetDistance: number,
): ZoneId {
  const graph = state.match.navigation.graph;
  for (const zoneId of Object.keys(graph.zones)) {
    if (zoneId === originZone) continue;
    const path = findShortestPath(graph, originZone, zoneId);
    if (path.reachable && path.distance === targetDistance) {
      return zoneId;
    }
  }
  throw new Error(`Nenhuma zona encontrada a distância exata ${targetDistance} de ${originZone}.`);
}

function findZoneBehindClosedDoor(state: SoloMatchState, originZone: ZoneId): ZoneId {
  const graph = state.match.navigation.graph;
  for (const zoneId of Object.keys(graph.zones)) {
    if (zoneId === originZone) continue;
    const path = findShortestPath(graph, originZone, zoneId);
    if (!path.reachable) {
      return zoneId;
    }
  }
  throw new Error(`Nenhuma zona bloqueada por porta fechada encontrada a partir de ${originZone}.`);
}

function withEnemyAtZone(state: SoloMatchState, enemyId: string, zoneId: ZoneId): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      enemies: [
        ...state.match.enemies.filter((e) => e.id !== enemyId),
        {
          id: enemyId,
          typeId: "walker",
          zoneId,
          health: 1,
        },
      ],
    },
  };
}

test("hasOnlyMeleeWeaponsEquipped identifica corretamente loadout corpo a corpo vs alcance/mágico/misto/vazio", () => {
  const state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "samson", "silas", "baldric"],
    difficulty: "normal",
    seed: 101,
    skipDifficultyInitialWave: true,
  });

  assert.equal(hasOnlyMeleeWeaponsEquipped(state, "clovis"), true);
  assert.equal(hasOnlyMeleeWeaponsEquipped(state, "samson"), true);
  assert.equal(hasOnlyMeleeWeaponsEquipped(state, "silas"), false);
  assert.equal(hasOnlyMeleeWeaponsEquipped(state, "baldric"), false);

  // Clovis com Short Sword + Short Bow nas mãos -> não é melee-only
  const mixedState: SoloMatchState = {
    ...state,
    match: {
      ...state.match,
      inventories: {
        ...state.match.inventories,
        clovis: {
          ...state.match.inventories.clovis,
          hands: [
            ...state.match.inventories.clovis.hands,
            { instanceId: "test-short-bow", definitionId: "short-bow" },
          ],
        },
      },
    },
  };
  assert.equal(hasOnlyMeleeWeaponsEquipped(mixedState, "clovis"), false);

  // Mãos vazias -> false
  const unarmedState: SoloMatchState = {
    ...state,
    match: {
      ...state.match,
      inventories: {
        ...state.match.inventories,
        clovis: {
          ...state.match.inventories.clovis,
          hands: [],
        },
      },
    },
  };
  assert.equal(hasOnlyMeleeWeaponsEquipped(unarmedState, "clovis"), false);
});

test("planMultiStepMove permite clicar direto no 2º e 3º quadrado e executa os passos em 1 clique", () => {
  const state = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "nelly"],
    difficulty: "normal",
    seed: 202,
    skipDifficultyInitialWave: true,
  });
  const origin = state.match.navigation.entities.clovis.zoneId;
  const twoStepsZone = findZoneAtExactDistance(state, origin, 2);

  const plan2 = planMultiStepMove(state, twoStepsZone, "clovis");
  assert.equal(plan2.ok, true);
  assert.equal(plan2.stepsRequired, 2);
  assert.equal(plan2.totalApCost, 2);
  assert.equal(plan2.commands.length, 2);
  assert.equal(plan2.finalZoneId, twoStepsZone);

  const exec2 = executeSoloCommandSequence(state, plan2.commands);
  assert.equal(exec2.ok, true);
  assert.equal(exec2.finalState.match.navigation.entities.clovis.zoneId, twoStepsZone);
  assert.equal(exec2.finalState.match.characters.clovis.actionsRemaining, 1);

  const threeStepsZone = findZoneAtExactDistance(state, origin, 3);
  const plan3 = planMultiStepMove(state, threeStepsZone, "clovis");
  assert.equal(plan3.ok, true);
  assert.equal(plan3.stepsRequired, 3);
  assert.equal(plan3.totalApCost, 3);

  const exec3 = executeSoloCommandSequence(state, plan3.commands);
  assert.equal(exec3.ok, true);
  assert.equal(exec3.finalState.match.navigation.entities.clovis.zoneId, threeStepsZone);
  assert.equal(exec3.finalState.match.characters.clovis.actionsRemaining, 0);
});

test("planMultiStepMove rejeita zonas sem PA suficiente ou atrás de porta fechada", () => {
  const state = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 303,
    skipDifficultyInitialWave: true,
  });
  const origin = state.match.navigation.entities.clovis.zoneId;
  const fourStepsZone = findZoneAtExactDistance(state, origin, 4);

  const tooFar = planMultiStepMove(state, fourStepsZone, "clovis");
  assert.equal(tooFar.ok, false);
  assert.equal(tooFar.reasonCode, "INSUFFICIENT_ACTIONS");
  assert.equal(tooFar.totalApCost, 4);

  const closedZone = findZoneBehindClosedDoor(state, origin);
  const blocked = planMultiStepMove(state, closedZone, "clovis");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reasonCode, "UNREACHABLE");
});

test("planMultiStepMove aplica movimento gratuito da Nelly e penalidade de saída com zumbi na origem", () => {
  const nellyState = createSoloMatch({
    scenarioId: 0,
    characterIds: ["nelly"],
    difficulty: "normal",
    seed: 404,
    skipDifficultyInitialWave: true,
  });
  const nellyOrigin = nellyState.match.navigation.entities.nelly.zoneId;
  const twoSteps = findZoneAtExactDistance(nellyState, nellyOrigin, 2);

  const nellyPlan = planMultiStepMove(nellyState, twoSteps, "nelly");
  assert.equal(nellyPlan.ok, true);
  assert.equal(nellyPlan.stepsRequired, 2);
  assert.equal(nellyPlan.usesFreeMoveCount, 1);
  assert.equal(nellyPlan.totalApCost, 1);

  const nellyExec = executeSoloCommandSequence(nellyState, nellyPlan.commands);
  assert.equal(nellyExec.ok, true);
  assert.equal(nellyExec.finalState.match.characters.nelly.actionsRemaining, 2);

  // Penalidade de 1 zumbi na zona de origem do Clovis: sair custa 2 PA, 2 passos custam 3 PA
  const clovisBase = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 405,
    skipDifficultyInitialWave: true,
  });
  const clovisOrigin = clovisBase.match.navigation.entities.clovis.zoneId;
  const clovisWithZombie = withEnemyAtZone(clovisBase, "z-origin", clovisOrigin);
  const twoStepsClovis = findZoneAtExactDistance(clovisWithZombie, clovisOrigin, 2);

  const penaltyPlan = planMultiStepMove(clovisWithZombie, twoStepsClovis, "clovis");
  assert.equal(penaltyPlan.ok, true);
  assert.equal(penaltyPlan.totalApCost, 3);

  const penaltyExec = executeSoloCommandSequence(clovisWithZombie, penaltyPlan.commands);
  assert.equal(penaltyExec.ok, true);
  assert.equal(penaltyExec.finalState.match.characters.clovis.actionsRemaining, 0);
});

test("planMeleeChargeAndAttack anda até o zumbi e ataca em 1 clique para personagem corpo a corpo", () => {
  const base = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 505,
    skipDifficultyInitialWave: true,
  });
  const origin = base.match.navigation.entities.clovis.zoneId;
  const adjacent = getAccessibleZones(base.match.navigation.graph, origin)[0];
  assert.ok(adjacent);

  // Zumbi a 1 zona de distância: 1 PA mover + 1 PA atacar = 2 PA
  const state1 = withEnemyAtZone(base, "z-near", adjacent);
  const plan1 = planMeleeChargeAndAttack(state1, "z-near", "clovis");
  assert.equal(plan1.ok, true);
  assert.equal(plan1.moveSteps, 1);
  assert.equal(plan1.totalApCost, 2);
  assert.deepEqual(
    plan1.commands.map((c) => c.type),
    ["move", "attack"],
  );

  const exec1 = executeSoloCommandSequence(state1, plan1.commands);
  assert.equal(exec1.ok, true);
  assert.equal(exec1.finalState.match.navigation.entities.clovis.zoneId, adjacent);
  assert.equal(exec1.finalState.match.characters.clovis.actionsRemaining, 1);
  assert.ok(exec1.steps[1]?.result.combat);

  // Zumbi a 2 zonas de distância: 2 PA mover + 1 PA atacar = 3 PA
  const twoSteps = findZoneAtExactDistance(base, origin, 2);
  const state2 = withEnemyAtZone(base, "z-mid", twoSteps);
  const plan2 = planMeleeChargeAndAttack(state2, "z-mid", "clovis");
  assert.equal(plan2.ok, true);
  assert.equal(plan2.moveSteps, 2);
  assert.equal(plan2.totalApCost, 3);
  assert.deepEqual(
    plan2.commands.map((c) => c.type),
    ["move", "move", "attack"],
  );

  const exec2 = executeSoloCommandSequence(state2, plan2.commands);
  assert.equal(exec2.ok, true);
  assert.equal(exec2.finalState.match.navigation.entities.clovis.zoneId, twoSteps);
  assert.equal(exec2.finalState.match.characters.clovis.actionsRemaining, 0);
  assert.ok(exec2.steps[2]?.result.combat);

  // Zumbi a 3 zonas de distância: 3 PA para andar, 0 PA para atacar -> rejeita
  const threeSteps = findZoneAtExactDistance(base, origin, 3);
  const state3 = withEnemyAtZone(base, "z-far", threeSteps);
  const plan3 = planMeleeChargeAndAttack(state3, "z-far", "clovis");
  assert.equal(plan3.ok, false);
  assert.equal(plan3.reasonCode, "INSUFFICIENT_ACTIONS_FOR_ATTACK");
  assert.equal(plan3.totalApCost, 4);
});

test("planMeleeChargeAndAttack não anda até o zumbi quando o personagem tem arma à distância ou mágica", () => {
  const rangedState = createSoloMatch({
    scenarioId: 0,
    characterIds: ["silas", "baldric"],
    difficulty: "normal",
    seed: 606,
    skipDifficultyInitialWave: true,
  });
  const origin = rangedState.match.navigation.entities.silas.zoneId;
  const twoSteps = findZoneAtExactDistance(rangedState, origin, 2);
  const withEnemy = withEnemyAtZone(rangedState, "z-ranged", twoSteps);

  const silasPlan = planMeleeChargeAndAttack(withEnemy, "z-ranged", "silas");
  assert.equal(silasPlan.ok, false);
  assert.equal(silasPlan.reasonCode, "NOT_MELEE_ONLY");

  // Passa o turno para Baldric (Mana Blast - magia alcance 1)
  const baldricTurn = dispatchSoloCommand(withEnemy, { type: "end_turn" });
  assert.equal(baldricTurn.ok, true);
  const baldricPlan = planMeleeChargeAndAttack(baldricTurn.state, "z-ranged", "baldric");
  assert.equal(baldricPlan.ok, false);
  assert.equal(baldricPlan.reasonCode, "NOT_MELEE_ONLY");
});

test("getInteractableEnemyIds exclui zumbis atrás de porta fechada ou fora de alcance (caso Baldric na Quest 0)", () => {
  const state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["baldric", "clovis"],
    difficulty: "normal",
    seed: 2026,
  });

  // Na Quest 0, Baldric começa em t0:e com Explosão de Mana (alcance 0-1):
  // - walker#1 está em t0:c (adjacente e com linha de visão) -> atacável
  // - fatty#1 (t0:nw) e runner#1 (t0:ne) estão atrás de porta fechada/parede -> NÃO clicáveis
  const baldricClickable = getInteractableEnemyIds(state, {
    characterId: "baldric",
    mode: "move",
  });
  assert.equal(baldricClickable.includes("walker#1"), true);
  assert.equal(baldricClickable.includes("fatty#1"), false);
  assert.equal(baldricClickable.includes("runner#1"), false);

  // Passa turno para Clovis (corpo a corpo em t0:e): pode avançar e atacar walker#1 em t0:c,
  // mas zumbis atrás de portas fechadas continuam não clicáveis
  const clovisTurn = dispatchSoloCommand(state, { type: "end_turn" });
  assert.equal(clovisTurn.ok, true);
  const clovisClickable = getInteractableEnemyIds(clovisTurn.state, {
    characterId: "clovis",
    mode: "move",
  });
  assert.equal(clovisClickable.includes("walker#1"), true);
  assert.equal(clovisClickable.includes("fatty#1"), false);
  assert.equal(clovisClickable.includes("runner#1"), false);

  // Em modo porta, nenhum inimigo é clicável
  assert.deepEqual(
    getInteractableEnemyIds(clovisTurn.state, { characterId: "clovis", mode: "door" }),
    [],
  );
});
