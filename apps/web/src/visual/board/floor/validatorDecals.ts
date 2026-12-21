import { normalizeFloorCategory } from "./resolver.ts";
import {
  FLOOR_DECAL_MAX_OFFSET,
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  type BoardFloorPlan,
  type FloorDecalPlacement,
  type FloorDecalSpec,
  type FloorPlanViolation,
  type ZoneFloorSpec,
} from "./types.ts";

function validateDecalGeometry(decal: FloorDecalPlacement, violations: FloorPlanViolation[]): void {
  if (decal.elevationY !== FLOOR_DECAL_Y || decal.elevationY >= FLOOR_NAVIGATION_OVERLAY_MIN_Y) {
    violations.push({
      code: "INVALID_DECAL_ELEVATION",
      zoneId: decal.zoneId,
      decalId: decal.id,
      message: `Decalque "${decal.id}" possui elevationY=${decal.elevationY}; esperado exatamente ${FLOOR_DECAL_Y}.`,
    });
  }
  if (
    Math.abs(decal.offsetU) > FLOOR_DECAL_MAX_OFFSET + 1e-9 ||
    Math.abs(decal.offsetV) > FLOOR_DECAL_MAX_OFFSET + 1e-9
  ) {
    violations.push({
      code: "INVALID_DECAL_OFFSET",
      zoneId: decal.zoneId,
      decalId: decal.id,
      message: `Decalque "${decal.id}" fora do intervalo [-${FLOOR_DECAL_MAX_OFFSET}, ${FLOOR_DECAL_MAX_OFFSET}]: (${decal.offsetU}, ${decal.offsetV}).`,
    });
  }
}

function validateDecalDoorExclusions(
  decal: FloorDecalPlacement,
  zone: ZoneFloorSpec,
  plan: BoardFloorPlan,
  violations: FloorPlanViolation[],
): void {
  const globalX = zone.globalX + decal.offsetU;
  const globalY = zone.globalY + decal.offsetV;
  for (const ex of plan.doorExclusions) {
    const dist = Math.hypot(globalX - ex.centerGlobalX, globalY - ex.centerGlobalY);
    if (dist <= ex.radiusZones) {
      violations.push({
        code: "DECAL_IN_DOOR_EXCLUSION",
        zoneId: zone.zoneId,
        doorId: ex.doorId,
        decalId: decal.id,
        message: `Decalque "${decal.id}" invade a zona de exclusão da porta "${ex.doorId}" (distância ${dist.toFixed(3)} <= raio ${ex.radiusZones}).`,
      });
    }
  }
}

export function validateDecals(
  plan: BoardFloorPlan,
  zoneById: ReadonlyMap<string, ZoneFloorSpec>,
  decalById: ReadonlyMap<string, FloorDecalSpec>,
  violations: FloorPlanViolation[],
): void {
  for (const decal of plan.decals) {
    validateDecalGeometry(decal, violations);

    const decalSpec = decalById.get(decal.decalId);
    const zone = zoneById.get(decal.zoneId);
    if (!decalSpec) {
      violations.push({
        code: "UNKNOWN_DECAL_ID",
        zoneId: decal.zoneId,
        decalId: decal.id,
        message: `Decalque "${decal.id}" referencia decalId desconhecido "${decal.decalId}".`,
      });
    } else if (zone) {
      const normalizedCat = normalizeFloorCategory(zone.category);
      if (!decalSpec.allowedCategories.includes(normalizedCat)) {
        violations.push({
          code: "DECAL_CATEGORY_MISMATCH",
          zoneId: zone.zoneId,
          decalId: decal.id,
          message: `Decalque "${decal.decalId}" não é permitido na categoria "${normalizedCat}" da zona "${zone.zoneId}".`,
        });
      }
    }

    if (zone) {
      validateDecalDoorExclusions(decal, zone, plan, violations);
    }
  }
}
