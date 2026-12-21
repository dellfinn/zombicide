import type { AssembledZoneLayout } from "../../../../../../packages/engine/board/types.ts";
import type { Connection, Door } from "../../../../../../packages/engine/navigation/types.ts";
import {
  coordKey,
  isCardinalDirection,
  makeCanonicalZonePairKey,
  makeInternalEdgeKey,
  makeOuterEdgeKey,
  oppositeCardinalDirection,
} from "./resolverCore.ts";
import {
  EXTERIOR_DOOR_EXCLUSION_RADIUS,
  INTERIOR_DOOR_EXCLUSION_RADIUS,
  type DoorExclusionZone,
  type EdgeAxis,
  type EdgeCardinalDirection,
  type EdgeTransitionKind,
  type EdgeTransitionSpec,
  type FloorCategory,
} from "./types.ts";

const CARDINAL_OFFSETS: readonly {
  readonly direction: EdgeCardinalDirection;
  readonly dx: number;
  readonly dy: number;
  readonly axis: EdgeAxis;
}[] = [
  { direction: "north", dx: 0, dy: -1, axis: "horizontal" },
  { direction: "east", dx: 1, dy: 0, axis: "vertical" },
  { direction: "south", dx: 0, dy: 1, axis: "horizontal" },
  { direction: "west", dx: -1, dy: 0, axis: "vertical" },
];

interface ResolvedEdgeClassification {
  readonly kind: EdgeTransitionKind;
  readonly hasStep: boolean;
  readonly maxElevationY: number;
  readonly direction: EdgeCardinalDirection;
  readonly doorId?: string;
  readonly doorExclusionRadius?: number;
}

interface ClassifyEdgeParams {
  readonly fromCategory: FloorCategory;
  readonly toCategory: FloorCategory;
  readonly edgeDirection: EdgeCardinalDirection;
  readonly edgeKey: string;
  readonly connection: Connection | undefined;
  readonly door: Door | undefined;
}

function resolveStairsClassification(
  params: ClassifyEdgeParams,
  resolvedDoorId: string | undefined,
): ResolvedEdgeClassification {
  let stairsDirection: EdgeCardinalDirection = params.edgeDirection;
  if (isCardinalDirection(params.connection?.direction)) {
    stairsDirection = params.connection.direction;
  } else if (params.fromCategory === "vault" && params.toCategory !== "vault") {
    stairsDirection = oppositeCardinalDirection(params.edgeDirection);
  }
  const hasDoorId = resolvedDoorId !== undefined && resolvedDoorId !== "";
  return {
    kind: "stairs-module",
    hasStep: true,
    maxElevationY: 0.016,
    direction: stairsDirection,
    ...(hasDoorId
      ? { doorId: resolvedDoorId, doorExclusionRadius: EXTERIOR_DOOR_EXCLUSION_RADIUS }
      : {}),
  };
}

function resolveBuildingInternalClassification(
  linkKind: string,
  edgeDirection: EdgeCardinalDirection,
  edgeKey: string,
  resolvedDoorId: string | undefined,
): ResolvedEdgeClassification {
  if (linkKind === "open") {
    return {
      kind: "interior-arch",
      hasStep: false,
      maxElevationY: 0.012,
      direction: edgeDirection,
    };
  }
  if (linkKind === "door") {
    return {
      kind: "interior-door-threshold",
      hasStep: false,
      maxElevationY: 0.008,
      direction: edgeDirection,
      doorId: resolvedDoorId ?? `door:${edgeKey}`,
      doorExclusionRadius: INTERIOR_DOOR_EXCLUSION_RADIUS,
    };
  }
  return {
    kind: "interior-wall-trim",
    hasStep: false,
    maxElevationY: 0.016,
    direction: edgeDirection,
  };
}

function classifyInternalEdge(params: ClassifyEdgeParams): ResolvedEdgeClassification {
  const { fromCategory, toCategory, edgeDirection, edgeKey, connection, door } = params;
  const linkKind = connection?.kind ?? (door ? "door" : "wall");
  const resolvedDoorId =
    connection?.doorId ?? door?.id ?? (linkKind === "door" ? `door:${edgeKey}` : undefined);

  const isVaultEntrance =
    (fromCategory === "vault" || toCategory === "vault") &&
    fromCategory !== toCategory &&
    linkKind !== "wall";

  if (linkKind === "stairs" || isVaultEntrance) {
    return resolveStairsClassification(params, resolvedDoorId);
  }
  if (fromCategory === "building" && toCategory === "building") {
    return resolveBuildingInternalClassification(linkKind, edgeDirection, edgeKey, resolvedDoorId);
  }
  if (linkKind === "door") {
    return {
      kind: "door-threshold-step",
      hasStep: true,
      maxElevationY: 0.016,
      direction: edgeDirection,
      doorId: resolvedDoorId ?? `door:${edgeKey}`,
      doorExclusionRadius: EXTERIOR_DOOR_EXCLUSION_RADIUS,
    };
  }
  if (linkKind === "wall") {
    return {
      kind: "cutaway-wall-trim",
      hasStep: false,
      maxElevationY: 0.016,
      direction: edgeDirection,
    };
  }
  if (fromCategory === "building" || toCategory === "building") {
    return {
      kind: "interior-arch",
      hasStep: false,
      maxElevationY: 0.012,
      direction: edgeDirection,
    };
  }
  return { kind: "seamless-blend", hasStep: false, maxElevationY: 0, direction: edgeDirection };
}

