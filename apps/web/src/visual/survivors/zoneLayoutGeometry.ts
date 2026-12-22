import type { WorldVec3, ZoneWorldBounds } from "./types";

export const EPSILON = 1e-6;

export interface CandidateLayout {
  readonly offsets: readonly (readonly [number, number])[];
  readonly scaleFactor: number;
  readonly minCenterDistance: number;
}

function pointInPolygonXZ(x: number, z: number, polygon: readonly WorldVec3[]): boolean {
  if (polygon.length < 3) return true;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const zi = polygon[i][2];
    const xj = polygon[j][0];
    const zj = polygon[j][2];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function clampToZoneBounds(
  dx: number,
  dz: number,
  halfW: number,
  halfD: number,
  center: WorldVec3,
  polygon?: readonly WorldVec3[],
): readonly [number, number] {
  const cx = Math.max(-halfW, Math.min(halfW, dx));
  const cz = Math.max(-halfD, Math.min(halfD, dz));
  if (!polygon || polygon.length < 3 || pointInPolygonXZ(center[0] + cx, center[2] + cz, polygon)) {
    return [cx, cz];
  }
  let lo = 0;
  let hi = 1;
  for (let iter = 0; iter < 12; iter++) {
    const mid = (lo + hi) * 0.5;
    if (pointInPolygonXZ(center[0] + cx * mid, center[2] + cz * mid, polygon)) lo = mid;
    else hi = mid;
  }
  return [cx * lo, cz * lo];
}

function computeMinPairDistance(points: readonly (readonly [number, number])[]): number {
  if (points.length <= 1) return Infinity;
  let minDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const d = Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]);
      if (d < minDist) minDist = d;
    }
  }
  return minDist;
}

function buildHighDensityGrid(count: number, halfW: number, halfD: number): [number, number][] {
  const aspect = halfW > EPSILON && halfD > EPSILON ? halfW / halfD : 1;
  const cols = Math.max(2, Math.ceil(Math.sqrt(count * aspect)));
  const rows = Math.max(2, Math.ceil(count / cols));
  const stepX = cols > 1 ? (2 * halfW) / (cols - 1) : 0;
  const stepZ = rows > 1 ? (2 * halfD) / (rows - 1) : 0;
  const raw: [number, number][] = [];
  let remaining = count;
  for (let r = 0; r < rows && remaining > 0; r++) {
    const inRow = Math.min(cols, remaining);
    const rowWidth = (inRow - 1) * stepX;
    const z = rows > 1 ? -halfD + r * stepZ : 0;
    for (let c = 0; c < inRow; c++) {
      raw.push([inRow > 1 ? -rowWidth * 0.5 + c * stepX : 0, z]);
    }
    remaining -= inRow;
  }
  return raw;
}

function buildRingRawPoints(
  count: number,
  halfW: number,
  halfD: number,
  requiredDist: number,
): [number, number][] {
  if (count === 2) {
    const spread = Math.min(halfW, Math.max(requiredDist * 0.65, halfW * 0.55));
    return [
      [-spread, 0],
      [spread, 0],
    ];
  }
  if (count === 3) {
    const rx = Math.min(halfW, Math.max(requiredDist * 0.65, halfW * 0.58));
    const rz = Math.min(halfD, Math.max(requiredDist * 0.65, halfD * 0.58));
    return [0, 1, 2].map((i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      return [Math.cos(angle) * rx, Math.sin(angle) * rz];
    });
  }
  if (count === 4) {
    const rx = Math.min(halfW, Math.max(requiredDist * 0.62, halfW * 0.58));
    const rz = Math.min(halfD, Math.max(requiredDist * 0.62, halfD * 0.58));
    return [
      [-rx, -rz],
      [rx, -rz],
      [-rx, rz],
      [rx, rz],
    ];
  }
  if (count <= 7) {
    const outer = count - 1;
    const rx = Math.min(halfW, Math.max(requiredDist * 1.05, halfW * 0.85));
    const rz = Math.min(halfD, Math.max(requiredDist * 1.05, halfD * 0.85));
    const raw: [number, number][] = [[0, 0]];
    for (let i = 0; i < outer; i++) {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / outer;
      raw.push([Math.cos(angle) * rx, Math.sin(angle) * rz]);
    }
    return raw;
  }
  return buildHighDensityGrid(count, halfW, halfD);
}

