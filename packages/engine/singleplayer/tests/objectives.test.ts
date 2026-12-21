import test from "node:test";
import assert from "node:assert/strict";
import { createSoloMatch, dispatchSoloCommand } from "../solo.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";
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

void test("Quest 0: coletar objetivo azul concede +5 XP, destrava porta azul e bloqueia recoleta", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "nelly", "baldric", "ann"],
    difficulty: "normal",
    seed: 2026,
  });

  const blueToken = state.match.mission.objectiveTokens?.["q0-obj-blue"];
  assert.ok(blueToken, "Quest 0 deve possuir o token de objetivo azul q0-obj-blue");
  assert.equal(blueToken.taken, false);
  assert.equal(blueToken.revealed, true);

  const blueDoor = state.match.missionDefinition.coloredDoors?.find((d) => d.color === "blue");
  assert.ok(blueDoor, "Quest 0 deve possuir porta azul configurada");
  assert.equal(state.match.navigation.graph.doors[blueDoor.doorId]?.state, "locked");
  assert.equal(state.match.navigation.graph.doors[blueDoor.doorId]?.metadata?.color, "blue");

  // Tentar coletar fora da zona do objetivo falha sem alterar revisão
  const revBefore = state.match.revision;
  const wrongZone = dispatchSoloCommand(state, { type: "pickup_objective" });
  assert.equal(wrongZone.ok, false);
  assert.equal(wrongZone.errorCode, "INVALID_OBJECTIVE");
  assert.equal(wrongZone.state.match.revision, revBefore);

  // Posiciona Clovis na zona do objetivo azul e coleta
  state = placeActiveSurvivorAt(state, blueToken.zoneId);
  const pickup = dispatchSoloCommand(state, { type: "pickup_objective" });
  assert.equal(pickup.ok, true, pickup.message);
  assert.equal(pickup.state.match.revision, revBefore + 1);
  assert.equal(pickup.state.match.mission.objectiveTokens?.["q0-obj-blue"]?.taken, true);
  assert.equal(pickup.state.match.characters.clovis.xp, 5);
  assert.equal(pickup.state.match.characters.clovis.actionsRemaining, 2);
  assert.equal(pickup.state.match.navigation.graph.doors[blueDoor.doorId]?.state, "closed");
  assert.match(pickup.message, /\+5 XP/i);

  // Não pode coletar o mesmo objetivo duas vezes
  const again = dispatchSoloCommand(pickup.state, {
    type: "pickup_objective",
    objectiveId: "q0-obj-blue",
  });
  assert.equal(again.ok, false);
  assert.equal(again.errorCode, "OBJECTIVE_ALREADY_TAKEN");
});

void test("Quest 0: coletar objetivo verde revela cor, destrava porta verde e ativa spawn verde em match.spawnZones", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "nelly", "baldric", "ann"],
    difficulty: "normal",
    seed: 2026,
  });

  const greenToken = state.match.mission.objectiveTokens?.["q0-obj-green"];
  assert.ok(greenToken, "Quest 0 deve possuir o token de objetivo verde q0-obj-green");
  assert.equal(greenToken.revealed, false);

  const greenDoor = state.match.missionDefinition.coloredDoors?.find((d) => d.color === "green");
  assert.ok(greenDoor, "Quest 0 deve possuir porta verde configurada");
  assert.equal(state.match.navigation.graph.doors[greenDoor.doorId]?.state, "locked");
  assert.equal(state.match.navigation.graph.doors[greenDoor.doorId]?.metadata?.color, "green");

  const greenSpawn = state.match.missionDefinition.coloredSpawnZones?.find(
    (s) => s.color === "green",
  );
  assert.ok(greenSpawn, "Quest 0 deve possuir zona de spawn verde configurada");
  assert.equal(state.match.spawnZones.includes(greenSpawn.zoneId), false);

  state = placeActiveSurvivorAt(state, greenToken.zoneId);
  const pickup = dispatchSoloCommand(state, { type: "pickup_objective" });
  assert.equal(pickup.ok, true, pickup.message);
  assert.equal(pickup.state.match.mission.objectiveTokens?.["q0-obj-green"]?.taken, true);
  assert.equal(pickup.state.match.mission.objectiveTokens?.["q0-obj-green"]?.revealed, true);
  assert.equal(pickup.state.match.navigation.graph.doors[greenDoor.doorId]?.state, "closed");
  assert.equal(pickup.state.match.spawnZones.includes(greenSpawn.zoneId), true);
  assert.equal(
    pickup.state.spawnTokens.some(
      (t) => t.zoneId === greenSpawn.zoneId && t.color === "green" && t.active,
    ),
    true,
  );
});