function indexConnectionsByPair(
  connections: readonly Connection[],
): ReadonlyMap<string, Connection> {
  const map = new Map<string, Connection>();
  for (const conn of connections) {
    const key = makeCanonicalZonePairKey(conn.from, conn.to);
    const existing = map.get(key);
    if (
      !existing ||
      conn.kind === "stairs" ||
      (conn.kind === "door" && existing.kind !== "stairs")
    ) {
      map.set(key, conn);
    }
  }
  return map;
}

function indexDoorsByPair(doors: readonly Door[]): ReadonlyMap<string, Door> {
  const map = new Map<string, Door>();
  for (const door of doors) {
    map.set(makeCanonicalZonePairKey(door.zones[0], door.zones[1]), door);
  }
  return map;
}

function buildOuterTransition(
  layout: AssembledZoneLayout,
  offset: (typeof CARDINAL_OFFSETS)[number],
  midpointGlobalX: number,
  midpointGlobalY: number,
): EdgeTransitionSpec {
  return {
    edgeKey: makeOuterEdgeKey(layout.zoneId, offset.direction),
    kind: "outer-bevel-border",
    fromZoneId: layout.zoneId,
    toZoneId: null,
    axis: offset.axis,
    midpointGlobalX,
    midpointGlobalY,
    direction: offset.direction,
    hasStep: false,
    maxElevationY: 0,
  };
}

interface EdgePassContext {
  readonly layoutByCoord: ReadonlyMap<string, AssembledZoneLayout>;
  readonly categoryByZone: ReadonlyMap<string, FloorCategory>;
  readonly connectionByPair: ReadonlyMap<string, Connection>;
  readonly doorByPair: ReadonlyMap<string, Door>;
  readonly transitions: EdgeTransitionSpec[];
  readonly doorExclusions: DoorExclusionZone[];
}

function pushInternalTransition(
  ctx: EdgePassContext,
  layout: AssembledZoneLayout,
  neighbor: AssembledZoneLayout,
  fromCategory: FloorCategory,
  offset: (typeof CARDINAL_OFFSETS)[number],
  midX: number,
  midY: number,
): void {
  const pairKey = makeCanonicalZonePairKey(layout.zoneId, neighbor.zoneId);
  const edgeKey = makeInternalEdgeKey(layout.zoneId, neighbor.zoneId);
  const c = classifyInternalEdge({
    fromCategory,
    toCategory: ctx.categoryByZone.get(neighbor.zoneId) ?? "street",
    edgeDirection: offset.direction,
    edgeKey,
    connection: ctx.connectionByPair.get(pairKey),
    door: ctx.doorByPair.get(pairKey),
  });
  const hasDoorId = c.doorId !== undefined && c.doorId !== "";
  ctx.transitions.push({
    edgeKey,
    kind: c.kind,
    fromZoneId: layout.zoneId,
    toZoneId: neighbor.zoneId,
    axis: offset.axis,
    midpointGlobalX: midX,
    midpointGlobalY: midY,
    direction: c.direction,
    ...(hasDoorId ? { doorId: c.doorId } : {}),
    hasStep: c.hasStep,
    maxElevationY: c.maxElevationY,
  });
  if (hasDoorId && c.doorExclusionRadius !== undefined) {
    ctx.doorExclusions.push({
      doorId: c.doorId,
      edgeKey,
      centerGlobalX: midX,
      centerGlobalY: midY,
      radiusZones: c.doorExclusionRadius,
    });
  }
}

export function buildTransitionsAndDoorExclusions(params: {
  readonly sortedLayouts: readonly AssembledZoneLayout[];
  readonly layoutByCoord: ReadonlyMap<string, AssembledZoneLayout>;
  readonly categoryByZone: ReadonlyMap<string, FloorCategory>;
  readonly connections: readonly Connection[];
  readonly doors: readonly Door[];
}): {
  readonly transitions: EdgeTransitionSpec[];
  readonly doorExclusions: DoorExclusionZone[];
} {
  const ctx: EdgePassContext = {
    layoutByCoord: params.layoutByCoord,
    categoryByZone: params.categoryByZone,
    connectionByPair: indexConnectionsByPair(params.connections),
    doorByPair: indexDoorsByPair(params.doors),
    transitions: [],
    doorExclusions: [],
  };

  for (const layout of params.sortedLayouts) {
    const fromCategory = ctx.categoryByZone.get(layout.zoneId) ?? "street";
    for (const offset of CARDINAL_OFFSETS) {
      const neighbor = ctx.layoutByCoord.get(
        coordKey(layout.globalX + offset.dx, layout.globalY + offset.dy),
      );
      const midX = layout.globalX + offset.dx * 0.5;
      const midY = layout.globalY + offset.dy * 0.5;
      if (!neighbor) {
        ctx.transitions.push(buildOuterTransition(layout, offset, midX, midY));
      } else if (offset.direction === "east" || offset.direction === "south") {
        pushInternalTransition(ctx, layout, neighbor, fromCategory, offset, midX, midY);
      }
    }
  }

  return { transitions: ctx.transitions, doorExclusions: ctx.doorExclusions };
}
