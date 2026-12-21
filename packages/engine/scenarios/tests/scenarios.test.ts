/* oxlint-disable max-lines -- Suíte de integração dos 11 cenários oficiais do catálogo */
import test from "node:test";
import assert from "node:assert/strict";
import { assembleBoardGraph } from "../../board/index.ts";
import { checkInventoryConservation, searchItem } from "../../inventory/index.ts";
import {
  createScenario1BeaconExit,
  createScenario2CartEscort,
  createScenario3HoldTwoBeacons,
  validateMissionDefinition,
} from "../../missions/index.ts";
import { findShortestPath, getZone, validateGraph } from "../../navigation/index.ts";
import { checkPoolConservation, resolveSpawn } from "../../spawning/index.ts";
import { projectBoardView, projectCharacterSheet } from "../../view/index.ts";
import {
  createPlayableMatch,
  getScenarioSpec,
  listScenarioSummaries,
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
  type ScenarioNumber,
} from "../index.ts";

const EXPECTED_FACES_BY_SCENARIO: Readonly<Record<ScenarioNumber, readonly string[]>> = {
  0: ["4V", "9R"],
  1: ["1V", "2R", "8V", "9V"],
  2: ["4V", "5R", "7V", "8R"],
  3: ["1R", "2R", "3V", "4V", "5R", "9V"],
  4: ["1R", "2R", "3R", "5R", "6R", "8R"],
  5: ["4R", "5R", "6R", "7R", "8R", "9R"],
  6: ["2R", "3R", "5R", "6R", "8R", "9V"],
  7: ["1R", "2R", "3V", "4R", "5V", "6V"],
  8: ["1V", "2R", "4R", "5R", "8R", "9V"],
  9: ["1V", "2R", "6V", "7R", "8V", "9R"],
  10: ["1V", "2R", "3R", "4V", "5R", "6R", "7R", "8V", "9V"],
};

void test("Catálogo contém cenários 0–10 com peças da tabela oficial, 0 mismatches, grafo e missão válidos", () => {
  assert.equal(SCENARIO_CATALOG.length, 11);
  const summaries = listScenarioSummaries();
  assert.equal(summaries.length, 11);

  for (const spec of SCENARIO_CATALOG) {
    assert.deepEqual(spec.tileFaces, EXPECTED_FACES_BY_SCENARIO[spec.number]);
    assert.equal(spec.board.placements.length, spec.tileFaces.length);

    const assembled = assembleBoardGraph(TILE_DEFINITIONS, spec.board.placements);
    assert.equal(
      assembled.mismatches.length,
      0,
      `Cenário ${spec.number} (${spec.id}) apresentou mismatches: ${assembled.mismatches.map((m) => m.reason).join("; ")}`,
    );
    assert.ok(assembled.crossTileConnectionsCount > 0);

    const graphValidation = validateGraph(assembled.graph);
    assert.equal(
      graphValidation.valid,
      true,
      `Grafo inválido no cenário ${spec.id}: ${graphValidation.issues.map((i) => i.message).join("; ")}`,
    );

    const match = createPlayableMatch({
      scenarioId: spec.number,
      seed: 2026 + spec.number,
      participants: [
        { playerId: "player-a", characterId: "clovis" },
        { playerId: "player-b", characterId: "nelly" },
      ],
    });

    const missionValidation = validateMissionDefinition(match.missionDefinition);
    assert.equal(
      missionValidation.valid,
      true,
      `Missão inválida no cenário ${spec.id}: ${missionValidation.issues.join("; ")}`,
    );
    assert.equal(match.board.mismatches.length, 0);
    assert.ok(match.doorIds.length > 0);

    for (const spawnZone of match.spawnZones) {
      assert.ok(getZone(match.navigation.graph, spawnZone));
      const path = findShortestPath(
        match.navigation.graph,
        match.missionDefinition.startZoneId,
        spawnZone,
        { allowClosedDoors: true },
      );
      assert.equal(path.reachable, true, `Spawn ${spawnZone} inacessível em ${spec.id}`);
    }
  }
});

