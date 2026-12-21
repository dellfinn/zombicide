import test from "node:test";
import assert from "node:assert/strict";
import { createSoloMatch, dispatchSoloCommand } from "../solo.ts";
import { executeSoloCommandSequence, planMoveAndPickupObjective } from "../tacticalClickPlan.ts";
import type { SoloMatchState } from "../types.ts";

function placeActiveSurvivorAt(state: SoloMatchState, zoneId: string): SoloMatchState {
  const activeParticipant = state.match.participants.find(
    (p) => p.playerId === state.match.activePlayerId,
  )!;
  const charId = activeParticipant.characterId;
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [charId]: {
          ...state.match.characters[charId],
          zoneId,
          actionsRemaining: 3,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [charId]: {
            ...state.match.navigation.entities[charId],
            zoneId,
            actionsRemaining: 3,
          },
        },
      },
    },
  };
}

function openDoorInState(state: SoloMatchState, doorId: string): SoloMatchState {
  const nextConnections = { ...state.match.navigation.graph.connections };
  for (const [connId, conn] of Object.entries(nextConnections)) {
    if (conn.doorId === doorId) {
      nextConnections[connId] = {
        ...conn,
        passage: "open",
        visibility: "clear",
      };
    }
  }
  return {
    ...state,
    match: {
      ...state.match,
      navigation: {
        ...state.match.navigation,
        graph: {
          ...state.match.navigation.graph,
          doors: {
            ...state.match.navigation.graph.doors,
            [doorId]: {
              ...state.match.navigation.graph.doors[doorId],
              state: "open",
            },
          },
          connections: nextConnections,
        },
      },
    },
  };
}

void test("Quest 0: clicar em objetivo adjacente com porta aberta move e coleta em 1 clique (caso Nelly)", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["nelly", "clovis", "baldric", "ann"],
    difficulty: "normal",
    seed: 2026,
  });

  // Nelly em t0:s (adjacente ao objetivo azul em t0:se), com porta t0:door:d2 ainda fechada
  state = placeActiveSurvivorAt(state, "t0:s");
  const blocked = planMoveAndPickupObjective(state, "q0-obj-blue", "nelly");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reasonCode, "UNREACHABLE");

  // Abre a porta t0:door:d2 entre t0:s e t0:se
  state = openDoorInState(state, "t0:door:d2");

  // Nelly tem 1 ação livre de movimento: entrar em t0:se custa 0 PA + coletar 1 PA = 1 PA total
  const plan = planMoveAndPickupObjective(state, "q0-obj-blue", "nelly");
  assert.equal(plan.ok, true, plan.message);
  assert.equal(plan.willPickup, true);
  assert.equal(plan.moveSteps, 1);
  assert.equal(plan.moveApCost, 0);
  assert.equal(plan.pickupApCost, 1);
  assert.equal(plan.totalApCost, 1);
  assert.deepEqual(plan.commands, [
    { type: "move", targetZoneId: "t0:se" },
    { type: "pickup_objective", objectiveId: "q0-obj-blue" },
  ]);

  const exec = executeSoloCommandSequence(state, plan.commands);
  assert.equal(exec.ok, true);
  assert.equal(exec.finalState.match.characters.nelly.zoneId, "t0:se");
  assert.equal(exec.finalState.match.mission.objectiveTokens?.["q0-obj-blue"]?.taken, true);
  assert.equal(exec.finalState.match.characters.nelly.xp, 5);
  assert.equal(exec.finalState.match.characters.nelly.actionsRemaining, 2);
});

void test("planMoveAndPickupObjective move sem coletar quando só há PA para entrar na zona", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "nelly", "baldric", "ann"],
    difficulty: "normal",
    seed: 2026,
  });

  state = openDoorInState(placeActiveSurvivorAt(state, "t0:s"), "t0:door:d2");
  state = {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, actionsRemaining: 1 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          clovis: { ...state.match.navigation.entities.clovis, actionsRemaining: 1 },
        },
      },
    },
  };

  const plan = planMoveAndPickupObjective(state, "q0-obj-blue", "clovis");
  assert.equal(plan.ok, true, plan.message);
  assert.equal(plan.willPickup, false);
  assert.equal(plan.totalApCost, 1);
  assert.deepEqual(plan.commands, [{ type: "move", targetZoneId: "t0:se" }]);
});

