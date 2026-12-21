import { assembleBoardGraph } from "../../../../../../packages/engine/board/assembler.ts";
import type {
  AssembledBoardResult,
  PlacedTile,
  TileDefinition,
} from "../../../../../../packages/engine/board/types.ts";
import { DEFAULT_REFERENCE_TEXTURES } from "../referenceTextures";
import type { BoardTileData } from "../types";

type TileConnectionDef = TileDefinition["connections"][number];
type TileEdgeConnectorDef = TileDefinition["edgeConnectors"][number];

const openConn = (
  localId: string,
  fromLocalZoneId: string,
  toLocalZoneId: string,
): TileConnectionDef => ({
  localId,
  fromLocalZoneId,
  toLocalZoneId,
  kind: "open",
  passage: "open",
  visibility: "clear",
});

const wallConn = (
  localId: string,
  fromLocalZoneId: string,
  toLocalZoneId: string,
): TileConnectionDef => ({
  localId,
  fromLocalZoneId,
  toLocalZoneId,
  kind: "wall",
  passage: "blocked",
  visibility: "blocked",
});

const doorConn = (
  localId: string,
  fromLocalZoneId: string,
  toLocalZoneId: string,
  doorLocalId: string,
  doorInitialState: "open" | "closed",
): TileConnectionDef => ({
  localId,
  fromLocalZoneId,
  toLocalZoneId,
  kind: "door",
  passage: doorInitialState === "open" ? "open" : "blocked",
  visibility: doorInitialState === "open" ? "clear" : "blocked",
  doorLocalId,
  doorInitialState,
});

const stairsConn = (
  localId: string,
  fromLocalZoneId: string,
  toLocalZoneId: string,
  direction: "east",
): TileConnectionDef => ({
  localId,
  fromLocalZoneId,
  toLocalZoneId,
  kind: "stairs",
  passage: "open",
  visibility: "clear",
  direction,
});

const openEdge = (
  localZoneId: string,
  edge: "east" | "south",
  slot: number,
): TileEdgeConnectorDef => ({
  localZoneId,
  edge,
  slot,
  kind: "open",
  passage: "open",
  visibility: "clear",
});

const STRESS_TILE_A: TileDefinition = {
  id: "stress-tile-a",
  face: "1R",
  gridSize: 3,
  zones: [
    { localId: "z00", category: "street", x: 0, y: 0 },
    { localId: "z10", category: "street", x: 1, y: 0 },
    { localId: "z20", category: "street", x: 2, y: 0 },
    { localId: "z01", category: "street", x: 0, y: 1 },
    { localId: "z11", category: "building", x: 1, y: 1 },
    { localId: "z21", category: "building", x: 2, y: 1 },
    { localId: "z02", category: "street", x: 0, y: 2 },
    { localId: "z12", category: "building", x: 1, y: 2 },
    { localId: "z22", category: "building", x: 2, y: 2 },
  ],
  connections: [
    openConn("c1", "z00", "z10"),
    openConn("c2", "z10", "z20"),
    openConn("c3", "z00", "z01"),
    openConn("c4", "z01", "z02"),
    doorConn("c5", "z10", "z11", "d-ext-1", "closed"),
    doorConn("c6", "z02", "z12", "d-ext-2", "open"),
    wallConn("c7", "z20", "z21"),
    wallConn("c8", "z01", "z11"),
    openConn("c9", "z11", "z21"),
    doorConn("c10", "z11", "z12", "d-int-1", "open"),
    wallConn("c11", "z21", "z22"),
    openConn("c12", "z12", "z22"),
  ],
  edgeConnectors: [openEdge("z20", "east", 0), openEdge("z02", "south", 2)],
};

const STRESS_TILE_B: TileDefinition = {
  id: "stress-tile-b",
  face: "2R",
  gridSize: 3,
  zones: [
    { localId: "z00", category: "street", x: 0, y: 0 },
    { localId: "z10", category: "corridor", x: 1, y: 0 },
    { localId: "z20", category: "vault", x: 2, y: 0 },
    { localId: "z01", category: "street", x: 0, y: 1 },
    { localId: "z11", category: "building", x: 1, y: 1 },
    { localId: "z21", category: "building", x: 2, y: 1 },
    { localId: "z02", category: "street", x: 0, y: 2 },
    { localId: "z12", category: "building", x: 1, y: 2 },
    { localId: "z22", category: "exit", x: 2, y: 2 },
  ],
  connections: [
    openConn("c1", "z00", "z10"),
    stairsConn("c2", "z10", "z20", "east"),
    openConn("c3", "z00", "z01"),
    openConn("c4", "z01", "z02"),
    doorConn("c5", "z01", "z11", "d-b-ext", "closed"),
    openConn("c6", "z11", "z21"),
    doorConn("c7", "z11", "z12", "d-b-int", "open"),
    doorConn("c8", "z21", "z22", "d-b-exit", "open"),
    wallConn("c9", "z02", "z12"),
    wallConn("c10", "z12", "z22"),
    wallConn("c11", "z10", "z11"),
    wallConn("c12", "z20", "z21"),
  ],
  edgeConnectors: [openEdge("z02", "south", 2)],
};

