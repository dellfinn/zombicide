import {
  DEFAULT_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
} from "../board/coordinates.ts";
import type { BoardGridMetrics, BoardTileData } from "../board/types.ts";
import {
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_EDGE_INSET_UV,
  WALL_HALF_THICKNESS_WORLD,
  WALL_MODEL_NATIVE_LENGTH,
  type WallSegmentUV,
} from "./tileArchitectureData.ts";
import {
  intersectIntervals1D,
  mergeIntervals1D,
  subtractIntervals1D,
  type Interval1D,
} from "./tileArchitectureIntervals.ts";
import type { WorldVec3 } from "./types.ts";

export type TilePlacementInput = Pick<BoardTileData, "id" | "face" | "coord" | "orientation"> & {
  readonly size?: number;
  readonly dimension?: number;
};

export interface ResolvedWallWorld {
  readonly tileId: string;
  readonly face: string;
  readonly start: WorldVec3;
  readonly end: WorldVec3;
  readonly center: WorldVec3;
  readonly rotationY: number;
  readonly length: number;
  readonly scale: WorldVec3;
  readonly halfThickness: number;
}

interface SharedSeam {
  readonly key: string;
  readonly axis: "x" | "z";
  readonly coord: number;
  readonly spanMin: number;
  readonly spanMax: number;
}

interface SeamBucket {
  readonly seam: SharedSeam;
  readonly neg: ResolvedWallWorld[];
  readonly pos: ResolvedWallWorld[];
}

export function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

export function makeResolvedWallWorld(
  tileId: string,
  face: string,
  sx: number,
  sz: number,
  ex: number,
  ez: number,
  effectiveSize: number,
): ResolvedWallWorld {
  const dx = ex - sx;
  const dz = ez - sz;
  const length = Math.hypot(dx, dz);
  const archScale = getArchitecturalScale(effectiveSize);
  return {
    tileId,
    face,
    start: [cleanZero(sx), 0, cleanZero(sz)],
    end: [cleanZero(ex), 0, cleanZero(ez)],
    center: [cleanZero((sx + ex) / 2), 0, cleanZero((sz + ez) / 2)],
    rotationY: cleanZero(-Math.atan2(dz, dx)),
    length,
    scale: [
      length / WALL_MODEL_NATIVE_LENGTH,
      WALL_BASE_HEIGHT_SCALE * archScale,
      WALL_BASE_THICKNESS_SCALE * archScale,
    ],
    halfThickness: WALL_HALF_THICKNESS_WORLD * archScale,
  };
}

export function resolveWallSegmentWorld(
  tile: TilePlacementInput,
  wall: WallSegmentUV,
  grid: BoardGridMetrics,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedWallWorld {
  const effectiveSize = tile.size ?? tile.dimension ?? tileSize;
  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tile.coord, grid);
  const [rx0, rz0] = rotateLocalOffsetXZ(
    (wall.u0 - 0.5) * effectiveSize,
    (wall.v0 - 0.5) * effectiveSize,
    tile.orientation,
  );
  const [rx1, rz1] = rotateLocalOffsetXZ(
    (wall.u1 - 0.5) * effectiveSize,
    (wall.v1 - 0.5) * effectiveSize,
    tile.orientation,
  );
  return makeResolvedWallWorld(
    tile.id,
    tile.face,
    cleanZero(tileCenterX + rx0),
    cleanZero(tileCenterZ + rz0),
    cleanZero(tileCenterX + rx1),
    cleanZero(tileCenterZ + rz1),
    effectiveSize,
  );
}

function collectSharedSeams(
  tiles: readonly TilePlacementInput[],
  tileCoordSet: ReadonlySet<string>,
  grid: BoardGridMetrics,
  tileSize: number,
): SharedSeam[] {
  const seams: SharedSeam[] = [];
  for (const tile of tiles) {
    const { col, row } = tile.coord;
    if (tileCoordSet.has(`${col + 1},${row}`)) {
      const seamX = cleanZero(grid.minX + (col - grid.minCol + 1) * tileSize);
      const rowMinZ = cleanZero(grid.minZ + (row - grid.minRow) * tileSize);
      seams.push({
        key: `x:${seamX.toFixed(4)}:${row}`,
        axis: "x",
        coord: seamX,
        spanMin: rowMinZ,
        spanMax: cleanZero(rowMinZ + tileSize),
      });
    }
    if (tileCoordSet.has(`${col},${row + 1}`)) {
      const seamZ = cleanZero(grid.minZ + (row - grid.minRow + 1) * tileSize);
      const colMinX = cleanZero(grid.minX + (col - grid.minCol) * tileSize);
      seams.push({
        key: `z:${seamZ.toFixed(4)}:${col}`,
        axis: "z",
        coord: seamZ,
        spanMin: colMinX,
        spanMax: cleanZero(colMinX + tileSize),
      });
    }
  }
  return seams;
}

