import {
  BOARD_TILE_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
} from "../boardScale.ts";
import type {
  BoardBounds,
  BoardGridMetrics,
  BoardTileData,
  QuarterTurn,
  TileGridCoord,
  TileSurfaceLayout,
  WorldVec3,
} from "./types";

export {
  BOARD_TILE_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
};

export const BOARD_SURFACE_Y = 0;
export const NAVIGATION_OVERLAY_MIN_Y = 0.02;
export const NAVIGATION_OVERLAY_MAX_Y = 0.06;
export const MINIATURE_BASE_Y = 0;

const ASPECT_TOLERANCE = 0.01;

export function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

export function quarterTurnToRadians(rotation: QuarterTurn): number {
  if (rotation === 0) return 0;
  return -(rotation * Math.PI) / 180;
}

export function normalizeQuarterTurn(degrees: number): QuarterTurn {
  const snapped = Math.round(degrees / 90) * 90;
  const mod = ((snapped % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

export function resolveTileSize(
  tile: Pick<BoardTileData, "size" | "dimension">,
  fallback: number = DEFAULT_TILE_SIZE,
): number {
  const candidate = tile.size ?? tile.dimension ?? fallback;
  if (!Number.isFinite(candidate) || candidate <= 0) {
    throw new Error(`Tamanho de peça inválido: ${String(candidate)}`);
  }
  return candidate;
}

function findTileCoordExtents(tiles: readonly Pick<BoardTileData, "coord">[]): {
  readonly minCol: number;
  readonly maxCol: number;
  readonly minRow: number;
  readonly maxRow: number;
} {
  let minCol = Infinity;
  let maxCol = -Infinity;
  let minRow = Infinity;
  let maxRow = -Infinity;
  for (const tile of tiles) {
    if (tile.coord.col < minCol) minCol = tile.coord.col;
    if (tile.coord.col > maxCol) maxCol = tile.coord.col;
    if (tile.coord.row < minRow) minRow = tile.coord.row;
    if (tile.coord.row > maxRow) maxRow = tile.coord.row;
  }
  return { minCol, maxCol, minRow, maxRow };
}

function createEmptyBoardGridMetrics(tileSize: number, tileThickness: number): BoardGridMetrics {
  return {
    minCol: 0,
    maxCol: -1,
    minRow: 0,
    maxRow: -1,
    cols: 0,
    rows: 0,
    tileSize,
    tileThickness,
    width: 0,
    depth: 0,
    minX: 0,
    maxX: 0,
    minZ: 0,
    maxZ: 0,
    center: [0, BOARD_SURFACE_Y, 0],
  };
}

export function computeBoardGridMetrics(
  tiles: readonly Pick<BoardTileData, "coord">[],
  tileSize: number = DEFAULT_TILE_SIZE,
  tileThickness: number = DEFAULT_TILE_THICKNESS,
): BoardGridMetrics {
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new Error(`tileSize inválido: ${String(tileSize)}`);
  }
  if (!Number.isFinite(tileThickness) || tileThickness <= 0) {
    throw new Error(`tileThickness inválido: ${String(tileThickness)}`);
  }
  if (tiles.length === 0) return createEmptyBoardGridMetrics(tileSize, tileThickness);

  const { minCol, maxCol, minRow, maxRow } = findTileCoordExtents(tiles);
  const cols = maxCol - minCol + 1;
  const rows = maxRow - minRow + 1;
  const width = cols * tileSize;
  const depth = rows * tileSize;
  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    cols,
    rows,
    tileSize,
    tileThickness,
    width,
    depth,
    minX: -width / 2,
    maxX: width / 2,
    minZ: -depth / 2,
    maxZ: depth / 2,
    center: [0, BOARD_SURFACE_Y, 0],
  };
}

export function computeBoardBounds(
  tiles: readonly Pick<BoardTileData, "coord">[],
  tileSize: number = DEFAULT_TILE_SIZE,
  tileThickness: number = DEFAULT_TILE_THICKNESS,
): BoardBounds {
  const m = computeBoardGridMetrics(tiles, tileSize, tileThickness);
  return {
    minX: m.minX,
    maxX: m.maxX,
    minZ: m.minZ,
    maxZ: m.maxZ,
    width: m.width,
    depth: m.depth,
    center: m.center,
    cols: m.cols,
    rows: m.rows,
    tileSize: m.tileSize,
    tileThickness: m.tileThickness,
  };
}

export function tileCoordToWorldCenter(
  coord: TileGridCoord,
  metrics: BoardGridMetrics,
  surfaceY: number = BOARD_SURFACE_Y,
): WorldVec3 {
  const x = (coord.col - metrics.minCol + 0.5) * metrics.tileSize - metrics.width / 2;
  const z = (coord.row - metrics.minRow + 0.5) * metrics.tileSize - metrics.depth / 2;
  return [cleanZero(x), cleanZero(surfaceY), cleanZero(z)];
}

export function worldToTileCoord(
  worldPos: WorldVec3,
  metrics: BoardGridMetrics,
): TileGridCoord | null {
  if (metrics.cols === 0 || metrics.rows === 0) return null;

  const [x, , z] = worldPos;
  if (x < metrics.minX || x > metrics.maxX || z < metrics.minZ || z > metrics.maxZ) {
    return null;
  }

  const rawCol = Math.floor((x - metrics.minX) / metrics.tileSize);
  const rawRow = Math.floor((z - metrics.minZ) / metrics.tileSize);

  return {
    col: metrics.minCol + Math.min(rawCol, metrics.cols - 1),
    row: metrics.minRow + Math.min(rawRow, metrics.rows - 1),
  };
}

export function rotateLocalCoord(
  localX: number,
  localY: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const max = gridSize - 1;
  if (rotation === 90) return { x: max - localY, y: localX };
  if (rotation === 180) return { x: max - localX, y: max - localY };
  if (rotation === 270) return { x: localY, y: max - localX };
  return { x: localX, y: localY };
}

export function unrotateLocalCoord(
  rotatedX: number,
  rotatedY: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  return rotateLocalCoord(rotatedX, rotatedY, gridSize, normalizeQuarterTurn(360 - rotation));
}

export function rotateLocalOffsetXZ(
  offsetX: number,
  offsetZ: number,
  rotation: QuarterTurn,
): readonly [number, number] {
  if (rotation === 90) return [cleanZero(-offsetZ), cleanZero(offsetX)];
  if (rotation === 180) return [cleanZero(-offsetX), cleanZero(-offsetZ)];
  if (rotation === 270) return [cleanZero(offsetZ), cleanZero(-offsetX)];
  return [cleanZero(offsetX), cleanZero(offsetZ)];
}

export function unrotateLocalOffsetXZ(
  offsetX: number,
  offsetZ: number,
  rotation: QuarterTurn,
): readonly [number, number] {
  return rotateLocalOffsetXZ(offsetX, offsetZ, normalizeQuarterTurn(360 - rotation));
}

function createFullSurfaceLayout(tileSize: number, aspectRatio: number): TileSurfaceLayout {
  return {
    width: tileSize,
    depth: tileSize,
    offsetX: 0,
    offsetZ: 0,
    isPartial: false,
    aspectRatio,
  };
}

export function computeTextureSurfaceLayout(
  naturalWidth: number,
  naturalHeight: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): TileSurfaceLayout {
  const isValid =
    Number.isFinite(naturalWidth) &&
    Number.isFinite(naturalHeight) &&
    naturalWidth > 0 &&
    naturalHeight > 0;
  if (!isValid) return createFullSurfaceLayout(tileSize, 1);

  const aspectRatio = naturalWidth / naturalHeight;
  if (Math.abs(aspectRatio - 1) <= ASPECT_TOLERANCE) {
    return createFullSurfaceLayout(tileSize, aspectRatio);
  }
  if (aspectRatio > 1) {
    const depth = tileSize / aspectRatio;
    return {
      width: tileSize,
      depth,
      offsetX: 0,
      offsetZ: cleanZero(-(tileSize - depth) / 2),
      isPartial: true,
      aspectRatio,
    };
  }
  const width = tileSize * aspectRatio;
  return {
    width,
    depth: tileSize,
    offsetX: cleanZero(-(tileSize - width) / 2),
    offsetZ: 0,
    isPartial: true,
    aspectRatio,
  };
}
