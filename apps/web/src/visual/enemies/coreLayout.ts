import {
  CORE_MINIATURE_BASE_Y,
  DEFAULT_CROWD_THRESHOLD,
  DEFAULT_MAX_VISIBLE_MINIATURES,
  DEFAULT_SLOT_PADDING,
  DEFAULT_ZONE_MARGIN,
  compareIdsDeterministically,
  deterministicHash,
  getEnemyVisualSpec,
  mergeSort,
  resolveEnemyArchetype,
} from "./coreArchetypes.ts";
import { findEnemyPosition } from "./coreLayoutPlacement.ts";
import type {
  ComputeEnemySlotOffsetsOptions,
  EnemyCrowdSummary,
  EnemyCrowdTypeCount,
  EnemyDefinitionLike,
  EnemyLayoutInput,
  EnemySlotPlacement,
  EnemyZoneLayoutResult,
  OccupiedSlot,
  ZoneWorldBounds,
} from "./types";

export function summarizeEnemyCrowd(
  enemies: readonly Pick<EnemyLayoutInput, "id" | "typeId">[],
  definitions?: Readonly<Record<string, EnemyDefinitionLike>>,
  crowdThreshold: number = DEFAULT_CROWD_THRESHOLD,
): EnemyCrowdSummary {
  const countsByType = new Map<string, number>();
  for (const enemy of enemies) {
    countsByType.set(enemy.typeId, (countsByType.get(enemy.typeId) ?? 0) + 1);
  }
  const unsorted: EnemyCrowdTypeCount[] = [...countsByType.entries()].map(([typeId, count]) => {
    const spec = getEnemyVisualSpec(typeId);
    return {
      typeId,
      archetype: spec.archetype,
      label: definitions?.[typeId]?.name ?? spec.label,
      shortLabel: spec.shortLabel,
      count,
      color: spec.palette.baseRing,
    };
  });
  const byType = mergeSort(unsorted, (a, b) => {
    const prioDiff = getEnemyVisualSpec(b.typeId).priority - getEnemyVisualSpec(a.typeId).priority;
    return prioDiff !== 0 ? prioDiff : compareIdsDeterministically(a.typeId, b.typeId);
  });
  const totalCount = enemies.length;
  const badgeLabel =
    totalCount > 0
      ? `×${totalCount} (${byType.map((e) => `${e.count}${e.shortLabel}`).join(" · ")})`
      : "";
  return { totalCount, byType, isCrowded: totalCount > crowdThreshold, badgeLabel };
}

function buildEnemyPlacement(
  enemy: EnemyLayoutInput,
  zoneBounds: ZoneWorldBounds,
  found: readonly [number, number],
  radius: number,
  slotIndex: number,
): EnemySlotPlacement {
  const localDx = Number((found[0] - zoneBounds.center[0]).toFixed(4));
  const localDz = Number((found[1] - zoneBounds.center[2]).toFixed(4));
  return {
    enemyId: enemy.id,
    typeId: enemy.typeId,
    archetype: resolveEnemyArchetype(enemy.typeId),
    worldPosition: [
      Number((zoneBounds.center[0] + localDx).toFixed(4)),
      CORE_MINIATURE_BASE_Y,
      Number((zoneBounds.center[2] + localDz).toFixed(4)),
    ],
    localOffset: [localDx, localDz],
    baseRadius: radius,
    facingRadians: Number((((deterministicHash(enemy.id) % 12) / 12) * Math.PI * 2).toFixed(4)),
    slotIndex,
  };
}

function resolveSlotLayoutConfig(
  zoneBounds: ZoneWorldBounds,
  options: ComputeEnemySlotOffsetsOptions,
) {
  return {
    maxVisible: Math.max(1, options.maxVisibleMiniatures ?? DEFAULT_MAX_VISIBLE_MINIATURES),
    crowdThreshold: Math.max(1, options.crowdThreshold ?? DEFAULT_CROWD_THRESHOLD),
    margin:
      options.margin !== undefined
        ? Math.max(0, options.margin)
        : Math.min(DEFAULT_ZONE_MARGIN, Math.min(zoneBounds.width, zoneBounds.depth) * 0.08),
    padding: Math.max(0, options.padding ?? DEFAULT_SLOT_PADDING),
    reservedAreas: options.reservedAreas ?? [],
  };
}

function placeSortedEnemies(
  zoneBounds: ZoneWorldBounds,
  sortedEnemies: readonly EnemyLayoutInput[],
  options: ComputeEnemySlotOffsetsOptions,
  config: ReturnType<typeof resolveSlotLayoutConfig>,
): { readonly placements: EnemySlotPlacement[]; readonly hiddenEnemyIds: string[] } {
  const placements: EnemySlotPlacement[] = [];
  const hiddenEnemyIds: string[] = [];
  const placedOccupied: OccupiedSlot[] = [...(options.occupiedSlots ?? [])];
  const zoneAngleSeed = (deterministicHash(zoneBounds.zoneId) % 360) * (Math.PI / 180);

  for (const enemy of sortedEnemies) {
    const radius = enemy.baseRadius ?? getEnemyVisualSpec(enemy.typeId).baseRadius;
    const found =
      placements.length >= config.maxVisible
        ? null
        : findEnemyPosition({
            zoneBounds,
            radius,
            margin: config.margin,
            padding: config.padding,
            zoneAngleSeed,
            totalEnemies: sortedEnemies.length,
            placementsCount: placements.length,
            placedOccupied,
            reservedAreas: config.reservedAreas,
          });
    if (found === null) {
      hiddenEnemyIds.push(enemy.id);
      continue;
    }
    const placement = buildEnemyPlacement(enemy, zoneBounds, found, radius, placements.length);
    placements.push(placement);
    placedOccupied.push({ id: enemy.id, position: placement.worldPosition, radius });
  }
  return { placements, hiddenEnemyIds };
}

export function computeEnemySlotOffsets(
  zoneBounds: ZoneWorldBounds,
  enemies: readonly EnemyLayoutInput[],
  options: ComputeEnemySlotOffsetsOptions = {},
): EnemyZoneLayoutResult {
  const config = resolveSlotLayoutConfig(zoneBounds, options);
  const crowdSummary = summarizeEnemyCrowd(enemies, options.definitions, config.crowdThreshold);
  if (enemies.length === 0) {
    return {
      zoneId: zoneBounds.zoneId,
      placements: [],
      hiddenEnemyIds: [],
      crowdSummary,
      showCrowdBadge: false,
      badgeAnchor: [zoneBounds.center[0], 1.85, zoneBounds.center[2]],
    };
  }
  const sortedEnemies = mergeSort(enemies, (a, b) => {
    const prioDiff = getEnemyVisualSpec(b.typeId).priority - getEnemyVisualSpec(a.typeId).priority;
    return prioDiff !== 0 ? prioDiff : compareIdsDeterministically(a.id, b.id);
  });
  const { placements, hiddenEnemyIds } = placeSortedEnemies(
    zoneBounds,
    sortedEnemies,
    options,
    config,
  );
  const maxBodyHeight = placements.reduce(
    (acc, p) => Math.max(acc, getEnemyVisualSpec(p.typeId).bodyHeight),
    1.2,
  );
  return {
    zoneId: zoneBounds.zoneId,
    placements,
    hiddenEnemyIds,
    crowdSummary,
    showCrowdBadge: hiddenEnemyIds.length > 0 || crowdSummary.isCrowded,
    badgeAnchor: [
      zoneBounds.center[0],
      Number((maxBodyHeight + 0.55).toFixed(3)),
      zoneBounds.center[2],
    ],
  };
}
