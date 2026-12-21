import type {
  AssignedZoneLayoutResult,
  AssignedZoneSlot,
  WorldVec3,
  ZoneCrowdSummary,
  ZoneSlotLayoutOptions,
  ZoneSlotLayoutResult,
  ZoneSlotOffset,
  ZoneWorldBounds,
} from "./types";
import { solveLayoutForCount, type CandidateLayout } from "./zoneLayoutGeometry.ts";

const DEFAULT_BASE_RADIUS = 0.42;
const DEFAULT_EDGE_MARGIN = 0.08;
const DEFAULT_MIN_GAP = 0.05;
const DEFAULT_MIN_SCALE = 0.65;
const DEFAULT_MAX_VISIBLE_SLOTS = 8;
const DEFAULT_CROWD_THRESHOLD = 5;

function sortStrings(items: readonly string[]): string[] {
  if (items.length <= 1) return [...items];
  const mid = Math.floor(items.length / 2);
  const left = sortStrings(items.slice(0, mid));
  const right = sortStrings(items.slice(mid));
  const merged: string[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] <= right[j]) merged.push(left[i++]);
    else merged.push(right[j++]);
  }
  return [...merged, ...left.slice(i), ...right.slice(j)];
}

function buildEmptyLayout(zoneId: string, safeRadius: number): ZoneSlotLayoutResult {
  return {
    slots: [],
    summary: {
      zoneId,
      totalCount: 0,
      visibleCount: 0,
      overflowCount: 0,
      isCrowded: false,
      badgeText: null,
      effectiveBaseRadius: safeRadius,
      minCenterDistance: Infinity,
    },
  };
}

function buildZoneSlots(
  safeCount: number,
  visibleCount: number,
  solved: CandidateLayout,
  zoneBounds: ZoneWorldBounds,
): ZoneSlotOffset[] {
  const slots: ZoneSlotOffset[] = [];
  for (let i = 0; i < safeCount; i++) {
    const isVisible = i < visibleCount;
    const [dx, dz] = isVisible ? solved.offsets[i] : [0, 0];
    const offset: WorldVec3 = [Number(dx.toFixed(4)), 0, Number(dz.toFixed(4))];
    const worldPosition: WorldVec3 = [
      Number((zoneBounds.center[0] + offset[0]).toFixed(4)),
      0,
      Number((zoneBounds.center[2] + offset[2]).toFixed(4)),
    ];
    slots.push({
      slotIndex: i,
      offset,
      worldPosition,
      scaleFactor: solved.scaleFactor,
      visible: isVisible,
    });
  }
  return slots;
}

function findBestZoneLayout(
  safeCount: number,
  zoneBounds: ZoneWorldBounds,
  safeRadius: number,
  options: ZoneSlotLayoutOptions,
): { visibleCount: number; solved: CandidateLayout } {
  const edgeMargin = Math.max(0, options.edgeMargin ?? DEFAULT_EDGE_MARGIN);
  const minGap = Math.max(0, options.minGap ?? DEFAULT_MIN_GAP);
  const minScale = Math.max(0.35, Math.min(1, options.minScaleFactor ?? DEFAULT_MIN_SCALE));
  const maxVisible = Math.max(1, Math.floor(options.maxVisibleSlots ?? DEFAULT_MAX_VISIBLE_SLOTS));
  const leaveRoom = Boolean(options.leaveRoomForEnemies);

  for (let visibleCount = Math.min(safeCount, maxVisible); visibleCount >= 1; visibleCount--) {
    const solved = solveLayoutForCount(
      visibleCount,
      zoneBounds,
      safeRadius,
      edgeMargin,
      minGap,
      minScale,
      leaveRoom,
    );
    if (solved !== null) return { visibleCount, solved };
  }
  return {
    visibleCount: 1,
    solved: { offsets: [[0, 0]], scaleFactor: minScale, minCenterDistance: Infinity },
  };
}

