import type { AssembledZoneLayout } from "../../../../../../packages/engine/board/types.ts";
import { DEFAULT_FLOOR_MANIFEST, getEligibleVariantsForCategory } from "./catalog.ts";
import {
  FNV1A_32_OFFSET_BASIS,
  FNV1A_32_PRIME,
  assignBuildingRooms,
  coordKey,
  fnv1a32,
  makeCanonicalZonePairKey,
  makeInternalEdgeKey,
  makeOuterEdgeKey,
  mixBits32,
  normalizeFloorCategory,
  pickWeightedVariant,
  sortLayoutsRowMajor,
  type RoomAssignment,
} from "./resolverCore.ts";
import { buildFloorDecals } from "./resolverDecals.ts";
import { buildTransitionsAndDoorExclusions } from "./resolverEdges.ts";
import {
  FLOOR_SURFACE_Y,
  type BoardFloorPlan,
  type FloorCategory,
  type FloorRotationDeg,
  type FloorTextureManifest,
  type FloorVariantSpec,
  type ResolveBoardFloorPlanParams,
  type ZoneFloorSpec,
} from "./types.ts";

export {
  FNV1A_32_OFFSET_BASIS,
  FNV1A_32_PRIME,
  fnv1a32,
  makeCanonicalZonePairKey,
  makeInternalEdgeKey,
  makeOuterEdgeKey,
  normalizeFloorCategory,
};

const ROTATIONS: readonly FloorRotationDeg[] = [0, 90, 180, 270];

function selectAntiRepetitionPool(
  eligiblePool: readonly FloorVariantSpec[],
  layout: AssembledZoneLayout,
  resolvedByCoord: ReadonlyMap<string, ZoneFloorSpec>,
): readonly FloorVariantSpec[] {
  if (eligiblePool.length < 2) {
    return eligiblePool;
  }
  const westNeighbor = resolvedByCoord.get(coordKey(layout.globalX - 1, layout.globalY));
  const northNeighbor = resolvedByCoord.get(coordKey(layout.globalX, layout.globalY - 1));
  const neighborIds = new Set<string>();
  if (westNeighbor) neighborIds.add(westNeighbor.variantId);
  if (northNeighbor) neighborIds.add(northNeighbor.variantId);
  const filtered = eligiblePool.filter((v) => !neighborIds.has(v.id));
  return filtered.length > 0 ? filtered : eligiblePool;
}

function resolveZoneFloorSpecs(params: {
  readonly sortedLayouts: readonly AssembledZoneLayout[];
  readonly categoryByZone: ReadonlyMap<string, FloorCategory>;
  readonly roomAssignments: ReadonlyMap<string, RoomAssignment>;
  readonly manifest: FloorTextureManifest;
  readonly missionId: string;
  readonly seedOffset: number;
  readonly missionSeed: number;
}): ZoneFloorSpec[] {
  const zones: ZoneFloorSpec[] = [];
  const resolvedByCoord = new Map<string, ZoneFloorSpec>();

  for (const layout of params.sortedLayouts) {
    const category = params.categoryByZone.get(layout.zoneId) ?? "street";
    const room = params.roomAssignments.get(layout.zoneId);
    const eligiblePool = getEligibleVariantsForCategory(
      category,
      params.manifest,
      room?.materialFamily,
    );
    const candidatePool = selectAntiRepetitionPool(eligiblePool, layout, resolvedByCoord);
    const keyBase = `${params.missionId}|${params.seedOffset}`;
    const posKey = `${layout.globalX},${layout.globalY}|${layout.zoneId}`;
    const chosenVariant = pickWeightedVariant(
      candidatePool,
      fnv1a32(`${keyBase}|variant|${posKey}`, params.missionSeed),
    );
    const d4Hash = mixBits32(fnv1a32(`${keyBase}|d4|${posKey}`, params.missionSeed));

    const zoneSpec: ZoneFloorSpec = {
      zoneId: layout.zoneId,
      tileInstanceId: layout.tileInstanceId,
      globalX: layout.globalX,
      globalY: layout.globalY,
      category,
      roomGroupId: room?.roomGroupId ?? null,
      materialFamily: room?.materialFamily ?? chosenVariant.materialFamily,
      variantId: chosenVariant.id,
      rotationDeg: ROTATIONS[d4Hash & 3],
      flipX: chosenVariant.allowMirror ? Boolean((d4Hash >>> 2) & 1) : false,
      flipY: chosenVariant.allowMirror ? Boolean((d4Hash >>> 3) & 1) : false,
      surfaceY: FLOOR_SURFACE_Y,
    };
    zones.push(zoneSpec);
    resolvedByCoord.set(coordKey(layout.globalX, layout.globalY), zoneSpec);
  }

  return zones;
}

function buildZoneLookupMaps(
  sortedLayouts: readonly AssembledZoneLayout[],
  assembledBoard: ResolveBoardFloorPlanParams["assembledBoard"],
) {
  const layoutByCoord = new Map<string, AssembledZoneLayout>();
  const categoryByZone = new Map<string, FloorCategory>();
  for (const layout of sortedLayouts) {
    layoutByCoord.set(coordKey(layout.globalX, layout.globalY), layout);
    categoryByZone.set(
      layout.zoneId,
      normalizeFloorCategory(assembledBoard.graph.zones[layout.zoneId]?.category ?? "street"),
    );
  }
  return { layoutByCoord, categoryByZone };
}

/**
 * Transforma deterministicamente o grafo montado pelo motor (`AssembledBoardResult`)
 * em um `BoardFloorPlan` auditável com variantes anti-repetição, coerência de cômodos,
 * simetria D4, gramática rígida de transições e decalques com exclusão de portas.
 */
export function resolveBoardFloorPlan(params: ResolveBoardFloorPlanParams): BoardFloorPlan {
  const { missionId, assembledBoard, manifest = DEFAULT_FLOOR_MANIFEST, seedOffset = 0 } = params;
  const missionSeed = fnv1a32(`${missionId}#${seedOffset}`);
  const connections = Object.values(assembledBoard.graph.connections);
  const doors = Object.values(assembledBoard.graph.doors);
  const sortedLayouts = sortLayoutsRowMajor(Object.values(assembledBoard.zonesLayout));
  const { layoutByCoord, categoryByZone } = buildZoneLookupMaps(sortedLayouts, assembledBoard);

  const roomAssignments = assignBuildingRooms(
    sortedLayouts,
    categoryByZone,
    connections,
    manifest,
    missionId,
    seedOffset,
    missionSeed,
  );
  const zones = resolveZoneFloorSpecs({
    sortedLayouts,
    categoryByZone,
    roomAssignments,
    manifest,
    missionId,
    seedOffset,
    missionSeed,
  });
  const { transitions, doorExclusions } = buildTransitionsAndDoorExclusions({
    sortedLayouts,
    layoutByCoord,
    categoryByZone,
    connections,
    doors,
  });
  const decals = buildFloorDecals({
    zones,
    manifest,
    doorExclusions,
    missionId,
    seedOffset,
    missionSeed,
  });

  return { missionId, seed: missionSeed, zones, transitions, decals, doorExclusions };
}
