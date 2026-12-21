import {
  DEFAULT_NAVIGATION_THEME,
  getAccessibilityCue,
  getDoorAccessibilityCue,
  resolveRoleColor,
} from "./theme.ts";
import type {
  DoorOverlayVisual,
  LineOfSightOverlayVisual,
  NavigationTheme,
  NavigationVisualInput,
  NavigationVisualModel,
  NavigationVisualRole,
  PathOverlayVisual,
  WorldVec3,
  ZoneId,
  ZoneViewModel,
  ZoneVisualState,
  ZoneWorldBounds,
} from "./types.ts";

const LAYER_Y_PATH_AND_LOS = 0.046;
const LAYER_Y_MARKER_AND_DOOR = 0.056;

function sortDoorsById(doors: readonly DoorOverlayVisual[]): readonly DoorOverlayVisual[] {
  const out: DoorOverlayVisual[] = [];
  for (const door of doors) {
    let idx = out.length;
    while (idx > 0 && out[idx - 1].doorId.localeCompare(door.doorId) > 0) {
      idx -= 1;
    }
    out.splice(idx, 0, door);
  }
  return out;
}

function resolveZoneRole(
  zoneVm: ZoneViewModel,
  isBlocked: boolean,
  hovered: boolean,
  isOnPath: boolean,
  isInRange: boolean,
): NavigationVisualRole {
  if (isBlocked) return "blocked";
  if (zoneVm.selected) return "selected";
  if (hovered) return "inspect";
  if (isOnPath) return "path";
  if (zoneVm.isAccessibleDestination) return "allowed";
  if (isInRange) return "range";
  return "neutral";
}

function resolveZoneFillOpacity(
  selected: boolean,
  hovered: boolean,
  isShroudedNeutral: boolean,
  role: NavigationVisualRole,
  theme: NavigationTheme,
): number {
  if (selected) return theme.opacity.zoneFillSelected;
  if (hovered) return theme.opacity.zoneFillHover;
  if (isShroudedNeutral) return 0.38;
  return role === "neutral" ? 0 : theme.opacity.zoneFill;
}

interface ProjectionSets {
  readonly hoveredZoneId: ZoneId | null;
  readonly blockedSet: ReadonlySet<ZoneId>;
  readonly shroudedSet: ReadonlySet<ZoneId>;
  readonly rangeSet: ReadonlySet<ZoneId>;
  readonly pathStepByZone: ReadonlyMap<ZoneId, number>;
}

function buildZoneVisualState(
  zoneVm: ZoneViewModel,
  bounds: ZoneWorldBounds,
  input: NavigationVisualInput,
  theme: NavigationTheme,
  sets: ProjectionSets,
): ZoneVisualState {
  const hovered = sets.hoveredZoneId === zoneVm.zoneId;
  const isBlocked = sets.blockedSet.has(zoneVm.zoneId);
  const isInRange = sets.rangeSet.has(zoneVm.zoneId);
  const pathStepIndex = sets.pathStepByZone.get(zoneVm.zoneId) ?? null;
  const isOnPath = pathStepIndex !== null;
  const isShrouded = sets.shroudedSet.has(zoneVm.zoneId);
  const role = resolveZoneRole(zoneVm, isBlocked, hovered, isOnPath, isInRange);
  const isShroudedNeutral = isShrouded && role === "neutral";

  return {
    zoneId: zoneVm.zoneId,
    tileId: zoneVm.tileId,
    category: zoneVm.category,
    bounds,
    role,
    color: isShroudedNeutral ? "#09080b" : resolveRoleColor(role, theme),
    fillOpacity: resolveZoneFillOpacity(zoneVm.selected, hovered, isShroudedNeutral, role, theme),
    cue: getAccessibilityCue(role),
    selected: zoneVm.selected,
    hovered,
    isAccessibleDestination: zoneVm.isAccessibleDestination,
    isBlocked,
    isInRange,
    isOnPath,
    pathStepIndex,
    movementCost:
      input.movementCosts?.[zoneVm.zoneId] ?? (zoneVm.isAccessibleDestination ? 1 : null),
    hasClosedDoor: zoneVm.doors.some((d) => d.state === "closed"),
    hasLockedDoor: zoneVm.doors.some((d) => d.state === "locked"),
    isShrouded,
    isCrowded: zoneVm.isCrowded,
    crowdBadge: zoneVm.crowdBadge,
    totalMiniatures: zoneVm.totalMiniatures,
    entityIds: zoneVm.entityIds,
    enemyIds: zoneVm.enemyIds,
    doors: zoneVm.doors,
  };
}

function collectZoneDoors(
  zoneVm: ZoneViewModel,
  bounds: ZoneWorldBounds,
  zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>,
  theme: NavigationTheme,
  seenDoors: Map<string, DoorOverlayVisual>,
): void {
  for (const door of zoneVm.doors) {
    if (seenDoors.has(door.doorId)) continue;
    const targetBounds: ZoneWorldBounds | undefined = zoneBounds[door.connectsZoneId];
    const midX =
      targetBounds !== undefined
        ? (bounds.center[0] + targetBounds.center[0]) / 2
        : bounds.center[0];
    const midZ =
      targetBounds !== undefined
        ? (bounds.center[2] + targetBounds.center[2]) / 2
        : bounds.center[2];
    const doorColor =
      door.state === "closed"
        ? theme.colors.interaction
        : door.state === "locked"
          ? theme.colors.blocked
          : theme.colors.allowed;
    const orderedZones: readonly [ZoneId, ZoneId] =
      zoneVm.zoneId <= door.connectsZoneId
        ? [zoneVm.zoneId, door.connectsZoneId]
        : [door.connectsZoneId, zoneVm.zoneId];

    seenDoors.set(door.doorId, {
      doorId: door.doorId,
      state: door.state,
      zones: orderedZones,
      position: [midX, LAYER_Y_MARKER_AND_DOOR, midZ],
      color: doorColor,
      cue: getDoorAccessibilityCue(door.state),
      actionable: door.state === "closed",
    });
  }
}