export function computeZoneSlotOffsets(
  count: number,
  zoneBounds: ZoneWorldBounds,
  baseRadius: number = DEFAULT_BASE_RADIUS,
  options: ZoneSlotLayoutOptions = {},
): ZoneSlotLayoutResult {
  const safeCount = Math.max(0, Math.floor(count));
  const safeRadius = Math.max(0.05, baseRadius);
  if (safeCount === 0) return buildEmptyLayout(zoneBounds.zoneId, safeRadius);

  const crowdThreshold = Math.max(2, Math.floor(options.crowdThreshold ?? DEFAULT_CROWD_THRESHOLD));
  const { visibleCount, solved } = findBestZoneLayout(safeCount, zoneBounds, safeRadius, options);
  const overflowCount = safeCount - visibleCount;
  const isCrowded = safeCount >= crowdThreshold || overflowCount > 0;
  const summary: ZoneCrowdSummary = {
    zoneId: zoneBounds.zoneId,
    totalCount: safeCount,
    visibleCount,
    overflowCount,
    isCrowded,
    badgeText: isCrowded ? String(safeCount) : null,
    effectiveBaseRadius: Number((safeRadius * solved.scaleFactor).toFixed(4)),
    minCenterDistance: Number.isFinite(solved.minCenterDistance)
      ? Number(solved.minCenterDistance.toFixed(4))
      : Infinity,
  };
  return { slots: buildZoneSlots(safeCount, visibleCount, solved, zoneBounds), summary };
}

export function assignEntitiesToZoneSlots(
  entityIds: readonly string[],
  zoneBounds: ZoneWorldBounds,
  baseRadius: number = DEFAULT_BASE_RADIUS,
  options: ZoneSlotLayoutOptions = {},
): AssignedZoneLayoutResult {
  const uniqueSorted = sortStrings(Array.from(new Set(entityIds)));
  const layout = computeZoneSlotOffsets(uniqueSorted.length, zoneBounds, baseRadius, options);
  const assignments: AssignedZoneSlot[] = [];
  const byEntityId: Record<string, AssignedZoneSlot> = {};

  for (let i = 0; i < uniqueSorted.length; i++) {
    const entityId = uniqueSorted[i];
    const slot = layout.slots[i];
    const assigned: AssignedZoneSlot = {
      entityId,
      slotIndex: slot.slotIndex,
      offset: slot.offset,
      worldPosition: slot.worldPosition,
      scaleFactor: slot.scaleFactor,
      visible: slot.visible,
    };
    assignments.push(assigned);
    byEntityId[entityId] = assigned;
  }

  return { assignments, byEntityId, summary: layout.summary };
}

export interface SurvivorOccupiedSlot {
  readonly id: string;
  readonly position: WorldVec3;
  readonly radius: number;
}

export function buildSurvivorOccupiedSlotsByZone(
  survivors: readonly { readonly state: { readonly entityId: string; readonly zoneId: string } }[],
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
  contestedZoneIds?: ReadonlySet<string>,
  baseRadius: number = 0.28,
  layoutOptions?: ZoneSlotLayoutOptions,
): Readonly<Record<string, readonly SurvivorOccupiedSlot[]>> {
  const idsByZone = new Map<string, string[]>();
  for (const entry of survivors) {
    const zoneId = entry.state.zoneId;
    if (!(zoneId in zoneBoundsById)) continue;
    const list = idsByZone.get(zoneId);
    if (list) list.push(entry.state.entityId);
    else idsByZone.set(zoneId, [entry.state.entityId]);
  }

  const occupiedByZone: Record<string, SurvivorOccupiedSlot[]> = {};
  for (const [zoneId, ids] of idsByZone.entries()) {
    const zoneBounds = zoneBoundsById[zoneId];
    const effectiveOptions: ZoneSlotLayoutOptions | undefined =
      contestedZoneIds?.has(zoneId) === true
        ? { ...layoutOptions, leaveRoomForEnemies: true }
        : layoutOptions;
    const layout = assignEntitiesToZoneSlots(ids, zoneBounds, baseRadius, effectiveOptions);
    occupiedByZone[zoneId] = layout.assignments
      .filter((slot) => slot.visible)
      .map((slot) => ({
        id: slot.entityId,
        position: slot.worldPosition,
        radius: Math.max(0.22, Number((baseRadius * slot.scaleFactor).toFixed(4))),
      }));
  }
  return occupiedByZone;
}
