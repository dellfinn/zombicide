import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGraph, hasLineOfSight } from "../../navigation/index.ts";
import { createSoloMatch, dispatchSoloCommand } from "../index.ts";

void describe("Zombicide: Black Plague — Suíte E2E (Grupos 1 a 2)", () => {
  void it("E2E 1: Setup cooperativo + rotação de First Player + ordem livre de ativação + 7 sobreviventes", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["ann", "baldric", "clovis", "nelly", "samson", "silas", "extra-7"],
      seed: 1001,
      skipDifficultyInitialWave: true,
      startingEquipmentAssignment: {
        ann: ["short-sword"],
        baldric: ["mana-blast"],
        clovis: ["short-sword"],
        nelly: ["short-sword"],
        samson: ["hammer"],
        silas: ["short-bow"],
      },
    });

    // 7 sobreviventes escalam o número de tokens de spawn (p. 6)
    assert.equal(state.match.participants.length, 7);
    assert.ok(state.spawnTokens.length >= 2);
    assert.equal(state.firstPlayerIndex, 0);
    assert.equal(state.match.activePlayerId, "solo-1");

    // Ordem livre de ativação: pula direto para Silas (solo-6) antes de Ann
    const pickSilas = dispatchSoloCommand(state, {
      type: "select_active_survivor",
      characterId: "silas",
    });
    assert.equal(pickSilas.ok, true);
    assert.equal(pickSilas.state.match.activePlayerId, "solo-6");
    state = pickSilas.state;

    // Conclui todos os 7 turnos da Rodada 1
    for (let i = 0; i < 7; i += 1) {
      const endRes = dispatchSoloCommand(state, { type: "end_turn" });
      assert.equal(endRes.ok, true);
      state = endRes.state;
    }

    // Rodada 2: First Player Token rotacionou em sentido horário para solo-2 (Baldric)
    assert.equal(state.match.round, 2);
    assert.equal(state.firstPlayerIndex, 1);
    assert.equal(state.match.activePlayerId, "solo-2");
    assert.equal(state.lastRoundResolution?.nextFirstPlayerId, "solo-2");
  });

  void it("E2E 2: LoS ortogonal/prédio (1 zona)/vault + movimento multi-zona parando imediatamente em zona com zumbi", () => {
    const graph = createGraph({
      zones: [
        { id: "S1", tileId: "t1", category: "street" },
        { id: "S2", tileId: "t1", category: "street" },
        { id: "S3", tileId: "t1", category: "street" },
        { id: "B1", tileId: "t1", category: "building" },
        { id: "B2", tileId: "t1", category: "building" },
        { id: "V1", tileId: "t1", category: "vault" },
      ],
      connections: [
        {
          id: "c1",
          from: "S1",
          to: "S2",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "east",
        },
        {
          id: "c2",
          from: "S2",
          to: "S3",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "east",
        },
        {
          id: "c3",
          from: "S1",
          to: "B1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "south",
        },
        {
          id: "c4",
          from: "B1",
          to: "B2",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "east",
        },
        {
          id: "c5",
          from: "B2",
          to: "V1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "east",
        },
      ],
    });

    // Ortogonal na rua alcança S1 -> S3; dentro de prédio limitado a 1 zona (S1 -> B1 ok, S1 -> B2 bloqueado); Vault bloqueia LoS
    assert.equal(hasLineOfSight(graph, "S1", "S3"), true);
    assert.equal(hasLineOfSight(graph, "S1", "B1"), true);
    assert.equal(hasLineOfSight(graph, "S1", "B2"), false);
    assert.equal(hasLineOfSight(graph, "B2", "V1"), false);

    // Movimento multi-zona em solo.ts: zumbi em S2 faz o sobrevivente parar em S2 ao tentar S1 -> S2 -> S3
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis"],
      seed: 1002,
      skipDifficultyInitialWave: true,
    });
    state = {
      ...state,
      match: {
        ...state.match,
        navigation: {
          ...state.match.navigation,
          graph,
          entities: {
            ...state.match.navigation.entities,
            clovis: { ...state.match.navigation.entities.clovis, zoneId: "S1" },
          },
        },
        characters: {
          ...state.match.characters,
          clovis: { ...state.match.characters.clovis, zoneId: "S1" },
        },
        enemies: [{ id: "w-stop", typeId: "walker", zoneId: "S2", health: 1 }],
      },
    };

    const moveRes = dispatchSoloCommand(state, {
      type: "move",
      targetZoneId: "S3",
      pathZoneIds: ["S2", "S3"],
    });
    assert.equal(moveRes.ok, true);
    assert.equal(
      moveRes.state.match.characters.clovis.zoneId,
      "S2",
      "Deve parar imediatamente ao entrar em zona com zumbi",
    );
  });
});
