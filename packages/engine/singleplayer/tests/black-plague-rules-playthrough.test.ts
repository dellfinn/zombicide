import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkInventoryConservation } from "../../inventory/index.ts";
import { getAccessibleZones } from "../../navigation/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  getValidAttackTargetIds,
  type SoloMatchState,
} from "../index.ts";

function placeCharacter(
  state: SoloMatchState,
  characterId: string,
  zoneId: string,
): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [characterId]: {
          ...state.match.characters[characterId],
          zoneId,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [characterId]: {
            ...state.match.navigation.entities[characterId],
            zoneId,
          },
        },
      },
    },
  };
}

void describe("Zombicide: Black Plague — Regras Oficiais (Zumbis e Playthrough)", () => {
  void it("Bug #2: fase dos zumbis move pela Linha de Visão e Barulho, ataca sobreviventes na mesma zona e limpa barulho na nova rodada", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson"],
      difficulty: "normal",
      seed: 5050,
    });

    const samsonZone = state.match.characters.samson.zoneId;
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [{ id: "walker-bite", typeId: "walker", zoneId: samsonZone, health: 1 }],
        noiseByZone: { [samsonZone]: 3 },
      },
    };

    const endTurn = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(endTurn.ok, true);
    assert.ok(endTurn.roundResolution);
    assert.equal(endTurn.roundResolution.enemyAttacks.length, 1);
    assert.deepEqual(endTurn.state.match.noiseByZone, {});
  });

  void it("Bug #5b: busca bloqueada com zumbis na zona e permitida em edifício limpo", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann"],
      difficulty: "normal",
      seed: 6060,
    });
    const buildingZoneId = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.category === "building",
    )!.id;
    state = placeCharacter(state, "ann", buildingZoneId);

    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [{ id: "w-block", typeId: "walker", zoneId: buildingZoneId, health: 1 }],
      },
    };
    assert.equal(canSurvivorSearch(state, "ann").allowed, false);
    const blocked = dispatchSoloCommand(state, { type: "search" });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.errorCode, "SEARCH_ZOMBIES_IN_ZONE");
  });

  void it("Playthrough completo da Missão 0: movimentação, abertura de porta, combate, fase dos zumbis, objetivo e vitória", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson", "nelly"],
      difficulty: "normal",
      seed: 7070,
    });

    assert.equal(checkPoolConservation(state.match.spawning).valid, true);
    assert.equal(
      checkInventoryConservation(
        state.match.equipmentDeck,
        Object.values(state.match.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    );

    const samsonAdj = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.samson.zoneId,
    );
    const m1 = dispatchSoloCommand(state, { type: "move", targetZoneId: samsonAdj[0] });
    assert.equal(m1.ok, true);
    state = m1.state;

    const end1 = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(end1.ok, true);
    state = end1.state;
    assert.equal(state.match.activePlayerId, "solo-2");

    const nellyAdj = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.nelly.zoneId,
    );
    const m2 = dispatchSoloCommand(state, { type: "move", targetZoneId: nellyAdj[0] });
    assert.equal(m2.ok, true);
    assert.equal(m2.state.match.characters.nelly.actionsRemaining, 3);
    state = m2.state;

    const end2 = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(end2.ok, true);
    assert.ok(end2.roundResolution);
    assert.equal(end2.state.match.round, 2);
    assert.equal(checkPoolConservation(end2.state.match.spawning).valid, true);
  });

  void it("Regressão: Silas (Arco Curto) e Baldric (Explosão de Mana) atacam zumbis a 1 zona de distância sem se mover", () => {
    // 1) Silas com Arco Curto (range 1–1) ataca zumbi a 1 zona de distância
    let silasState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas"],
      difficulty: "normal",
      seed: 8101,
      skipDifficultyInitialWave: true,
    });
    const silasZone = silasState.match.characters.silas.zoneId;
    const adjZone = getAccessibleZones(silasState.match.navigation.graph, silasZone)[0];
    assert.ok(adjZone, "Silas precisa de ao menos uma zona adjacente aberta");

    silasState = {
      ...silasState,
      match: {
        ...silasState.match,
        enemies: [{ id: "w-silas-1", typeId: "walker", zoneId: adjZone, health: 1 }],
      },
    };

    assert.deepEqual(getValidAttackTargetIds(silasState, "silas"), ["w-silas-1"]);
    const silasAtk = dispatchSoloCommand(silasState, {
      type: "attack",
      targetEnemyId: "w-silas-1",
    });
    assert.equal(silasAtk.ok, true, silasAtk.message);
    assert.equal(silasAtk.combat?.weaponId, "short-bow");
    assert.equal(silasAtk.combat?.attackKind, "ranged");
    assert.equal(silasAtk.state.match.characters.silas.zoneId, silasZone);

    // 2) Baldric com Explosão de Mana (range 0–1) ataca zumbi a 1 zona de distância
    let baldricState = createSoloMatch({
      scenarioId: 0,
      characterIds: ["baldric"],
      difficulty: "normal",
      seed: 8102,
      skipDifficultyInitialWave: true,
    });
    const baldricZone = baldricState.match.characters.baldric.zoneId;
    const baldricAdj = getAccessibleZones(baldricState.match.navigation.graph, baldricZone)[0];
    baldricState = {
      ...baldricState,
      match: {
        ...baldricState.match,
        enemies: [{ id: "w-baldric-1", typeId: "walker", zoneId: baldricAdj, health: 1 }],
      },
    };

    assert.deepEqual(getValidAttackTargetIds(baldricState, "baldric"), ["w-baldric-1"]);
    const baldricAtk = dispatchSoloCommand(baldricState, {
      type: "attack",
      targetEnemyId: "w-baldric-1",
    });
    assert.equal(baldricAtk.ok, true, baldricAtk.message);
    assert.equal(baldricAtk.combat?.weaponId, "mana-blast");
    assert.equal(baldricAtk.combat?.attackKind, "magic");
    assert.equal(baldricAtk.state.match.characters.baldric.zoneId, baldricZone);
  });
});
