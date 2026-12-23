import {
  collidesWithOccupied,
  collidesWithReservedArea,
  computeMinClearance,
  fitsWithinZoneBounds,
  pointInPolygonXZ,
} from "./coreLayoutGeometry.ts";
import type { OccupiedSlot, ReservedZoneArea, ZoneWorldBounds } from "./types";

const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5));

function buildZoneCandidates(
  zoneBounds: ZoneWorldBounds,
  usableHalfW: number,
  usableHalfD: number,
  radius: number,
  zoneAngleSeed: number,
): Array<readonly [number, number]> {
  const [cx0, , cz0] = zoneBounds.center;
  const candidates: Array<readonly [number, number]> = [[cx0, cz0]];
  if (usableHalfW > 0 || usableHalfD > 0) {
    candidates.push(
      [cx0 - usableHalfW, cz0 - usableHalfD],
      [cx0 + usableHalfW, cz0 - usableHalfD],
      [cx0 - usableHalfW, cz0 + usableHalfD],
      [cx0 + usableHalfW, cz0 + usableHalfD],
      [cx0, cz0 - usableHalfD],
      [cx0, cz0 + usableHalfD],
      [cx0 - usableHalfW, cz0],
      [cx0 + usableHalfW, cz0],
    );
  }
  const maxSearchRadius = Math.hypot(zoneBounds.width / 2, zoneBounds.depth / 2);
  const radialStep = Math.max(0.14, radius * 0.45);
  for (let ring = 1; ring <= 14; ring += 1) {
    const dist = ring * radialStep;
    if (dist > maxSearchRadius) break;
    const samples = Math.max(8, ring * 8);
    for (let s = 0; s < samples; s += 1) {
      const angle = zoneAngleSeed + (s / samples) * Math.PI * 2 + ring * GOLDEN_ANGLE_RAD;
      candidates.push([cx0 + Math.cos(angle) * dist, cz0 + Math.sin(angle) * dist]);
    }
  }
  if (usableHalfW > 0 && usableHalfD > 0) {
    const gridStep = Math.max(
      0.14,
      Math.min(radius * 0.55, Math.min(usableHalfW, usableHalfD) * 0.5),
    );
    for (let gx = -usableHalfW; gx <= usableHalfW + 1e-6; gx += gridStep) {
      for (let gz = -usableHalfD; gz <= usableHalfD + 1e-6; gz += gridStep) {
        candidates.push([cx0 + gx, cz0 + gz]);
      }
    }
  }
  return candidates;
}

function findRelaxedFallbackPoint(
  zoneBounds: ZoneWorldBounds,
  margin: number,
  radius: number,
  placedOccupied: readonly OccupiedSlot[],
  reservedAreas: readonly ReservedZoneArea[],
): readonly [number, number] | null {
  const relaxedMargin = Math.min(margin, 0.04);
  const halfW = Math.max(0, zoneBounds.width / 2 - relaxedMargin - radius * 0.65);
  const halfD = Math.max(0, zoneBounds.depth / 2 - relaxedMargin - radius * 0.65);
  const [cx0, , cz0] = zoneBounds.center;
  const candidates: Array<readonly [number, number]> = [
    [cx0 - halfW, cz0 - halfD],
    [cx0 + halfW, cz0 - halfD],
    [cx0 - halfW, cz0 + halfD],
    [cx0 + halfW, cz0 + halfD],
    [cx0, cz0 - halfD],
    [cx0, cz0 + halfD],
    [cx0 - halfW, cz0],
    [cx0 + halfW, cz0],
    [cx0, cz0],
  ];
  if (halfW > 0 && halfD > 0) {
    const step = Math.max(0.12, Math.min(halfW, halfD) * 0.4);
    for (let gx = -halfW; gx <= halfW + 1e-6; gx += step) {
      for (let gz = -halfD; gz <= halfD + 1e-6; gz += step) {
        candidates.push([cx0 + gx, cz0 + gz]);
      }
    }
  }
  let bestScore = -Infinity;
  let best: readonly [number, number] | null = null;
  for (const [cx, cz] of candidates) {
    if (
      zoneBounds.polygon &&
      zoneBounds.polygon.length >= 3 &&
      !pointInPolygonXZ(cx, cz, zoneBounds.polygon)
    ) {
      continue;
    }
    const clearance = computeMinClearance(cx, cz, radius, placedOccupied, reservedAreas);
    if (clearance > bestScore) {
      bestScore = clearance;
      best = [cx, cz];
    }
  }
  return best;
}