function collectPathPoints(
  zoneIds: readonly ZoneId[],
  zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>,
): WorldVec3[] {
  const points: WorldVec3[] = [];
  for (const zId of zoneIds) {
    const b: ZoneWorldBounds | undefined = zoneBounds[zId];
    if (b !== undefined) points.push([b.center[0], LAYER_Y_PATH_AND_LOS, b.center[2]]);
  }
  return points;
}

function resolveLosBlockedPoint(
  input: NavigationVisualInput,
  points: readonly WorldVec3[],
): WorldVec3 | null {
  const los = input.lineOfSight;
  if (!los || los.visible) return null;
  const blockedZoneId = los.blockedBy?.zoneId;
  if (blockedZoneId !== undefined && blockedZoneId.length > 0) {
    const b: ZoneWorldBounds | undefined = input.zoneBounds[blockedZoneId];
    if (b !== undefined) return [b.center[0], LAYER_Y_MARKER_AND_DOOR, b.center[2]];
  }
  const last = points.at(-1);
  if (last !== undefined) return [last[0], LAYER_Y_MARKER_AND_DOOR, last[2]];
  const selectedId = input.boardView.selectedZone?.zoneId;
  if (selectedId !== undefined) {
    const b: ZoneWorldBounds | undefined = input.zoneBounds[selectedId];
    if (b !== undefined) return [b.center[0], LAYER_Y_MARKER_AND_DOOR, b.center[2]];
  }
  return null;
}

function buildPathAndLos(
  input: NavigationVisualInput,
  theme: NavigationTheme,
): {
  readonly path: PathOverlayVisual | null;
  readonly lineOfSight: LineOfSightOverlayVisual | null;
} {
  let path: PathOverlayVisual | null = null;
  if (input.pathPreview && input.pathPreview.path.length > 0) {
    const role: NavigationVisualRole = input.pathPreview.reachable ? "path" : "blocked";
    path = {
      reachable: input.pathPreview.reachable,
      zoneIds: input.pathPreview.path,
      points: collectPathPoints(input.pathPreview.path, input.zoneBounds),
      distance: input.pathPreview.distance,
      totalCost: input.pathPreview.totalCost,
      color: resolveRoleColor(role, theme),
      cue: getAccessibilityCue(role),
    };
  }
  let lineOfSight: LineOfSightOverlayVisual | null = null;
  if (input.lineOfSight) {
    const points = collectPathPoints(input.lineOfSight.path, input.zoneBounds);
    const losRole: NavigationVisualRole = input.lineOfSight.visible ? "los-clear" : "los-blocked";
    lineOfSight = {
      visible: input.lineOfSight.visible,
      zoneIds: input.lineOfSight.path,
      points,
      distance: input.lineOfSight.distance,
      blockedPoint: resolveLosBlockedPoint(input, points),
      blockedReason: input.lineOfSight.blockedBy?.reason ?? null,
      color: resolveRoleColor(losRole, theme),
      cue: getAccessibilityCue(losRole),
    };
  }
  return { path, lineOfSight };
}

export function projectNavigationOverlays(input: NavigationVisualInput): NavigationVisualModel {
  const theme = input.theme ?? DEFAULT_NAVIGATION_THEME;
  const hoveredZoneId = input.hoveredZoneId ?? null;
  const selectedEntityId = input.selectedEntityId ?? null;
  const blockedSet = new Set<ZoneId>(input.blockedZoneIds ?? []);
  const shroudedSet = new Set<ZoneId>(input.shroudedZoneIds ?? []);
  const rangeSet = new Set<ZoneId>(input.rangeZoneIds ?? []);
  const pathStepByZone = new Map<ZoneId, number>();
  if (input.pathPreview && input.pathPreview.reachable) {
    input.pathPreview.path.forEach((zId, idx) => {
      pathStepByZone.set(zId, idx);
    });
  }

  const zones: ZoneVisualState[] = [];
  const seenDoors = new Map<string, DoorOverlayVisual>();
  const sets: ProjectionSets = { hoveredZoneId, blockedSet, shroudedSet, rangeSet, pathStepByZone };

  for (const zoneVm of input.boardView.zones) {
    const bounds: ZoneWorldBounds | undefined = input.zoneBounds[zoneVm.zoneId];
    if (bounds === undefined) continue;
    zones.push(buildZoneVisualState(zoneVm, bounds, input, theme, sets));
    collectZoneDoors(zoneVm, bounds, input.zoneBounds, theme, seenDoors);
  }

  const { path, lineOfSight } = buildPathAndLos(input, theme);
  return {
    zones,
    doors: sortDoorsById([...seenDoors.values()]),
    path,
    lineOfSight,
    rangeZoneIds: [...rangeSet],
    hoveredZoneId,
    selectedZoneId: input.boardView.selectedZone?.zoneId ?? null,
    selectedEntityId,
  };
}