void test("Comando interact delega para pickup_objective quando há objetivo disponível na zona atual", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis", "nelly", "baldric", "ann"],
    difficulty: "normal",
    seed: 2026,
  });

  const redToken = state.match.mission.objectiveTokens?.["q0-obj-red-1"];
  assert.ok(redToken, "Quest 0 deve possuir o token de objetivo vermelho q0-obj-red-1");

  state = placeActiveSurvivorAt(state, redToken.zoneId);
  const res = dispatchSoloCommand(state, { type: "interact" });
  assert.equal(res.ok, true, res.message);
  assert.equal(res.state.match.mission.objectiveTokens?.["q0-obj-red-1"]?.taken, true);
  assert.equal(res.state.match.characters.clovis.xp, 5);
});

void test("Quest 1: objetivo azul dispara spawn_necromancer_or_abomination preservando conservação de miniaturas", () => {
  let state = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "nelly", "baldric", "ann", "samson", "silas"],
    difficulty: "normal",
    seed: 101,
  });

  const blueToken = state.match.mission.objectiveTokens?.["q1-obj-blue"];
  assert.ok(blueToken, "Quest 1 deve possuir o token de objetivo azul q1-obj-blue");

  state = placeActiveSurvivorAt(state, blueToken.zoneId);
  const res = dispatchSoloCommand(state, { type: "pickup_objective" });
  assert.equal(res.ok, true, res.message);
  assert.equal(res.state.match.mission.objectiveTokens?.["q1-obj-blue"]?.taken, true);
  assert.equal(
    res.state.match.enemies.some(
      (e) => e.typeId === "necromancer" && e.zoneId === blueToken.zoneId,
    ),
    true,
    "Deveria spawnar Necromante na zona do objetivo azul da Quest 1",
  );
  assert.equal(checkPoolConservation(res.state.match.spawning).valid, true);
  assert.equal(
    checkInventoryConservation(
      res.state.match.equipmentDeck,
      Object.values(res.state.match.inventories),
      res.state.match.conservation.expectedEquipmentCards,
    ).valid,
    true,
  );
});

void test("Quest 3: coletar todos os objetivos conclui a missão com vitória e preserva conservação", () => {
  let state = createSoloMatch({
    scenarioId: 3,
    characterIds: ["clovis", "nelly", "baldric", "ann", "samson", "silas"],
    difficulty: "normal",
    seed: 303,
  });

  const tokens = Object.values(state.match.mission.objectiveTokens ?? {});
  assert.ok(tokens.length > 0, "Quest 3 deve possuir tokens de objetivo");

  for (const token of tokens) {
    state = placeActiveSurvivorAt(state, token.zoneId);
    const res = dispatchSoloCommand(state, { type: "pickup_objective", objectiveId: token.id });
    assert.equal(
      res.ok,
      true,
      `Falha ao coletar objetivo ${token.id} em ${token.zoneId}: ${res.message}`,
    );
    state = res.state;
    assert.equal(checkPoolConservation(state.match.spawning).valid, true);
  }

  assert.equal(state.match.mission.status, "victory");
  assert.match(state.match.mission.outcomeReason ?? "", /THE SHEPHERDS/i);
});

void test("descartar item com bônus de descarte (apples/salted-meat/water) via discard e reorganize concede XP e level-up", () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ["clovis"],
    difficulty: "normal",
    seed: 2026,
  });

  // Coloca Maçãs e Água na mochila de Clovis com 6 XP (a 1 XP do nível Amarelo)
  state = {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, xp: 6, actionsRemaining: 3 },
      },
      inventories: {
        ...state.match.inventories,
        clovis: {
          ...state.match.inventories.clovis,
          backpack: [
            ...state.match.inventories.clovis.backpack,
            { instanceId: "test-apples#1", definitionId: "apples" },
            { instanceId: "test-water#1", definitionId: "water" },
          ],
        },
      },
    },
  };

  // 1. Descarte gratuito (0 PA) de Maçãs deve conceder +1 XP e subir para Amarelo (7 XP)
  const discRes = dispatchSoloCommand(state, { type: "discard", instanceId: "test-apples#1" });
  assert.equal(discRes.ok, true, discRes.message);
  state = discRes.state;
  assert.equal(state.match.characters.clovis.xp, 7);
  assert.equal(state.match.characters.clovis.dangerLevel, "yellow");
  assert.equal(
    state.match.characters.clovis.actionsRemaining,
    4,
    "Subir para Amarelo deve conceder +1 PA imediato",
  );
  assert.equal(state.stats.totalXpEarned, 1);

  // 2. Descarte dentro de reorganize também deve conceder +1 XP (Água -> 8 XP)
  const reorgRes = dispatchSoloCommand(state, {
    type: "reorganize",
    free: true,
    operations: [{ type: "discard", instanceId: "test-water#1" }],
  });
  assert.equal(reorgRes.ok, true, reorgRes.message);
  state = reorgRes.state;
  assert.equal(state.match.characters.clovis.xp, 8);
  assert.equal(state.stats.totalXpEarned, 2);
});