void test("Cenários 1, 2 e 3 preservam IDs e níveis oficiais enquanto aplicam regras oficiais das Quests", () => {
  const s1Base = createScenario1BeaconExit();
  const s2Base = createScenario2CartEscort();
  const s3Base = createScenario3HoldTwoBeacons();

  const s1 = getScenarioSpec(1);
  assert.equal(s1.id, s1Base.id);
  assert.equal(s1.level, s1Base.level);
  assert.equal(s1.officialQuest.kind, "official_quest");
  assert.equal(s1.officialQuest.questNumber, 1);

  const s2 = getScenarioSpec("scenario-2-cart-escort");
  assert.equal(s2.id, s2Base.id);
  assert.equal(s2.level, 1); // Quest 2 (The Black Book) é oficialmente Easy
  assert.equal(s2.officialQuest.kind, "official_quest");
  assert.equal(s2.officialQuest.questNumber, 2);
  assert.equal(s2.officialQuest.difficulty, "easy");

  const s3 = getScenarioSpec(3);
  assert.equal(s3.id, s3Base.id);
  assert.equal(s3.level, 2); // Quest 3 (The Shepherds) é oficialmente Medium
  assert.equal(s3.officialQuest.kind, "official_quest");
  assert.equal(s3.officialQuest.questNumber, 3);
  assert.equal(s3.officialQuest.difficulty, "medium");
});

void test("createPlayableMatch é 100% determinístico com a mesma seed e serializável em JSON", () => {
  const input = {
    scenarioId: 4 as const,
    seed: 424242,
    participants: [
      { playerId: "session-1", characterId: "clovis", displayName: "Ana" },
      { playerId: "session-2", characterId: "ann", displayName: "Bruno" },
      { playerId: "session-3", displayName: "Clara" },
    ],
  };

  const first = createPlayableMatch(input);
  const second = createPlayableMatch(input);
  assert.deepEqual(first, second);

  // Serialização JSON pura sem perda de estrutura
  const roundTripped: unknown = JSON.parse(JSON.stringify(first));
  assert.deepEqual(roundTripped, first);

  // Seed diferente altera ordem do baralho mantendo o mesmo conjunto de cartas
  const differentSeed = createPlayableMatch({ ...input, seed: 999999 });
  const firstOrder = first.equipmentDeck.drawPile.map((c) => c.instanceId);
  const otherOrder = differentSeed.equipmentDeck.drawPile.map((c) => c.instanceId);
  assert.notDeepEqual(firstOrder, otherOrder);
  const sortedFirst = [...firstOrder];
  const sortedOther = [...otherOrder];
  Array.prototype.sort.call(sortedFirst);
  Array.prototype.sort.call(sortedOther);
  assert.deepEqual(sortedFirst, sortedOther);

  // Separação estrita entre playerId e characterId
  assert.equal(first.participants[0].playerId, "session-1");
  assert.equal(first.participants[0].characterId, "clovis");
  assert.equal(first.characters["clovis"].controllerId, "session-1");
  assert.equal(first.navigation.entities["clovis"].controllerId, "session-1");
  assert.equal(first.participants[2].playerId, "session-3");
  assert.equal(first.participants[2].characterId, "nelly");
});

void test("Conservação exata de cartas e reservas de inimigos por tipo na criação e após mutações", () => {
  for (const spec of SCENARIO_CATALOG) {
    const match = createPlayableMatch({
      scenarioId: spec.id,
      seed: 1337,
      participants: [
        { playerId: "p1", characterId: "baldric" },
        { playerId: "p2", characterId: "silas" },
      ],
    });

    // 1. Conservação inicial de cartas
    const cardCheck = checkInventoryConservation(
      match.equipmentDeck,
      Object.values(match.inventories),
      match.conservation.expectedEquipmentCards,
    );
    assert.equal(cardCheck.valid, true);
    assert.deepEqual(cardCheck.duplicateInstanceIds, []);

    // 2. Busca de carta preserva conservação exata
    const searched = searchItem(match.equipmentDeck, match.inventories["baldric"]);
    assert.equal(searched.ok, true);
    const afterSearchCheck = checkInventoryConservation(
      searched.deck,
      [searched.inventory, match.inventories["silas"]],
      match.conservation.expectedEquipmentCards,
    );
    assert.equal(afterSearchCheck.valid, true);

    // 3. Conservação inicial de miniaturas por tipo
    const poolCheck = checkPoolConservation(match.spawning);
    assert.equal(poolCheck.valid, true);
    for (const [typeId, expectedCount] of Object.entries(
      match.conservation.expectedMiniaturesByType,
    )) {
      assert.equal(match.spawning.pools[typeId]?.initialTotal, expectedCount);
      assert.equal(match.spawning.pools[typeId]?.available, expectedCount);
      assert.equal(match.spawning.pools[typeId]?.onBoard, 0);
    }

    // 4. Spawn de inimigos preserva conservação exata
    const spawnZone = match.spawnZones[0];
    const spawned = resolveSpawn(match.spawning, {
      typeId: "walker",
      zoneId: spawnZone,
      count: 2,
    });
    assert.equal(spawned.ok, true);
    assert.equal(spawned.spawnedCount, 2);
    assert.equal(checkPoolConservation(spawned.state).valid, true);
  }
});

