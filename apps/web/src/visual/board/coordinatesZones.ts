import {
  BOARD_SURFACE_Y,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  cleanZero,
  computeBoardGridMetrics,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
  unrotateLocalOffsetXZ,
} from "./coordinatesGrid.ts";
import type {
  BoardGridMetrics,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
  TileGridCoord,
  WorldVec3,
  ZoneWorldBounds,
} from "./types";

export interface LocalZoneToWorldParams {
  readonly zoneId: string;
  readonly tileId: string;
  readonly tileCoord: TileGridCoord;
  readonly localX: number;
  readonly localY: number;
  readonly gridSize: number;
  readonly rotation: QuarterTurn;
  readonly metrics: BoardGridMetrics;
  readonly surfaceY?: number;
}

export interface WorldToLocalZoneParams {
  readonly worldPos: WorldVec3;
  readonly tileCoord: TileGridCoord;
  readonly gridSize: number;
  readonly rotation: QuarterTurn;
  readonly metrics: BoardGridMetrics;
}

export interface LocalZoneRectUV {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface LocalZoneRectToWorldParams {
  readonly zoneId: string;
  readonly tileId: string;
  readonly tileCoord: TileGridCoord;
  readonly rect: LocalZoneRectUV;
  readonly rotation: QuarterTurn;
  readonly metrics: BoardGridMetrics;
  readonly surfaceY?: number;
}

function buildRectPolygon(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  y: number,
): readonly WorldVec3[] {
  return [
    [cleanZero(minX), y, cleanZero(minZ)],
    [cleanZero(maxX), y, cleanZero(minZ)],
    [cleanZero(maxX), y, cleanZero(maxZ)],
    [cleanZero(minX), y, cleanZero(maxZ)],
  ];
}

export function localZoneToWorldBounds(params: LocalZoneToWorldParams): ZoneWorldBounds {
  const {
    zoneId,
    tileId,
    tileCoord,
    localX,
    localY,
    gridSize,
    rotation,
    metrics,
    surfaceY = BOARD_SURFACE_Y,
  } = params;

  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`);
  }
  if (localX < 0 || localX >= gridSize || localY < 0 || localY >= gridSize) {
    throw new Error(
      `Coordenada local (${localX}, ${localY}) fora da grade ${gridSize}×${gridSize}.`,
    );
  }

  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tileCoord, metrics, surfaceY);
  const cellSize = metrics.tileSize / gridSize;
  const localOffsetX = (localX + 0.5) * cellSize - metrics.tileSize / 2;
  const localOffsetZ = (localY + 0.5) * cellSize - metrics.tileSize / 2;
  const [rotOffsetX, rotOffsetZ] = rotateLocalOffsetXZ(localOffsetX, localOffsetZ, rotation);

  const cx = cleanZero(tileCenterX + rotOffsetX);
  const cy = cleanZero(surfaceY);
  const cz = cleanZero(tileCenterZ + rotOffsetZ);
  const half = cellSize / 2;

  return {
    zoneId,
    tileId,
    center: [cx, cy, cz],
    width: cellSize,
    depth: cellSize,
    polygon: buildRectPolygon(cx - half, cx + half, cz - half, cz + half, cy),
  };
}

export function worldToLocalZone(
  params: WorldToLocalZoneParams,
): { readonly localX: number; readonly localY: number } | null {
  const { worldPos, tileCoord, gridSize, rotation, metrics } = params;
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`);
  }

  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tileCoord, metrics);
  const relWorldX = worldPos[0] - tileCenterX;
  const relWorldZ = worldPos[2] - tileCenterZ;
  const halfTile = metrics.tileSize / 2;

  if (
    relWorldX < -halfTile ||
    relWorldX > halfTile ||
    relWorldZ < -halfTile ||
    relWorldZ > halfTile
  ) {
    return null;
  }

  const [unrotX, unrotZ] = unrotateLocalOffsetXZ(relWorldX, relWorldZ, rotation);
  const cellSize = metrics.tileSize / gridSize;
  const rawX = Math.floor((unrotX + halfTile) / cellSize);
  const rawY = Math.floor((unrotZ + halfTile) / cellSize);

  return {
    localX: Math.max(0, Math.min(gridSize - 1, rawX)),
    localY: Math.max(0, Math.min(gridSize - 1, rawY)),
  };
}

