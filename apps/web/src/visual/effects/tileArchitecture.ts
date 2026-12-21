import type { CardinalEdge, TileDefinition } from "../../../../../packages/engine/board/types.ts";
import { TILE_DEFINITIONS } from "../../../../../packages/engine/scenarios/tiles.ts";
import { computeBoardGridMetrics, DEFAULT_TILE_SIZE } from "../board/coordinates.ts";
import type { QuarterTurn } from "../board/types.ts";
import {
  DEFAULT_PROPS_BY_FACE,
  DEFAULT_SPLIT_3X3,
  DOOR_ANCHOR_OVERRIDES,
  DOOR_OPENING_HALF_UV,
  FAITHFUL_WALLS_BY_FACE,
  TILE_LOCAL_ZONE_IDS,
  TILE_SPLIT_BY_FACE,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_EDGE_INSET_UV,
  WALL_HALF_THICKNESS_WORLD,
  WALL_MODEL_NATIVE_LENGTH,
  splitGap,
  type DoorAnchorUV,
  type DoorWallOrientation,
  type PropPlacementUV,
  type TileArchitectureSpec,
  type TileLocalZoneId,
  type TileQuadrant,
  type TileSplitSpec,
  type WallSegmentUV,
  type ZoneRectUV,
} from "./tileArchitectureData.ts";
import {
  deduplicateBoardSeamWalls,
  pointToSegmentDistanceXZ,
  resolveWallSegmentWorld,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
  type ResolvedWallWorld,
  type TilePlacementInput,
} from "./tileArchitectureGeometry.ts";
import {
  parseTileDoorId,
  resolveDoorAnchorWorld,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  type ResolvedPropLocal,
  type ResolvedWallLocal,
} from "./tileArchitectureResolvers.ts";
import type { EdgeMidpointResult } from "./types.ts";

export {
  DOOR_OPENING_HALF_UV,
  TILE_LOCAL_ZONE_IDS,
  TILE_SPLIT_BY_FACE,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_EDGE_INSET_UV,
  WALL_HALF_THICKNESS_WORLD,
  WALL_MODEL_NATIVE_LENGTH,
  pointToSegmentDistanceXZ,
  resolveWallSegmentWorld,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
  type DoorAnchorUV,
  type DoorWallOrientation,
  type PropPlacementUV,
  type QuarterTurn,
  type ResolvedWallWorld,
  type TileArchitectureSpec,
  type TileLocalZoneId,
  type TilePlacementInput,
  type TileQuadrant,
  type TileSplitSpec,
  type WallSegmentUV,
  type ZoneRectUV,
};

const LOCAL_ZONE_SET: ReadonlySet<string> = new Set(TILE_LOCAL_ZONE_IDS);

function isTileLocalZoneId(value: string): value is TileLocalZoneId {
  return LOCAL_ZONE_SET.has(value);
}

export function buildZoneRegionsFromSplit(
  split: TileSplitSpec,
): Readonly<Record<TileLocalZoneId, ZoneRectUV>> {
  const { u1, u2, v1, v2 } = split;
  return {
    nw: { u0: 0, v0: 0, u1, v1 },
    n: { u0: u1, v0: 0, u1: u2, v1 },
    ne: { u0: u2, v0: 0, u1: 1, v1 },
    w: { u0: 0, v0: v1, u1, v1: v2 },
    c: { u0: u1, v0: v1, u1: u2, v1: v2 },
    e: { u0: u2, v0: v1, u1: 1, v1: v2 },
    sw: { u0: 0, v0: v2, u1, v1: 1 },
    s: { u0: u1, v0: v2, u1: u2, v1: 1 },
    se: { u0: u2, v0: v2, u1: 1, v1: 1 },
  };
}

function getSharedEdgeBetweenZones(
  rectA: ZoneRectUV,
  rectB: ZoneRectUV,
): {
  readonly seg: readonly [number, number, number, number];
  readonly orientation: DoorWallOrientation;
} | null {
  const eps = 1e-6;
  if (Math.abs(rectA.u1 - rectB.u0) < eps || Math.abs(rectB.u1 - rectA.u0) < eps) {
    const u = Math.abs(rectA.u1 - rectB.u0) < eps ? rectA.u1 : rectA.u0;
    const v0 = Math.max(rectA.v0, rectB.v0);
    const v1 = Math.min(rectA.v1, rectB.v1);
    if (v1 > v0 + eps) return { seg: [u, v0, u, v1], orientation: "vertical" };
  }
  if (Math.abs(rectA.v1 - rectB.v0) < eps || Math.abs(rectB.v1 - rectA.v0) < eps) {
    const v = Math.abs(rectA.v1 - rectB.v0) < eps ? rectA.v1 : rectA.v0;
    const u0 = Math.max(rectA.u0, rectB.u0);
    const u1 = Math.min(rectA.u1, rectB.u1);
    if (u1 > u0 + eps) return { seg: [u0, v, u1, v], orientation: "horizontal" };
  }
  return null;
}

function appendEdgeConnectorWalls(
  def: TileDefinition,
  zoneRegions: Readonly<Record<TileLocalZoneId, ZoneRectUV>>,
  derivedWalls: WallSegmentUV[],
): void {
  const inset = WALL_EDGE_INSET_UV;
  for (const ec of def.edgeConnectors) {
    if (ec.kind !== "wall" || !isTileLocalZoneId(ec.localZoneId)) continue;
    const rect = zoneRegions[ec.localZoneId];
    const edge: CardinalEdge = ec.edge;
    if (edge === "north") derivedWalls.push({ u0: rect.u0, v0: inset, u1: rect.u1, v1: inset });
    else if (edge === "south")
      derivedWalls.push({ u0: rect.u0, v0: 1 - inset, u1: rect.u1, v1: 1 - inset });
    else if (edge === "west") derivedWalls.push({ u0: inset, v0: rect.v0, u1: inset, v1: rect.v1 });
    else derivedWalls.push({ u0: 1 - inset, v0: rect.v0, u1: 1 - inset, v1: rect.v1 });
  }
}

