import type { OccupiedSlot, ReservedZoneArea, WorldVec3, ZoneWorldBounds } from "./types";

export function pointInPolygonXZ(x: number, z: number, polygon: readonly WorldVec3[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const zi = polygon[i][2];
    const xj = polygon[j][0];
    const zj = polygon[j][2];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function fitsWithinZoneBounds(
  x: number,
  z: number,
  radius: number,
  bounds: ZoneWorldBounds,
  margin: number,
): boolean {
  const halfW = Math.max(0, bounds.width / 2 - margin - radius);
  const halfD = Math.max(0, bounds.depth / 2 - margin - radius);
  if (
    Math.abs(x - bounds.center[0]) > halfW + 1e-6 ||
    Math.abs(z - bounds.center[2]) > halfD + 1e-6
  ) {
    return false;
  }
  if (bounds.polygon && bounds.polygon.length >= 3) {
    return pointInPolygonXZ(x, z, bounds.polygon);
  }
  return true;
}

export function collidesWithOccupied(
  x: number,
  z: number,
  radius: number,
  occupied: readonly OccupiedSlot[],
  padding: number,
): boolean {
  for (const slot of occupied) {
    const dx = x - slot.position[0];
    const dz = z - slot.position[2];
    const minDist = radius + slot.radius + padding;
    if (dx * dx + dz * dz < minDist * minDist - 1e-6) return true;
  }
  return false;
}

export function collidesWithReservedArea(
  x: number,
  z: number,
  radius: number,
  reservedAreas: readonly ReservedZoneArea[],
  padding: number,
): boolean {
  for (const area of reservedAreas) {
    if (area.kind === "circle") {
      const dx = x - area.center[0];
      const dz = z - area.center[2];
      const minDist = radius + area.radius + padding;
      if (dx * dx + dz * dz < minDist * minDist - 1e-6) return true;
    } else {
      const halfW = area.width / 2 + radius + padding;
      const halfD = area.depth / 2 + radius + padding;
      if (
        Math.abs(x - area.center[0]) < halfW - 1e-6 &&
        Math.abs(z - area.center[2]) < halfD - 1e-6
      ) {
        return true;
      }
    }
  }
  return false;
}

export function computeMinClearance(
  x: number,
  z: number,
  radius: number,
  occupied: readonly OccupiedSlot[],
  reservedAreas: readonly ReservedZoneArea[],
): number {
  let minClearance = Infinity;
  for (const slot of occupied) {
    const clearance =
      Math.hypot(x - slot.position[0], z - slot.position[2]) - (radius + slot.radius);
    if (clearance < minClearance) minClearance = clearance;
  }
  for (const area of reservedAreas) {
    const clearance =
      area.kind === "circle"
        ? Math.hypot(x - area.center[0], z - area.center[2]) - (radius + area.radius)
        : Math.hypot(
            Math.max(0, Math.abs(x - area.center[0]) - area.width / 2),
            Math.max(0, Math.abs(z - area.center[2]) - area.depth / 2),
          ) - radius;
    if (clearance < minClearance) minClearance = clearance;
  }
  return minClearance;
}