export function localRectToWorldBounds(params: LocalZoneRectToWorldParams): ZoneWorldBounds {
  const { zoneId, tileId, tileCoord, rect, rotation, metrics, surfaceY = BOARD_SURFACE_Y } = params;
  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tileCoord, metrics, surfaceY);
  const cornersLocal: readonly (readonly [number, number])[] = [
    [(rect.u0 - 0.5) * metrics.tileSize, (rect.v0 - 0.5) * metrics.tileSize],
    [(rect.u1 - 0.5) * metrics.tileSize, (rect.v0 - 0.5) * metrics.tileSize],
    [(rect.u1 - 0.5) * metrics.tileSize, (rect.v1 - 0.5) * metrics.tileSize],
    [(rect.u0 - 0.5) * metrics.tileSize, (rect.v1 - 0.5) * metrics.tileSize],
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of cornersLocal) {
    const [rx, rz] = rotateLocalOffsetXZ(lx, lz, rotation);
    minX = Math.min(minX, tileCenterX + rx);
    maxX = Math.max(maxX, tileCenterX + rx);
    minZ = Math.min(minZ, tileCenterZ + rz);
    maxZ = Math.max(maxZ, tileCenterZ + rz);
  }

  const cy = cleanZero(surfaceY);
  return {
    zoneId,
    tileId,
    center: [cleanZero((minX + maxX) / 2), cy, cleanZero((minZ + maxZ) / 2)],
    width: cleanZero(maxX - minX),
    depth: cleanZero(maxZ - minZ),
    polygon: buildRectPolygon(minX, maxX, minZ, maxZ, cy),
  };
}

function resolveZoneBoundsForPlacement(
  placed: PlacedTile,
  def: TileDefinition,
  faceRegions: Readonly<Record<string, LocalZoneRectUV>> | undefined,
  metrics: BoardGridMetrics,
  surfaceY: number,
  result: Record<string, ZoneWorldBounds>,
): void {
  const tileCoord = { col: placed.col, row: placed.row };
  for (const zone of def.zones) {
    const zoneId = `${placed.tileInstanceId}:${zone.localId}`;
    const customRect = faceRegions?.[zone.localId];
    result[zoneId] = customRect
      ? localRectToWorldBounds({
          zoneId,
          tileId: placed.tileInstanceId,
          tileCoord,
          rect: customRect,
          rotation: placed.rotation,
          metrics,
          surfaceY,
        })
      : localZoneToWorldBounds({
          zoneId,
          tileId: placed.tileInstanceId,
          tileCoord,
          localX: zone.x,
          localY: zone.y,
          gridSize: def.gridSize,
          rotation: placed.rotation,
          metrics,
          surfaceY,
        });
  }
}

export function buildBoardZonesWorldBounds(
  definitions: Readonly<Record<string, TileDefinition>>,
  placements: readonly PlacedTile[],
  options?: {
    readonly tileSize?: number;
    readonly tileThickness?: number;
    readonly surfaceY?: number;
    readonly zoneRegionsByFace?: Readonly<
      Record<string, Readonly<Record<string, LocalZoneRectUV>>>
    >;
  },
): Readonly<Record<string, ZoneWorldBounds>> {
  const tileSize = options?.tileSize ?? DEFAULT_TILE_SIZE;
  const tileThickness = options?.tileThickness ?? DEFAULT_TILE_THICKNESS;
  const surfaceY = options?.surfaceY ?? BOARD_SURFACE_Y;
  const metrics = computeBoardGridMetrics(
    placements.map((p) => ({ coord: { col: p.col, row: p.row } })),
    tileSize,
    tileThickness,
  );

  const result: Record<string, ZoneWorldBounds> = {};
  for (const placed of placements) {
    const def: TileDefinition | undefined = definitions[placed.tileDefId];
    if (def === undefined) {
      throw new Error(`Definição de peça não encontrada: "${placed.tileDefId}".`);
    }
    resolveZoneBoundsForPlacement(
      placed,
      def,
      options?.zoneRegionsByFace?.[def.face],
      metrics,
      surfaceY,
      result,
    );
  }
  return result;
}