function matchWallToSeam(
  w: ResolvedWallWorld,
  seams: readonly SharedSeam[],
  seamTol: number,
): { readonly seam: SharedSeam; readonly delta: number } | null {
  const isVert = Math.abs(w.start[0] - w.end[0]) < 1e-4;
  const isHoriz = Math.abs(w.start[2] - w.end[2]) < 1e-4;
  if (!isVert && !isHoriz) return null;
  for (const seam of seams) {
    if (seam.axis === "x" && isVert) {
      const dx = w.start[0] - seam.coord;
      const zLo = Math.min(w.start[2], w.end[2]);
      const zHi = Math.max(w.start[2], w.end[2]);
      if (Math.abs(dx) <= seamTol && zLo >= seam.spanMin - 0.05 && zHi <= seam.spanMax + 0.05) {
        return { seam, delta: dx };
      }
    } else if (seam.axis === "z" && isHoriz) {
      const dz = w.start[2] - seam.coord;
      const xLo = Math.min(w.start[0], w.end[0]);
      const xHi = Math.max(w.start[0], w.end[0]);
      if (Math.abs(dz) <= seamTol && xLo >= seam.spanMin - 0.05 && xHi <= seam.spanMax + 0.05) {
        return { seam, delta: dz };
      }
    }
  }
  return null;
}

function emitSeamBucketWalls(
  bucket: SeamBucket,
  tileSize: number,
  minSegLen: number,
  out: ResolvedWallWorld[],
): void {
  const { seam, neg, pos } = bucket;
  if (neg.length === 0) {
    out.push(...pos);
    return;
  }
  if (pos.length === 0) {
    out.push(...neg);
    return;
  }

  const toInterval = (w: ResolvedWallWorld): Interval1D =>
    seam.axis === "x"
      ? [Math.min(w.start[2], w.end[2]), Math.max(w.start[2], w.end[2])]
      : [Math.min(w.start[0], w.end[0]), Math.max(w.start[0], w.end[0])];
  const negMerged = mergeIntervals1D(neg.map((w) => toInterval(w)));
  const posMerged = mergeIntervals1D(pos.map((w) => toInterval(w)));
  const overlap = intersectIntervals1D(negMerged, posMerged, minSegLen);
  const negRef = neg[0];
  const posRef = pos[0];
  const emit = (tileId: string, face: string, fixed: number, a: number, b: number) => {
    out.push(
      seam.axis === "x"
        ? makeResolvedWallWorld(tileId, face, fixed, a, fixed, b, tileSize)
        : makeResolvedWallWorld(tileId, face, a, fixed, b, fixed, tileSize),
    );
  };

  for (const [lo, hi] of overlap)
    emit(`${negRef.tileId}+${posRef.tileId}`, `${negRef.face}+${posRef.face}`, seam.coord, lo, hi);
  for (const [lo, hi] of subtractIntervals1D(negMerged, overlap, minSegLen)) {
    emit(negRef.tileId, negRef.face, seam.axis === "x" ? negRef.start[0] : negRef.start[2], lo, hi);
  }
  for (const [lo, hi] of subtractIntervals1D(posMerged, overlap, minSegLen)) {
    emit(posRef.tileId, posRef.face, seam.axis === "x" ? posRef.start[0] : posRef.start[2], lo, hi);
  }
}

export function deduplicateBoardSeamWalls(
  raw: readonly ResolvedWallWorld[],
  tiles: readonly TilePlacementInput[],
  tileCoordSet: ReadonlySet<string>,
  grid: BoardGridMetrics,
  tileSize: number,
): readonly ResolvedWallWorld[] {
  const seams = collectSharedSeams(tiles, tileCoordSet, grid, tileSize);
  if (seams.length === 0) return raw;

  const seamTol = WALL_EDGE_INSET_UV * tileSize + 0.05 * getTileScaleRatio(tileSize);
  const buckets = new Map<string, SeamBucket>();
  const consumed = new Set<number>();

  for (let i = 0; i < raw.length; i++) {
    const match = matchWallToSeam(raw[i], seams, seamTol);
    if (!match) continue;
    let bucket = buckets.get(match.seam.key);
    if (!bucket) {
      bucket = { seam: match.seam, neg: [], pos: [] };
      buckets.set(match.seam.key, bucket);
    }
    if (match.delta <= 0) bucket.neg.push(raw[i]);
    else bucket.pos.push(raw[i]);
    consumed.add(i);
  }

  const out = raw.filter((_, idx) => !consumed.has(idx));
  const minSegLen = 0.05 * getTileScaleRatio(tileSize);
  for (const bucket of buckets.values()) emitSeamBucketWalls(bucket, tileSize, minSegLen, out);
  return out;
}

export {
  pointToSegmentDistanceXZ,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
} from "./tileArchitectureMath.ts";
