import { assembleBoardGraph } from "../board/index.ts";
import { createPressureState } from "../characters/index.ts";
import { createEquipmentDeck } from "../equipment/index.ts";
import { checkInventoryConservation } from "../inventory/index.ts";
import { createMissionState } from "../missions/index.ts";
import { compareIds, createNavigationState } from "../navigation/index.ts";
import { createSeededRandom } from "../random/index.ts";
import { checkPoolConservation, createSpawnState } from "../spawning/index.ts";
import { getScenarioSpec } from "./catalog.ts";
import {
  computeSpawnScalingRule,
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ENEMY_DEFINITIONS,
  DEFAULT_EQUIPMENT_ENTRIES,
  distributeStartingEquipment,
} from "./defaults.ts";
import { buildCompleteDeckEntries } from "./internal/deckBuilder.ts";
import {
  buildValidatedMissionDefinition,
  computeInitialRevealedZones,
  initializeParticipantEntities,
  validateScenarioGraphAndZones,
} from "./internal/matchSetup.ts";
import { resolveParticipants } from "./internal/participants.ts";
import { attachVaultsAndColoredDoors } from "./internal/vaultsAndDoors.ts";
import { TILE_DEFINITIONS } from "./tiles.ts";
import type { CreatePlayableMatchInput, PlayableMatchState } from "./types.ts";

/**
 * Fábrica pura e determinística de partida jogável.
 * Monta o tabuleiro modular, acopla Vaults e portas coloridas, valida grafo e missão,
 * distribui personagens e equipamentos iniciais (cooperativo ou determinístico) com suporte a 1..9+ sobreviventes,
 * embaralha o baralho de equipamentos uma única vez e inicializa as reservas de miniaturas.
 */
export function createPlayableMatch(input: CreatePlayableMatchInput): PlayableMatchState {
  if (!Number.isInteger(input.seed)) {
    throw new TypeError(`Seed inválida para criação de partida: ${String(input.seed)}.`);
  }

  const spec = getScenarioSpec(input.scenarioId);
  const assembled = assembleBoardGraph(
    input.tileDefinitions ?? TILE_DEFINITIONS,
    spec.board.placements,
  );
  if (assembled.mismatches.length > 0) {
    const details = assembled.mismatches.map((m) => m.reason).join(" | ");
    throw new Error(
      `Cenário "${spec.id}" apresentou ${assembled.mismatches.length} mismatch(es) de borda: ${details}`,
    );
  }

  const { graph, resolvedColoredDoors } = attachVaultsAndColoredDoors(
    assembled.graph,
    spec.vaults,
    spec.coloredDoors,
  );
  validateScenarioGraphAndZones(graph, spec);

  const { participants, definitionsById } = resolveParticipants(
    input,
    input.characterCatalog ?? DEFAULT_CHARACTER_CATALOG,
  );
  const spawnScalingRule = computeSpawnScalingRule(participants.length);
  const missionDefinition = buildValidatedMissionDefinition(
    spec,
    graph,
    resolvedColoredDoors,
    spawnScalingRule,
  );

  const survivorIds = participants.map((p) => p.characterId);
  const startingDistribution = distributeStartingEquipment(
    survivorIds,
    input.startingEquipmentAssignment,
  );

  const rng = input.random ?? createSeededRandom(input.seed);
  const deckEntries = buildCompleteDeckEntries(
    input.equipmentEntries ?? DEFAULT_EQUIPMENT_ENTRIES,
    definitionsById,
    startingDistribution.assignments,
    input.equipmentEntries ? [] : spec.excludeDeckCardIds,
  );
  const equipmentDeck = createEquipmentDeck(deckEntries, rng);

  const { characters, inventories, navEntities, totalStartingItems } =
    initializeParticipantEntities({
      participants,
      definitionsById,
      startZoneId: spec.startZoneId,
      assignments: startingDistribution.assignments,
      equipmentDeck,
    });

  const expectedEquipmentCards = equipmentDeck.drawPile.length + totalStartingItems;
  const cardConservation = checkInventoryConservation(
    equipmentDeck,
    Object.values(inventories),
    expectedEquipmentCards,
  );
  if (!cardConservation.valid) {
    throw new Error(
      `Falha de conservação de cartas na criação da partida (encontradas=${cardConservation.totalFound}, esperadas=${expectedEquipmentCards}, duplicadas=${cardConservation.duplicateInstanceIds.join(",")}).`,
    );
  }

  const activePlayerId = participants[0].playerId;
  const navigation = createNavigationState({ graph, entities: navEntities, activePlayerId });
  const baseMission = createMissionState(missionDefinition, survivorIds);
  const mission =
    spawnScalingRule.additionalSpawnTokens > 0
      ? {
          ...baseMission,
          activeSpawnTokenCount:
            (baseMission.activeSpawnTokenCount ?? spec.spawnZones.length) +
            spawnScalingRule.additionalSpawnTokens,
        }
      : baseMission;

  const spawning = createSpawnState(spec.initialResources);
  const poolCheck = checkPoolConservation(spawning);
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas: ${poolCheck.violations.join(" | ")}`);
  }

  const doorIds = Object.keys(graph.doors);
  Array.prototype.sort.call(doorIds, compareIds);
  const trimmedMatchId = input.matchId?.trim();
  const matchId =
    trimmedMatchId !== undefined && trimmedMatchId !== ""
      ? trimmedMatchId
      : `${spec.id}-seed-${input.seed}`;

  return {
    matchId,
    scenarioNumber: spec.number,
    scenarioId: spec.id,
    seed: input.seed,
    revision: 0,
    phase: "player_turn",
    round: mission.round,
    activePlayerId,
    turnOrder: participants.map((p) => p.playerId),
    board: {
      cols: spec.board.cols,
      rows: spec.board.rows,
      tileFaces: [...spec.tileFaces],
      placements: spec.board.placements.map((p) => ({ ...p })),
      zonesLayout: assembled.zonesLayout,
      crossTileConnectionsCount: assembled.crossTileConnectionsCount,
      mismatches: assembled.mismatches,
    },
    navigation,
    missionDefinition,
    mission,
    pressure: createPressureState(spec.id),
    participants,
    characterDefinitions: definitionsById,
    characters,
    inventories,
    equipmentDeck,
    spawnZones: [...spec.spawnZones],
    spawnScalingRule,
    beaconZones: [...spec.beaconZones],
    exitZoneId: spec.exitZoneId,
    doorIds,
    enemyDefinitions: structuredClone(DEFAULT_ENEMY_DEFINITIONS),
    spawning,
    enemies: [],
    conservation: {
      expectedEquipmentCards,
      expectedMiniaturesByType: { ...spec.initialResources },
    },
    noiseByZone: {},
    revealedZones: computeInitialRevealedZones(graph, spec.startZoneId),
    completedTurnPlayerIds: [],
    searchedThisTurnByChar: {},
    freeMoveUsedByChar: {},
  };
}