export function deriveTileArchitectureFromDefinition(
  def: TileDefinition,
  split: TileSplitSpec = DEFAULT_SPLIT_3X3,
  props: readonly PropPlacementUV[] = [],
  customWalls?: readonly WallSegmentUV[],
): TileArchitectureSpec {
  const zoneRegions = buildZoneRegionsFromSplit(split);
  const doors: Record<string, DoorAnchorUV> = {};
  const overrides = DOOR_ANCHOR_OVERRIDES[def.face];
  const buildingZones: TileLocalZoneId[] = [];
  for (const z of def.zones) {
    if (z.category === "building" && isTileLocalZoneId(z.localId)) buildingZones.push(z.localId);
  }

  const derivedWalls: WallSegmentUV[] = [];
  for (const conn of def.connections) {
    if (!isTileLocalZoneId(conn.fromLocalZoneId) || !isTileLocalZoneId(conn.toLocalZoneId))
      continue;
    const shared = getSharedEdgeBetweenZones(
      zoneRegions[conn.fromLocalZoneId],
      zoneRegions[conn.toLocalZoneId],
    );
    if (!shared) continue;
    const [u0, v0, u1, v1] = shared.seg;
    if (conn.kind === "door" && conn.doorLocalId !== undefined && conn.doorLocalId !== "") {
      const override = overrides?.[conn.doorLocalId];
      const doorU = override?.u ?? (u0 + u1) / 2;
      const doorV = override?.v ?? (v0 + v1) / 2;
      doors[conn.doorLocalId] = {
        u: doorU,
        v: doorV,
        orientation: override?.orientation ?? shared.orientation,
      };
      derivedWalls.push(...splitGap(u0, v0, u1, v1, doorU, doorV, DOOR_OPENING_HALF_UV));
    } else if (conn.kind === "wall") {
      derivedWalls.push({ u0, v0, u1, v1 });
    }
  }

  if (!customWalls) appendEdgeConnectorWalls(def, zoneRegions, derivedWalls);
  return {
    face: def.face,
    split,
    zoneRegions,
    buildingZones,
    walls: customWalls ?? derivedWalls,
    doors,
    props,
  };
}

function buildTileArchitectureCatalog(): Readonly<Record<string, TileArchitectureSpec>> {
  const out: Record<string, TileArchitectureSpec> = {};
  for (const def of Object.values(TILE_DEFINITIONS)) {
    const split = TILE_SPLIT_BY_FACE[def.face] ?? DEFAULT_SPLIT_3X3;
    const props = DEFAULT_PROPS_BY_FACE[def.face] ?? [];
    out[def.face] = deriveTileArchitectureFromDefinition(
      def,
      split,
      props,
      FAITHFUL_WALLS_BY_FACE[def.face],
    );
  }
  return out;
}

export const TILE_ARCHITECTURE: Readonly<Record<string, TileArchitectureSpec>> =
  buildTileArchitectureCatalog();

export const TILE_ZONE_REGIONS_BY_FACE: Readonly<
  Record<string, Readonly<Record<TileLocalZoneId, ZoneRectUV>>>
> = Object.fromEntries(
  Object.entries(TILE_ARCHITECTURE).map(([face, spec]) => [face, spec.zoneRegions]),
);

export {
  parseTileDoorId,
  resolveDoorAnchorWorld,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  type ResolvedPropLocal,
  type ResolvedWallLocal,
};

export function collectBoardWallsWorld(
  tiles: readonly TilePlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
): readonly ResolvedWallWorld[] {
  const grid = computeBoardGridMetrics(tiles, tileSize);
  const raw: ResolvedWallWorld[] = [];
  const tileCoordSet = new Set<string>();
  for (const tile of tiles) {
    tileCoordSet.add(`${tile.coord.col},${tile.coord.row}`);
    if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face)) continue;
    const spec = TILE_ARCHITECTURE[tile.face];
    for (const wall of spec.walls) raw.push(resolveWallSegmentWorld(tile, wall, grid, tileSize));
  }
  if (tiles.length <= 1) return raw;
  return deduplicateBoardSeamWalls(raw, tiles, tileCoordSet, grid, tileSize);
}

export function resolveBoardDoorPlacement(
  doorId: string,
  tiles: readonly TilePlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
): EdgeMidpointResult | null {
  const parsed = parseTileDoorId(doorId);
  if (!parsed) return null;
  const tile = tiles.find((t) => t.id === parsed.tileId);
  if (!tile) return null;
  if (!Object.hasOwn(TILE_ARCHITECTURE, tile.face)) return null;
  const spec = TILE_ARCHITECTURE[tile.face];
  if (!Object.hasOwn(spec.doors, parsed.localId)) return null;
  return resolveDoorAnchorWorld(
    tile,
    spec.doors[parsed.localId],
    computeBoardGridMetrics(tiles, tileSize),
    tileSize,
  );
}

export type ResolvedDoorWorld = EdgeMidpointResult;
export type ResolvedPropWorld = ResolvedPropLocal;