void test("escape_exit evacua sobrevivente, bloqueia re-fuga, avança turno e ignora escapado na Fase dos Zumbis até vitória", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "nelly"],
    difficulty: "normal",
    seed: 2026,
  });

  const exitZoneId = state.match.exitZoneId!;
  assert.ok(exitZoneId, "Quest 0 deve possuir Exit Zone");

  // Coleta todos os objetivos e coloca apenas Clovis na Exit Zone (Nelly permanece na zona inicial)
  const collectedTokens = Object.fromEntries(
    Object.entries(state.match.mission.objectiveTokens ?? {}).map(([id, tok]) => [
      id,
      { ...tok, collected: true, collectedBy: "clovis" },
    ]),
  );
  state = {
    ...state,
    match: {
      ...state.match,
      enemies: state.match.enemies.filter((e) => e.zoneId !== exitZoneId),
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, zoneId: exitZoneId, actionsRemaining: 3 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          clovis: {
            ...state.match.navigation.entities.clovis,
            zoneId: exitZoneId,
            actionsRemaining: 3,
          },
        },
      },
      mission: {
        ...state.match.mission,
        objectiveTokens: collectedTokens,
        survivors: {
          ...state.match.mission.survivors,
          clovis: { ...state.match.mission.survivors.clovis, zoneId: exitZoneId },
        },
      },
    },
  };

  // 1. Clovis escapa: fica escaped=true, actionsRemaining=0, e o turno avança automaticamente para Nelly
  const esc1 = dispatchSoloCommand(state, { type: "escape_exit" });
  assert.equal(esc1.ok, true, esc1.message);
  state = esc1.state;
  assert.equal(state.match.mission.survivors.clovis?.escaped, true);
  assert.equal(state.match.characters.clovis.actionsRemaining, 0);
  assert.equal(state.match.mission.status, "in_progress");
  const activeAfterEsc1 = state.match.participants.find(
    (p) => p.playerId === state.match.activePlayerId,
  )!;
  assert.equal(activeAfterEsc1.characterId, "nelly", "Turno deve avançar imediatamente para Nelly");

  // 2. Não permite selecionar Clovis novamente após escapar
  const selClovis = dispatchSoloCommand(state, {
    type: "select_active_survivor",
    characterId: "clovis",
  });
  assert.equal(selClovis.ok, false);
  assert.equal(selClovis.errorCode, "SURVIVOR_ESCAPED");

  // 3. Se Nelly encerrar o turno sem escapar, Fase dos Zumbis ignora Clovis e Rodada 2 pula Clovis
  const clovisHealthBefore = state.match.characters.clovis.health;
  const endNelly = dispatchSoloCommand(state, { type: "end_turn" });
  assert.equal(endNelly.ok, true, endNelly.message);
  state = endNelly.state;
  assert.equal(state.match.round, 2);
  assert.equal(state.match.characters.clovis.health, clovisHealthBefore);
  assert.equal(
    state.match.characters.clovis.actionsRemaining,
    0,
    "Sobrevivente escapado não deve restaurar ações",
  );
  const activeRound2 = state.match.participants.find(
    (p) => p.playerId === state.match.activePlayerId,
  )!;
  assert.equal(activeRound2.characterId, "nelly", "Rodada 2 deve ativar apenas Nelly");

  // 4. Nelly chega à Exit Zone limpa e escapa por último: vitória imediata!
  state = {
    ...state,
    match: {
      ...state.match,
      enemies: state.match.enemies.filter((e) => e.zoneId !== exitZoneId),
      characters: {
        ...state.match.characters,
        nelly: { ...state.match.characters.nelly, zoneId: exitZoneId, actionsRemaining: 3 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          nelly: {
            ...state.match.navigation.entities.nelly,
            zoneId: exitZoneId,
            actionsRemaining: 3,
          },
        },
      },
      mission: {
        ...state.match.mission,
        survivors: {
          ...state.match.mission.survivors,
          nelly: { ...state.match.mission.survivors.nelly, zoneId: exitZoneId },
        },
      },
    },
  };
  const esc2 = dispatchSoloCommand(state, { type: "escape_exit" });
  assert.equal(esc2.ok, true, esc2.message);
  state = esc2.state;
  assert.equal(state.match.mission.survivors.nelly?.escaped, true);
  assert.equal(state.match.mission.status, "victory");
});