const STRESS_TILE_C: TileDefinition = {
  id: "stress-tile-c",
  face: "3R",
  gridSize: 3,
  zones: [
    { localId: "z00", category: "building", x: 0, y: 0 },
    { localId: "z10", category: "building", x: 1, y: 0 },
    { localId: "z20", category: "street", x: 2, y: 0 },
    { localId: "z01", category: "building", x: 0, y: 1 },
    { localId: "z11", category: "street", x: 1, y: 1 },
    { localId: "z21", category: "street", x: 2, y: 1 },
    { localId: "z02", category: "spawn", x: 0, y: 2 },
    { localId: "z12", category: "street", x: 1, y: 2 },
    { localId: "z22", category: "street", x: 2, y: 2 },
  ],
  connections: [
    openConn("c1", "z00", "z10"),
    openConn("c2", "z00", "z01"),
    doorConn("c3", "z10", "z11", "d-c-1", "closed"),
    wallConn("c4", "z01", "z11"),
    wallConn("c5", "z10", "z20"),
    doorConn("c6", "z01", "z02", "d-c-2", "open"),
    openConn("c7", "z11", "z21"),
    openConn("c8", "z20", "z21"),
    openConn("c9", "z21", "z22"),
    openConn("c10", "z11", "z12"),
    openConn("c11", "z02", "z12"),
    openConn("c12", "z12", "z22"),
  ],
  edgeConnectors: [openEdge("z22", "south", 0)],
};

const STRESS_TILE_D: TileDefinition = {
  id: "stress-tile-d",
  face: "5R",
  gridSize: 3,
  zones: [
    { localId: "z00", category: "street", x: 0, y: 0 },
    { localId: "z10", category: "street", x: 1, y: 0 },
    { localId: "z20", category: "street", x: 2, y: 0 },
    { localId: "z01", category: "building", x: 0, y: 1 },
    { localId: "z11", category: "building", x: 1, y: 1 },
    { localId: "z21", category: "corridor", x: 2, y: 1 },
    { localId: "z02", category: "building", x: 0, y: 2 },
    { localId: "z12", category: "vault", x: 1, y: 2 },
    { localId: "z22", category: "street", x: 2, y: 2 },
  ],
  connections: [
    openConn("c1", "z00", "z10"),
    openConn("c2", "z10", "z20"),
    openConn("c3", "z20", "z21"),
    openConn("c4", "z21", "z22"),
    doorConn("c5", "z00", "z01", "d-d-ext", "closed"),
    wallConn("c6", "z10", "z11"),
    doorConn("c7", "z01", "z11", "d-d-int", "open"),
    openConn("c8", "z01", "z02"),
    wallConn("c9", "z11", "z21"),
    stairsConn("c10", "z02", "z12", "east"),
    wallConn("c11", "z11", "z12"),
    wallConn("c12", "z12", "z22"),
  ],
  edgeConnectors: [],
};

const STRESS_TILE_DEFINITIONS: readonly TileDefinition[] = [
  STRESS_TILE_A,
  STRESS_TILE_B,
  STRESS_TILE_C,
  STRESS_TILE_D,
];

const STRESS_TILE_PLACEMENTS: readonly PlacedTile[] = [
  { tileInstanceId: "tile-0-0", tileDefId: "stress-tile-a", col: 0, row: 0, rotation: 0 },
  { tileInstanceId: "tile-1-0", tileDefId: "stress-tile-b", col: 1, row: 0, rotation: 90 },
  { tileInstanceId: "tile-0-1", tileDefId: "stress-tile-c", col: 0, row: 1, rotation: 180 },
  { tileInstanceId: "tile-1-1", tileDefId: "stress-tile-d", col: 1, row: 1, rotation: 270 },
];

/**
 * Monta um tabuleiro de estresse determinístico 2×2 (36 zonas, peças rotacionadas em 0°, 90°, 180° e 270°)
 * que exercita simultaneamente todas as regras do resolvedor e renderizador modular.
 */
export function buildFloorCatalogStressBoard(): {
  readonly assembledBoard: AssembledBoardResult;
  readonly tiles: readonly BoardTileData[];
} {
  const definitionsById: Record<string, TileDefinition> = {};
  for (const def of STRESS_TILE_DEFINITIONS) {
    definitionsById[def.id] = def;
  }
  const assembledBoard = assembleBoardGraph(definitionsById, STRESS_TILE_PLACEMENTS);

  const tiles: BoardTileData[] = STRESS_TILE_PLACEMENTS.map((placement) => {
    const def = definitionsById[placement.tileDefId];
    return {
      id: placement.tileInstanceId,
      face: def.face,
      coord: { col: placement.col, row: placement.row },
      orientation: placement.rotation,
      textureRef: DEFAULT_REFERENCE_TEXTURES[def.face] ?? null,
      gridSize: def.gridSize,
    };
  });

  return { assembledBoard, tiles };
}
