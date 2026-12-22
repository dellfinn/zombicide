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
import {
  collidesWithOccupied,
  collidesWithReservedArea,
  fitsWithinZoneBounds,
} from "./coreLayoutGeometry.ts";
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
  ReservedZoneArea,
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
  extra?: {
    readonly facingRadians?: number;
    readonly stackCount?: number;
    readonly stackedEnemyIds?: readonly string[];
  },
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
    facingRadians:
      extra?.facingRadians ??
      Number((((deterministicHash(enemy.id) % 12) / 12) * Math.PI * 2).toFixed(4)),
    slotIndex,
    ...(extra?.stackCount !== undefined ? { stackCount: extra.stackCount } : {}),
    ...(extra?.stackedEnemyIds !== undefined ? { stackedEnemyIds: extra.stackedEnemyIds } : {}),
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
    stackByType: options.stackByType === true,
    preferBackHalf:
      options.preferBackHalf ??
      (options.stackByType === true &&
        options.occupiedSlots !== undefined &&
        options.occupiedSlots.length > 0),
  };
}

function tryStackedFormationPoint(params: {
  readonly zoneBounds: ZoneWorldBounds;
  readonly index: number;
  readonly totalReps: number;
  readonly radius: number;
  readonly margin: number;
  readonly padding: number;
  readonly preferBackHalf: boolean;
  readonly placedOccupied: readonly OccupiedSlot[];
  readonly reservedAreas: readonly ReservedZoneArea[];
}): readonly [number, number] | null {
  const {
    zoneBounds,
    index,
    totalReps,
    radius,
    margin,
    padding,
    preferBackHalf,
    placedOccupied,
    reservedAreas,
  } = params;
  const usableHalfW = Math.max(0, zoneBounds.width / 2 - margin - radius);
  const usableHalfD = Math.max(0, zoneBounds.depth / 2 - margin - radius);
  const [cx0, , cz0] = zoneBounds.center;

  let dx = 0;
  let dz = preferBackHalf ? -usableHalfD * 0.56 : 0;

  if (totalReps === 1) {
    dx = 0;
  } else if (totalReps <= 3) {
    const spread = Math.min(usableHalfW * 0.88, Math.max(radius * 2.4, usableHalfW * 0.72));
    const t = (index / (totalReps - 1)) * 2 - 1;
    dx = t * spread;
  } else {
    const topCount = Math.ceil(totalReps / 2);
    const isTop = index < topCount;
    const rowCount = isTop ? topCount : totalReps - topCount;
    const col = isTop ? index : index - topCount;
    const t = rowCount === 1 ? 0 : (col / (rowCount - 1)) * 2 - 1;
    const spread = Math.min(usableHalfW * 0.9, Math.max(radius * 2.1, usableHalfW * 0.78));
    dx = t * spread;
    dz = preferBackHalf
      ? isTop
        ? -usableHalfD * 0.74
        : -usableHalfD * 0.2
      : isTop
        ? -usableHalfD * 0.42
        : usableHalfD * 0.42;
  }

  const candX = cx0 + dx;
  const candZ = cz0 + dz;
  if (
    fitsWithinZoneBounds(candX, candZ, radius, zoneBounds, margin) &&
    !collidesWithReservedArea(candX, candZ, radius, reservedAreas, padding) &&
    !collidesWithOccupied(candX, candZ, radius, placedOccupied, padding)
  ) {
    return [candX, candZ];
  }
  return null;
}

function placeStackedByType(
  zoneBounds: ZoneWorldBounds,
  sortedEnemies: readonly EnemyLayoutInput[],
  options: ComputeEnemySlotOffsetsOptions,
  config: ReturnType<typeof resolveSlotLayoutConfig>,
): { readonly placements: EnemySlotPlacement[]; readonly hiddenEnemyIds: string[] } {
  const groups = new Map<string, EnemyLayoutInput[]>();
  const groupOrder: string[] = [];
  for (const enemy of sortedEnemies) {
    const existing = groups.get(enemy.typeId);
    if (existing) {
      existing.push(enemy);
    } else {
      groups.set(enemy.typeId, [enemy]);
      groupOrder.push(enemy.typeId);
    }
  }

  const placements: EnemySlotPlacement[] = [];
  const hiddenEnemyIds: string[] = [];
  const placedOccupied: OccupiedSlot[] = [...(options.occupiedSlots ?? [])];
  const zoneAngleSeed = (deterministicHash(zoneBounds.zoneId) % 360) * (Math.PI / 180);
  const totalReps = Math.min(groupOrder.length, config.maxVisible);

  for (const typeId of groupOrder) {
    const group = groups.get(typeId) ?? [];
    if (group.length === 0) continue;
    const rep = group[0];
    const stackedIds = group.map((item) => item.id);
    for (let k = 1; k < group.length; k += 1) {
      hiddenEnemyIds.push(group[k].id);
    }

    const radius = rep.baseRadius ?? getEnemyVisualSpec(rep.typeId).baseRadius;
    const found =
      placements.length >= config.maxVisible
        ? null
        : (tryStackedFormationPoint({
            zoneBounds,
            index: placements.length,
            totalReps,
            radius,
            margin: config.margin,
            padding: config.padding,
            preferBackHalf: config.preferBackHalf,
            placedOccupied,
            reservedAreas: config.reservedAreas,
          }) ??
          findEnemyPosition({
            zoneBounds,
            radius,
            margin: config.margin,
            padding: config.padding,
            zoneAngleSeed,
            totalEnemies: totalReps,
            placementsCount: placements.length,
            placedOccupied,
            reservedAreas: config.reservedAreas,
            preferBackHalf: config.preferBackHalf,
          }));

    if (found === null) {
      hiddenEnemyIds.push(rep.id);
      continue;
    }

    const placement = buildEnemyPlacement(rep, zoneBounds, found, radius, placements.length, {
      facingRadians: 0,
      stackCount: group.length,
      stackedEnemyIds: stackedIds,
    });
    placements.push(placement);
    placedOccupied.push({ id: rep.id, position: placement.worldPosition, radius });
  }

  return { placements, hiddenEnemyIds };
}

function placeSortedEnemies(
  zoneBounds: ZoneWorldBounds,
  sortedEnemies: readonly EnemyLayoutInput[],
  options: ComputeEnemySlotOffsetsOptions,
  config: ReturnType<typeof resolveSlotLayoutConfig>,
): { readonly placements: EnemySlotPlacement[]; readonly hiddenEnemyIds: string[] } {
  if (config.stackByType) {
    return placeStackedByType(zoneBounds, sortedEnemies, options, config);
  }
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
            preferBackHalf: config.preferBackHalf,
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
  const badgeAnchorZ = zoneBounds.center[2];
  const badgeAnchorY = config.stackByType ? 0.14 : Number((maxBodyHeight + 0.55).toFixed(3));
  const showStackedBadge =
    config.stackByType && (crowdSummary.byType.length >= 2 || crowdSummary.totalCount >= 2);
  return {
    zoneId: zoneBounds.zoneId,
    placements,
    hiddenEnemyIds,
    crowdSummary,
    showCrowdBadge: showStackedBadge || hiddenEnemyIds.length > 0 || crowdSummary.isCrowded,
    badgeAnchor: [zoneBounds.center[0], badgeAnchorY, badgeAnchorZ],
  };
}
