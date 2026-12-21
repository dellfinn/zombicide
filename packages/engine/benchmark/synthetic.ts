/* oxlint-disable max-lines-per-function -- Definição declarativa de peça sintética 3x3 para benchmark */
import { assembleBoardGraph, type PlacedTile, type TileDefinition } from "../board/index.ts";
import type { EnemyState } from "../enemies/types.ts";
import {
  createEquipmentDeck,
  type EquipmentDeck,
  type ItemDefinition,
} from "../equipment/index.ts";
import {
  createNavigationState,
  type MovingEntity,
  type NavigationState,
} from "../navigation/index.ts";
import { projectBoardView } from "../view/index.ts";

export const SYNTHETIC_PIECES_COUNT = 71;
export const SYNTHETIC_EQUIPMENT_COUNT = 71;
export const SYNTHETIC_SPAWN_CARDS_COUNT = 54;
export const SYNTHETIC_TOTAL_CARDS_COUNT = SYNTHETIC_EQUIPMENT_COUNT + SYNTHETIC_SPAWN_CARDS_COUNT;

export interface SyntheticSpawnCard {
  readonly id: string;
  readonly code: string;
  readonly title: string;
}

export interface SyntheticStressDataset {
  readonly equipmentDeck: EquipmentDeck;
  readonly spawnCards: readonly SyntheticSpawnCard[];
  readonly totalCards: number;
  readonly navigation: NavigationState;
  readonly enemies: readonly EnemyState[];
  readonly totalPieces: number;
}

export interface ScenarioSwitchMetrics {
  readonly switches: number;
  readonly initialZoneCount: number;
  readonly finalZoneCount: number;
  readonly initialMiniatureCount: number;
  readonly finalMiniatureCount: number;
  readonly elapsedMs: number;
}

function createStandard3x3TileDef(): TileDefinition {
  return {
    id: "bench-tile",
    face: "B1",
    gridSize: 2,
    zones: [
      { localId: "nw", category: "street", x: 0, y: 0 },
      { localId: "ne", category: "building", x: 1, y: 0 },
      { localId: "sw", category: "street", x: 0, y: 1 },
      { localId: "se", category: "building", x: 1, y: 1 },
    ],
    connections: [
      {
        localId: "c1",
        fromLocalZoneId: "nw",
        toLocalZoneId: "ne",
        kind: "open",
        passage: "open",
        visibility: "clear",
        direction: "east",
      },
      {
        localId: "c2",
        fromLocalZoneId: "nw",
        toLocalZoneId: "sw",
        kind: "open",
        passage: "open",
        visibility: "clear",
        direction: "south",
      },
      {
        localId: "c3",
        fromLocalZoneId: "ne",
        toLocalZoneId: "se",
        kind: "open",
        passage: "open",
        visibility: "clear",
        direction: "south",
      },
      {
        localId: "c4",
        fromLocalZoneId: "sw",
        toLocalZoneId: "se",
        kind: "open",
        passage: "open",
        visibility: "clear",
        direction: "east",
      },
    ],
    edgeConnectors: [
      {
        localZoneId: "ne",
        edge: "east",
        slot: 0,
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
      {
        localZoneId: "nw",
        edge: "west",
        slot: 1,
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
      {
        localZoneId: "se",
        edge: "south",
        slot: 0,
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
      {
        localZoneId: "nw",
        edge: "north",
        slot: 0,
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
    ],
  };
}

function createSyntheticEquipmentDeck(): EquipmentDeck {
  const equipEntries = Array.from({ length: SYNTHETIC_EQUIPMENT_COUNT }, (_, idx) => {
    const code = `E${String(idx + 1).padStart(2, "0")}`;
    const definition: ItemDefinition = {
      id: code,
      name: `Equipamento Sintético ${code}`,
      category: idx % 4 === 0 ? "armor" : idx % 3 === 0 ? "utility" : "weapon",
      handsRequired: 1,
    };
    return { definition, copies: 1 };
  });
  return createEquipmentDeck(equipEntries);
}

function createSyntheticSpawnCards(): SyntheticSpawnCard[] {
  return Array.from({ length: SYNTHETIC_SPAWN_CARDS_COUNT }, (_, idx) => {
    const code = `Z${String(idx + 1).padStart(2, "0")}`;
    return { id: code, code, title: `Entrada Sintética ${code}` };
  });
}

function createSyntheticBoard() {
  const tileDef = createStandard3x3TileDef();
  const placements: PlacedTile[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      placements.push({
        tileInstanceId: `T${row * 3 + col + 1}`,
        tileDefId: tileDef.id,
        col,
        row,
        rotation: 0,
      });
    }
  }
  return assembleBoardGraph({ [tileDef.id]: tileDef }, placements);
}

/**
 * Gera massa sintética determinística de 71 peças (6 sobreviventes + 65 inimigos)
 * e 125 cartas (71 equipamentos E01–E71 + 54 entradas Z01–Z54) para estresse de C14.
 */
export function generateSyntheticStressDataset(): SyntheticStressDataset {
  const equipmentDeck = createSyntheticEquipmentDeck();
  const spawnCards = createSyntheticSpawnCards();
  const assembled = createSyntheticBoard();
  const zoneIds = Object.keys(assembled.graph.zones);

  const entities: MovingEntity[] = Array.from({ length: 6 }, (_, i) => ({
    id: `survivor-${i + 1}`,
    zoneId: zoneIds[i % zoneIds.length],
    actionsRemaining: 3,
    controllerId: `player-${(i % 4) + 1}`,
  }));

  const enemies: EnemyState[] = Array.from({ length: 65 }, (_, i) => ({
    id: `enemy-${String(i + 1).padStart(2, "0")}`,
    typeId:
      i < 35
        ? "walker"
        : i < 49
          ? "runner"
          : i < 63
            ? "fatty"
            : i === 63
              ? "abomination"
              : "necromancer",
    zoneId: zoneIds[(i + 6) % zoneIds.length],
    health: 1,
  }));

  const navigation = createNavigationState({
    graph: assembled.graph,
    activePlayerId: "player-1",
    entities,
  });

  return {
    equipmentDeck,
    spawnCards,
    totalCards: equipmentDeck.drawPile.length + spawnCards.length,
    navigation,
    enemies,
    totalPieces: entities.length + enemies.length,
  };
}

/**
 * Simula `switches` trocas consecutivas de cenário (padrão 10) e valida que as contagens
 * de zonas e miniaturas retornam exatamente aos valores iniciais sem acúmulo.
 */
export function runScenarioSwitchBenchmark(switches = 10): ScenarioSwitchMetrics {
  const start = performance.now();
  const initial = generateSyntheticStressDataset();
  const initialView = projectBoardView({
    navigation: initial.navigation,
    activeEntityId: "survivor-1",
    enemies: initial.enemies,
  });

  let lastView = initialView;
  for (let i = 0; i < switches; i++) {
    const next = generateSyntheticStressDataset();
    lastView = projectBoardView({
      navigation: next.navigation,
      activeEntityId: "survivor-1",
      enemies: next.enemies,
    });
  }

  return {
    switches,
    initialZoneCount: initialView.zones.length,
    finalZoneCount: lastView.zones.length,
    initialMiniatureCount: initialView.totalMiniaturesOnBoard,
    finalMiniatureCount: lastView.totalMiniaturesOnBoard,
    elapsedMs: Math.round((performance.now() - start) * 100) / 100,
  };
}