export interface FindEnemyPositionParams {
  readonly zoneBounds: ZoneWorldBounds;
  readonly radius: number;
  readonly margin: number;
  readonly padding: number;
  readonly zoneAngleSeed: number;
  readonly totalEnemies: number;
  readonly placementsCount: number;
  readonly placedOccupied: readonly OccupiedSlot[];
  readonly reservedAreas: readonly ReservedZoneArea[];
  readonly preferBackHalf?: boolean;
}

function findUnobstructedAnchor(
  params: FindEnemyPositionParams,
  usableHalfW: number,
  usableHalfD: number,
): readonly [number, number] | null {
  const { zoneBounds, radius, margin, zoneAngleSeed, totalEnemies, preferBackHalf } = params;
  if (preferBackHalf && usableHalfD > 0) {
    const bx = zoneBounds.center[0];
    const bz = zoneBounds.center[2] - usableHalfD * 0.55;
    if (fitsWithinZoneBounds(bx, bz, radius, zoneBounds, margin)) {
      return [bx, bz];
    }
  }
  if (
    totalEnemies === 1 &&
    fitsWithinZoneBounds(zoneBounds.center[0], zoneBounds.center[2], radius, zoneBounds, margin)
  ) {
    return [zoneBounds.center[0], zoneBounds.center[2]];
  }
  if (totalEnemies >= 2 && (usableHalfW > 0 || usableHalfD > 0)) {
    const anchorDist = Math.min(
      Math.max(usableHalfW, usableHalfD),
      Math.max(radius * 1.35, Math.min(usableHalfW, usableHalfD) * 0.68),
    );
    const ax = zoneBounds.center[0] + Math.cos(zoneAngleSeed) * Math.min(anchorDist, usableHalfW);
    const az = zoneBounds.center[2] + Math.sin(zoneAngleSeed) * Math.min(anchorDist, usableHalfD);
    if (fitsWithinZoneBounds(ax, az, radius, zoneBounds, margin)) return [ax, az];
  }
  return null;
}

export function findEnemyPosition(
  params: FindEnemyPositionParams,
): readonly [number, number] | null {
  const {
    zoneBounds,
    radius,
    margin,
    padding,
    zoneAngleSeed,
    placedOccupied,
    reservedAreas,
    preferBackHalf = false,
  } = params;
  const usableHalfW = Math.max(0, zoneBounds.width / 2 - margin - radius);
  const usableHalfD = Math.max(0, zoneBounds.depth / 2 - margin - radius);
  const hasObstacles = placedOccupied.length > 0 || reservedAreas.length > 0;
  if (!hasObstacles) {
    const quick = findUnobstructedAnchor(params, usableHalfW, usableHalfD);
    if (quick !== null) return quick;
  }

  const candidates = buildZoneCandidates(
    zoneBounds,
    usableHalfW,
    usableHalfD,
    radius,
    zoneAngleSeed,
  );
  const idealClearance = Math.max(0.32, radius * 1.4);
  let bestScore = -Infinity;
  let best: readonly [number, number] | null = null;
  for (const [cx, cz] of candidates) {
    if (!fitsWithinZoneBounds(cx, cz, radius, zoneBounds, margin)) continue;
    if (collidesWithReservedArea(cx, cz, radius, reservedAreas, padding)) continue;
    if (collidesWithOccupied(cx, cz, radius, placedOccupied, padding)) continue;
    const distToCenter = Math.hypot(cx - zoneBounds.center[0], cz - zoneBounds.center[2]);
    const minClearance = hasObstacles
      ? computeMinClearance(cx, cz, radius, placedOccupied, reservedAreas)
      : idealClearance;
    const backHalfBonus = preferBackHalf ? (zoneBounds.center[2] - cz) * 0.35 : 0;
    const score = Math.min(minClearance, idealClearance) - distToCenter * 0.08 + backHalfBonus;
    if (score > bestScore) {
      bestScore = score;
      best = [cx, cz];
    }
  }
  if (best !== null) return best;
  return params.placementsCount === 0
    ? findRelaxedFallbackPoint(zoneBounds, margin, radius, placedOccupied, reservedAreas)
    : null;
}