void test("Saídas de createPlayableMatch são diretamente compatíveis com projectBoardView e projectCharacterSheet", () => {
  const match = createPlayableMatch({
    scenarioId: 1,
    seed: 77,
    participants: [
      { playerId: "p1", characterId: "clovis" },
      { playerId: "p2", characterId: "nelly" },
    ],
  });

  const boardView = projectBoardView({
    navigation: match.navigation,
    activeEntityId: "clovis",
    selectedZoneId: match.missionDefinition.startZoneId,
    mission: match.mission,
    enemies: match.enemies,
  });

  assert.equal(boardView.zones.length, Object.keys(match.navigation.graph.zones).length);
  assert.ok(boardView.selectedZone);
  assert.equal(boardView.selectedZone.zoneId, match.missionDefinition.startZoneId);
  assert.equal(boardView.selectedZone.isLit, true);
  assert.equal(boardView.selectedZone.isCrowded, true);
  assert.equal(boardView.selectedZone.crowdBadge, "2 peças");
  assert.ok(boardView.accessibleDestinationIds.length > 0);
  assert.equal(boardView.totalMiniaturesOnBoard, 2);

  const sheetP1 = projectCharacterSheet({
    definition: match.characterDefinitions["clovis"],
    state: match.characters["clovis"],
    inventory: match.inventories["clovis"],
    itemDefinitions: match.equipmentDeck.definitions,
    activePlayerId: match.activePlayerId,
    hasAccessibleMoves: boardView.accessibleDestinationIds.length > 0,
    hasAllyInSameZone: true,
    canSearchDeck: match.equipmentDeck.drawPile.length > 0,
  });

  assert.equal(sheetP1.characterId, "clovis");
  assert.equal(sheetP1.controllerId, "p1");
  assert.equal(sheetP1.isActiveTurn, true);
  assert.ok(sheetP1.hands.length > 0);
  assert.equal(sheetP1.hands[0].name, "Espada Curta");
  assert.ok(sheetP1.unlockedSkills.length > 0);

  const sheetP2 = projectCharacterSheet({
    definition: match.characterDefinitions["nelly"],
    state: match.characters["nelly"],
    inventory: match.inventories["nelly"],
    itemDefinitions: match.equipmentDeck.definitions,
    activePlayerId: match.activePlayerId,
  });
  assert.equal(sheetP2.isActiveTurn, false);
  assert.equal(sheetP2.actions.find((a) => a.action === "move")?.enabled, false);
});

void test("Valida erros de entrada para cenário inexistente, participantes vazios ou duplicados", () => {
  assert.throws(() => Reflect.apply(getScenarioSpec, undefined, [99]), /Cenário não encontrado/);
  assert.throws(
    () =>
      createPlayableMatch({
        scenarioId: 0,
        seed: 1,
        participants: [],
      }),
    /ao menos um participante/,
  );
  assert.throws(
    () =>
      createPlayableMatch({
        scenarioId: 0,
        seed: 1,
        participants: [
          { playerId: "p1", characterId: "clovis" },
          { playerId: "p1", characterId: "nelly" },
        ],
      }),
    /playerId duplicado/,
  );
  assert.throws(
    () =>
      createPlayableMatch({
        scenarioId: 0,
        seed: 1,
        participants: [
          { playerId: "p1", characterId: "clovis" },
          { playerId: "p2", characterId: "clovis" },
        ],
      }),
    /Personagem duplicado/,
  );
});