export function buildRingCandidate(
  count: number,
  halfW: number,
  halfD: number,
  effectiveRadius: number,
  minGap: number,
  center: WorldVec3,
  polygon?: readonly WorldVec3[],
): readonly (readonly [number, number])[] {
  if (count <= 0) return [];
  if (count === 1) return [[0, 0]];
  const raw = buildRingRawPoints(count, halfW, halfD, 2 * effectiveRadius + minGap);
  return raw.map(([dx, dz]) => clampToZoneBounds(dx, dz, halfW, halfD, center, polygon));
}

function buildContestedFrontHalfCandidate(
  count: number,
  halfW: number,
  halfD: number,
  effectiveRadius: number,
  minGap: number,
  center: WorldVec3,
  polygon?: readonly WorldVec3[],
): readonly (readonly [number, number])[] {
  const frontZ = halfD * 0.62;
  if (count <= 1) {
    return [clampToZoneBounds(0, frontZ, halfW, halfD, center, polygon)];
  }
  const requiredDist = 2 * effectiveRadius + minGap;
  if (count <= 3) {
    const spread = Math.min(
      halfW * 0.88,
      Math.max(requiredDist * 0.72 * (count - 1) * 0.5, halfW * 0.58),
    );
    return Array.from({ length: count }, (_, idx) => {
      const t = (idx / (count - 1)) * 2 - 1;
      return clampToZoneBounds(t * spread, frontZ, halfW, halfD, center, polygon);
    });
  }
  const frontCount = Math.ceil(count / 2);
  const backCount = count - frontCount;
  const out: Array<readonly [number, number]> = [];
  for (let i = 0; i < frontCount; i++) {
    const t = frontCount === 1 ? 0 : (i / (frontCount - 1)) * 2 - 1;
    out.push(clampToZoneBounds(t * halfW * 0.84, halfD * 0.78, halfW, halfD, center, polygon));
  }
  for (let i = 0; i < backCount; i++) {
    const t = backCount === 1 ? 0 : (i / (backCount - 1)) * 2 - 1;
    out.push(clampToZoneBounds(t * halfW * 0.72, halfD * 0.24, halfW, halfD, center, polygon));
  }
  return out;
}

function solveSingleSlot(
  zoneBounds: ZoneWorldBounds,
  halfW: number,
  halfD: number,
  scaleFactor: number,
  leaveRoomForEnemies: boolean,
): CandidateLayout {
  if (leaveRoomForEnemies && (halfW > EPSILON || halfD > EPSILON)) {
    const shifted = clampToZoneBounds(
      -halfW * 0.72,
      halfD * 0.72,
      halfW,
      halfD,
      zoneBounds.center,
      zoneBounds.polygon,
    );
    return { offsets: [shifted], scaleFactor, minCenterDistance: Infinity };
  }
  return { offsets: [[0, 0]], scaleFactor, minCenterDistance: Infinity };
}

export function solveLayoutForCount(
  visibleCount: number,
  zoneBounds: ZoneWorldBounds,
  baseRadius: number,
  edgeMargin: number,
  minGap: number,
  minScale: number,
  leaveRoomForEnemies: boolean,
): CandidateLayout | null {
  if (visibleCount <= 0) return { offsets: [], scaleFactor: 1, minCenterDistance: Infinity };

  const steps = 16;
  for (let s = 0; s <= steps; s++) {
    const scaleFactor = Number((1 - (s / steps) * (1 - minScale)).toFixed(4));
    const effectiveRadius = baseRadius * scaleFactor;
    const halfW = Math.max(0, zoneBounds.width * 0.5 - effectiveRadius - edgeMargin);
    const halfD = Math.max(0, zoneBounds.depth * 0.5 - effectiveRadius - edgeMargin);

    if (visibleCount === 1) {
      return solveSingleSlot(zoneBounds, halfW, halfD, scaleFactor, leaveRoomForEnemies);
    }
    if (halfW <= EPSILON && halfD <= EPSILON) continue;

    const offsets = leaveRoomForEnemies
      ? buildContestedFrontHalfCandidate(
          visibleCount,
          halfW,
          halfD,
          effectiveRadius,
          minGap * scaleFactor,
          zoneBounds.center,
          zoneBounds.polygon,
        )
      : buildRingCandidate(
          visibleCount,
          halfW,
          halfD,
          effectiveRadius,
          minGap * scaleFactor,
          zoneBounds.center,
          zoneBounds.polygon,
        );
    const minDist = computeMinPairDistance(offsets);
    if (minDist + EPSILON >= 2 * effectiveRadius + minGap * scaleFactor * 0.5) {
      return { offsets, scaleFactor, minCenterDistance: minDist };
    }
  }
  return null;
}
