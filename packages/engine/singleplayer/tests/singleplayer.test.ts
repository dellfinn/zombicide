import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkInventoryConservation } from "../../inventory/index.ts";
import { getAccessibleZones } from "../../navigation/index.ts";
import { checkPoolConservation } from "../../spawning/index.ts";
import {
  createSoloMatch,
  deserializeSoloMatch,
  dispatchSoloCommand,
  serializeSoloMatch,
} from "../index.ts";

void describe("Single Player Engine (@vigilia/engine/singleplayer)", () => {
  void it("cria partida solo com 1 sobrevivente, onda inicial e conservação de cartas e miniaturas", () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 1234,
    });

    assert.equal(solo.mode, "singleplayer");
    assert.equal(solo.difficulty, "normal");
    assert.equal(solo.match.participants.length, 1);
    assert.equal(solo.match.participants[0].characterId, "clovis");
    assert.equal(solo.match.revision, 0);
    assert.ok(solo.match.enemies.length > 0, "Deve spawnar onda inicial de inimigos");

    const poolCheck = checkPoolConservation(solo.match.spawning);
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(" | "));

    const cardCheck = checkInventoryConservation(
      solo.match.equipmentDeck,
      Object.values(solo.match.inventories),
      solo.match.conservation.expectedEquipmentCards,
    );
    assert.equal(cardCheck.valid, true);
  });

  void it("rejeita sobreviventes duplicados e suporta 7+ sobreviventes com escala oficial de spawn", () => {
    assert.throws(() =>
      createSoloMatch({
        scenarioId: 1,
        characterIds: ["clovis", "clovis"],
      }),
    );
    const seven = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis", "nelly", "baldric", "ann", "samson", "silas", "extra-7"],
      seed: 7007,
    });
    assert.equal(seven.match.participants.length, 7);
    assert.equal(seven.match.spawnScalingRule.additionalSpawnTokens, 1);
    assert.equal(seven.match.spawnScalingRule.necromancerEscapeSpawnLimit, 7);
  });

  void it("suporta 1 a 6 sobreviventes e alterna turnos deterministicamente até a fase da horda", () => {
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis", "nelly"],
      difficulty: "veteran",
      seed: 777,
    });

    const initialEnemies = state.match.enemies.length;
    assert.ok(initialEnemies >= 2, "Veterano deve iniciar com caminhantes e corredor");
    assert.equal(state.match.activePlayerId, "solo-1");

    // Encerra turno do sobrevivente 1 -> passa para sobrevivente 2 na mesma rodada
    const turn1 = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(turn1.ok, true);
    assert.equal(turn1.state.match.revision, 1);
    assert.equal(turn1.state.match.round, 1);
    assert.equal(turn1.state.match.activePlayerId, "solo-2");
    assert.equal(turn1.roundResolution, undefined);

    // Encerra turno do sobrevivente 2 -> ativa horda, spawna reforços, rotaciona First Player e avança para rodada 2
    const turn2 = dispatchSoloCommand(turn1.state, { type: "end_turn" });
    assert.equal(turn2.ok, true);
    assert.equal(turn2.state.match.revision, 2);
    assert.equal(turn2.state.match.round, 2);
    assert.equal(turn2.state.match.activePlayerId, "solo-2");
    assert.equal(turn2.state.firstPlayerIndex, 1);
    assert.ok(turn2.roundResolution);
    assert.equal(turn2.roundResolution.roundCompleted, 1);
    assert.equal(turn2.roundResolution.nextRound, 2);
    assert.equal(turn2.state.stats.roundsCompleted, 1);

    const poolCheck = checkPoolConservation(turn2.state.match.spawning);
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(" | "));
  });

  void it("preserva conservação de cartas em busca dentro de edifício, equipar, desequipar e descartar", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["nelly"],
      difficulty: "normal",
      seed: 55,
    });

    // Na rua, busca deve ser rejeitada conforme manual oficial do Black Plague
    const streetSearch = dispatchSoloCommand(state, { type: "search", preferSlot: "backpack" });
    assert.equal(streetSearch.ok, false);
    assert.equal(streetSearch.errorCode, "SEARCH_NOT_IN_BUILDING");
    assert.equal(streetSearch.state.match.revision, 0);

    // Posiciona Nelly em uma zona interna de edifício sem zumbis
    const buildingZoneId = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.category === "building" && !state.match.enemies.some((e) => e.zoneId === z.id),
    )!.id;
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          nelly: { ...state.match.characters.nelly, zoneId: buildingZoneId },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            nelly: { ...state.match.navigation.entities.nelly, zoneId: buildingZoneId },
          },
        },
      },
    };

    const searchRes = dispatchSoloCommand(state, { type: "search", preferSlot: "backpack" });
    assert.equal(searchRes.ok, true);
    assert.equal(searchRes.state.match.revision, 1);
    assert.equal(searchRes.state.stats.searchesPerformed, 1);
    assert.equal(searchRes.state.match.characters.nelly.actionsRemaining, 2);
    state = searchRes.state;

    // Segunda busca no mesmo turno deve ser rejeitada
    const secondSearch = dispatchSoloCommand(state, { type: "search", preferSlot: "backpack" });
    assert.equal(secondSearch.ok, false);
    assert.equal(secondSearch.errorCode, "SEARCH_ALREADY_USED");

    const cardCheckAfterSearch = checkInventoryConservation(
      state.match.equipmentDeck,
      Object.values(state.match.inventories),
      state.match.conservation.expectedEquipmentCards,
    );
    assert.equal(cardCheckAfterSearch.valid, true);

    const drawnCard = state.match.inventories.nelly.backpack[0];
    assert.notEqual(drawnCard, undefined, "Carta encontrada deve entrar na mochila");

    const discardRes = dispatchSoloCommand(state, {
      type: "discard",
      instanceId: drawnCard.instanceId,
    });
    assert.equal(discardRes.ok, true);
    assert.equal(discardRes.state.match.revision, 2);

    const cardCheckAfterDiscard = checkInventoryConservation(
      discardRes.state.match.equipmentDeck,
      Object.values(discardRes.state.match.inventories),
      discardRes.state.match.conservation.expectedEquipmentCards,
    );
    assert.equal(cardCheckAfterDiscard.valid, true);
  });

  void it("movimento respeita grafo e ações restantes, sem mutar revisão em comando rejeitado", () => {
    const state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 42,
    });

    const accessible = getAccessibleZones(
      state.match.navigation.graph,
      state.match.navigation.entities.clovis.zoneId,
    );
    assert.ok(accessible.length > 0, "Deve haver ao menos uma zona adjacente acessível");

    const moveRes = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: accessible[0],
    });
    assert.equal(moveRes.ok, true);
    assert.equal(moveRes.state.match.revision, 1);
    assert.equal(moveRes.state.match.navigation.entities.clovis.zoneId, accessible[0]);
    assert.equal(moveRes.state.match.characters.clovis.actionsRemaining, 2);

    // Movimento para zona inexistente falha sem alterar revisão
    const badMove = dispatchSoloCommand(moveRes.state, {
      type: "move",
      targetZoneId: "zona-inexistente",
    });
    assert.equal(badMove.ok, false);
    assert.equal(badMove.state.match.revision, 1);
  });

  void it("ataque fora de alcance não consome RNG nem ações; ataque em alcance resolve e conserva miniaturas", () => {
    const state = createSoloMatch({
      scenarioId: 4,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 999,
    });

    // Clovis tem espada curta (alcance 0); inimigos iniciais nascem nas zonas de spawn
    const farEnemy = state.match.enemies.find(
      (e) => e.zoneId !== state.match.navigation.entities.clovis.zoneId,
    );
    if (farEnemy) {
      const outOfRange = dispatchSoloCommand(state, {
        type: "attack",
        targetEnemyId: farEnemy.id,
      });
      assert.equal(outOfRange.ok, false);
      assert.equal(outOfRange.state.rngCallsConsumed, 0);
      assert.equal(outOfRange.state.match.revision, 0);
      assert.equal(outOfRange.state.match.characters.clovis.actionsRemaining, 3);
    }

    // Coloca um inimigo na mesma zona do sobrevivente para testar combate válido
    const attackerZone = state.match.navigation.entities.clovis.zoneId;
    const enemyInZone = {
      ...state.match.enemies[0],
      zoneId: attackerZone,
    };
    const closeState = {
      ...state,
      match: {
        ...state.match,
        enemies: [enemyInZone, ...state.match.enemies.slice(1)],
      },
    };

    const attackRes = dispatchSoloCommand(closeState, {
      type: "attack",
      targetEnemyId: enemyInZone.id,
    });
    assert.equal(attackRes.ok, true);
    assert.ok(attackRes.combat);
    assert.ok(attackRes.state.rngCallsConsumed > 0);
    assert.equal(attackRes.state.match.revision, 1);
    assert.equal(attackRes.state.match.characters.clovis.actionsRemaining, 2);

    const poolCheck = checkPoolConservation(attackRes.state.match.spawning);
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(" | "));
  });

  void it("bloqueia comandos após vitória ou derrota sem alterar revisão", () => {
    const state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["clovis"],
      difficulty: "normal",
      seed: 101,
    });

    const endedState = {
      ...state,
      match: {
        ...state.match,
        mission: {
          ...state.match.mission,
          status: "victory" as const,
          outcomeReason: "Teste de vitória.",
        },
      },
    };

    const res = dispatchSoloCommand(endedState, { type: "end_turn" });
    assert.equal(res.ok, false);
    assert.equal(res.errorCode, "MATCH_ALREADY_ENDED");
    assert.equal(res.state.match.revision, endedState.match.revision);
  });

  void it("serializa e desserializa partida solo de forma determinística e rejeita payload inválido", () => {
    const solo = createSoloMatch({
      scenarioId: 2,
      characterIds: ["clovis", "baldric", "silas"],
      difficulty: "nightmare",
      seed: 31415,
    });
    const accessible = getAccessibleZones(
      solo.match.navigation.graph,
      solo.match.navigation.entities.clovis.zoneId,
    );
    const afterMove = dispatchSoloCommand(solo, { type: "move", targetZoneId: accessible[0] });
    assert.equal(afterMove.ok, true);

    const json = serializeSoloMatch(afterMove.state, "2026-12-18T12:00:00.000Z");
    const restored = deserializeSoloMatch(json);

    assert.deepEqual(restored, afterMove.state);
    assert.throws(() => deserializeSoloMatch("{invalid"));
    assert.throws(() => deserializeSoloMatch(JSON.stringify({ schemaVersion: 99, state: {} })));
  });
});
