import { fnv1a32, hashToUnitFloat, mixBits32 } from "./resolverCore.ts";
import {
  FLOOR_DECAL_MAX_OFFSET,
  FLOOR_DECAL_Y,
  type DoorExclusionZone,
  type FloorDecalPlacement,
  type FloorDecalSpec,
  type FloorTextureManifest,
  type ZoneFloorSpec,
} from "./types.ts";

function isInsideAnyDoorExclusion(
  globalX: number,
  globalY: number,
  doorExclusions: readonly DoorExclusionZone[],
): boolean {
  return doorExclusions.some(
    (ex) => Math.hypot(globalX - ex.centerGlobalX, globalY - ex.centerGlobalY) <= ex.radiusZones,
  );
}

function buildZoneDecalSlot(params: {
  readonly zone: ZoneFloorSpec;
  readonly slot: number;
  readonly eligibleDecals: readonly FloorDecalSpec[];
  readonly doorExclusions: readonly DoorExclusionZone[];
  readonly missionId: string;
  readonly seedOffset: number;
  readonly missionSeed: number;
}): FloorDecalPlacement | null {
  const { zone, slot, eligibleDecals, doorExclusions, missionId, seedOffset, missionSeed } = params;
  const slotSeed = `${missionId}|${seedOffset}|decal|${zone.zoneId}|${slot}`;
  const pickHash = mixBits32(fnv1a32(`${slotSeed}|pick`, missionSeed));
  const decalSpec = eligibleDecals[pickHash % eligibleDecals.length];
  const offsetU =
    (hashToUnitFloat(fnv1a32(`${slotSeed}|u`, missionSeed)) * 2 - 1) * FLOOR_DECAL_MAX_OFFSET;
  const offsetV =
    (hashToUnitFloat(fnv1a32(`${slotSeed}|v`, missionSeed)) * 2 - 1) * FLOOR_DECAL_MAX_OFFSET;

  if (isInsideAnyDoorExclusion(zone.globalX + offsetU, zone.globalY + offsetV, doorExclusions)) {
    return null;
  }

  const scale =
    decalSpec.minScale +
    hashToUnitFloat(fnv1a32(`${slotSeed}|scale`, missionSeed)) *
      (decalSpec.maxScale - decalSpec.minScale);
  const rotationRad = hashToUnitFloat(fnv1a32(`${slotSeed}|rot`, missionSeed)) * Math.PI * 2;

  return {
    id: `${zone.zoneId}:decal:${slot}:${decalSpec.id}`,
    decalId: decalSpec.id,
    zoneId: zone.zoneId,
    offsetU,
    offsetV,
    scale,
    rotationRad,
    opacity: decalSpec.opacity,
    elevationY: FLOOR_DECAL_Y,
  };
}

export function buildFloorDecals(params: {
  readonly zones: readonly ZoneFloorSpec[];
  readonly manifest: FloorTextureManifest;
  readonly doorExclusions: readonly DoorExclusionZone[];
  readonly missionId: string;
  readonly seedOffset: number;
  readonly missionSeed: number;
}): FloorDecalPlacement[] {
  const decals: FloorDecalPlacement[] = [];
  for (const zone of params.zones) {
    const eligibleDecals = params.manifest.decals.filter((d) =>
      d.allowedCategories.includes(zone.category),
    );
    if (eligibleDecals.length === 0) {
      continue;
    }
    const countHash = mixBits32(
      fnv1a32(
        `${params.missionId}|${params.seedOffset}|decal-count|${zone.globalX},${zone.globalY}|${zone.zoneId}`,
        params.missionSeed,
      ),
    );
    const desiredCount = countHash % 3;
    for (let slot = 0; slot < desiredCount; slot++) {
      const placement = buildZoneDecalSlot({
        zone,
        slot,
        eligibleDecals,
        doorExclusions: params.doorExclusions,
        missionId: params.missionId,
        seedOffset: params.seedOffset,
        missionSeed: params.missionSeed,
      });
      if (placement !== null) {
        decals.push(placement);
      }
    }
  }
  return decals;
}
