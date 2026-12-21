/* oxlint-disable max-lines-per-function -- Algoritmos determinísticos BFS e Dijkstra de menor caminho */
import { getNeighbors } from "./connections.ts";
import { compareIds, getZone } from "./graph.ts";
import type {
  Connection,
  NavigationGraph,
  PathfindingOptions,
  PathResult,
  Zone,
  ZoneId,
} from "./types.ts";

const UNREACHABLE_RESULT: PathResult = {
  reachable: false,
  path: [],
  distance: -1,
  totalCost: Number.POSITIVE_INFINITY,
};

function comparePaths(a: readonly ZoneId[], b: readonly ZoneId[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const cmp = compareIds(a[i], b[i]);
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}

function isTraversable(
  graph: NavigationGraph,
  connection: Connection,
  fromZone: Zone,
  toZone: Zone,
  options: PathfindingOptions,
  blockedSet: ReadonlySet<ZoneId>,
): boolean {
  if (blockedSet.has(toZone.id)) {
    return false;
  }

  if (options.canTraverse) {
    return options.canTraverse(connection, fromZone, toZone);
  }

  if (connection.passage === "open") {
    return true;
  }

  if (connection.doorId !== undefined) {
    const door = graph.doors[connection.doorId];
    if (door?.state === "closed" && options.allowClosedDoors === true) {
      return true;
    }
    if (door?.state === "locked" && options.allowLockedDoors === true) {
      return true;
    }
  }

  return false;
}

function getEdgeCost(
  connection: Connection,
  fromZone: Zone,
  toZone: Zone,
  options: PathfindingOptions,
): number {
  if (options.costFn) {
    const computed = options.costFn(connection, fromZone, toZone);
    return Number.isFinite(computed) && computed >= 0 ? computed : Number.POSITIVE_INFINITY;
  }
  return Number.isFinite(connection.cost) && connection.cost >= 0 ? connection.cost : 1;
}

function hasNonUniformCosts(graph: NavigationGraph, options: PathfindingOptions): boolean {
  if (options.costFn) return true;
  for (const conn of Object.values(graph.connections)) {
    if (conn.cost !== 1) return true;
  }
  return false;
}

function runBfs(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: PathfindingOptions,
  blockedSet: ReadonlySet<ZoneId>,
): PathResult {
  const visited = new Set<ZoneId>([fromZoneId]);
  const queue: { zoneId: ZoneId; path: readonly ZoneId[]; totalCost: number }[] = [
    { zoneId: fromZoneId, path: [fromZoneId], totalCost: 0 },
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    if (!Object.hasOwn(graph.zones, current.zoneId)) continue;
    const fromZone = graph.zones[current.zoneId];

    const neighbors = getNeighbors(graph, current.zoneId);
    for (const neighbor of neighbors) {
      const nextZoneId = neighbor.zone.id;
      if (visited.has(nextZoneId)) continue;
      if (
        !isTraversable(graph, neighbor.connection, fromZone, neighbor.zone, options, blockedSet)
      ) {
        continue;
      }

      const stepCost = getEdgeCost(neighbor.connection, fromZone, neighbor.zone, options);
      const nextCost = current.totalCost + stepCost;
      if (options.maxCost !== undefined && nextCost > options.maxCost) {
        continue;
      }

      const nextPath = [...current.path, nextZoneId];
      if (nextZoneId === toZoneId) {
        return {
          reachable: true,
          path: nextPath,
          distance: nextPath.length - 1,
          totalCost: nextCost,
        };
      }

      visited.add(nextZoneId);
      queue.push({ zoneId: nextZoneId, path: nextPath, totalCost: nextCost });
    }
  }

  return UNREACHABLE_RESULT;
}

function runDijkstra(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: PathfindingOptions,
  blockedSet: ReadonlySet<ZoneId>,
): PathResult {
  interface QueueNode {
    readonly zoneId: ZoneId;
    readonly cost: number;
    readonly path: readonly ZoneId[];
  }

  const bestCost = new Map<ZoneId, number>([[fromZoneId, 0]]);
  const bestPath = new Map<ZoneId, readonly ZoneId[]>([[fromZoneId, [fromZoneId]]]);
  const finalized = new Set<ZoneId>();
  const frontier: QueueNode[] = [{ zoneId: fromZoneId, cost: 0, path: [fromZoneId] }];

  while (frontier.length > 0) {
    frontier.sort((a, b) => {
      if (a.cost !== b.cost) return a.cost - b.cost;
      if (a.path.length !== b.path.length) return a.path.length - b.path.length;
      return comparePaths(a.path, b.path);
    });

    const current = frontier.shift();
    if (!current) break;
    if (finalized.has(current.zoneId)) continue;
    finalized.add(current.zoneId);

    if (current.zoneId === toZoneId) {
      return {
        reachable: true,
        path: current.path,
        distance: current.path.length - 1,
        totalCost: current.cost,
      };
    }

    if (!Object.hasOwn(graph.zones, current.zoneId)) continue;
    const fromZone = graph.zones[current.zoneId];

    const neighbors = getNeighbors(graph, current.zoneId);
    for (const neighbor of neighbors) {
      const nextZoneId = neighbor.zone.id;
      if (finalized.has(nextZoneId)) continue;
      if (
        !isTraversable(graph, neighbor.connection, fromZone, neighbor.zone, options, blockedSet)
      ) {
        continue;
      }

      const stepCost = getEdgeCost(neighbor.connection, fromZone, neighbor.zone, options);
      if (!Number.isFinite(stepCost)) continue;

      const nextCost = current.cost + stepCost;
      if (options.maxCost !== undefined && nextCost > options.maxCost) {
        continue;
      }

      const nextPath = [...current.path, nextZoneId];
      const prevBest = bestCost.get(nextZoneId);
      const prevPath = bestPath.get(nextZoneId);

      const isBetter =
        prevBest === undefined ||
        nextCost < prevBest ||
        (nextCost === prevBest &&
          prevPath !== undefined &&
          (nextPath.length < prevPath.length ||
            (nextPath.length === prevPath.length && comparePaths(nextPath, prevPath) < 0)));

      if (isBetter) {
        bestCost.set(nextZoneId, nextCost);
        bestPath.set(nextZoneId, nextPath);
        frontier.push({ zoneId: nextZoneId, cost: nextCost, path: nextPath });
      }
    }
  }

  return UNREACHABLE_RESULT;
}

export function findShortestPath(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: PathfindingOptions = {},
): PathResult {
  if (!getZone(graph, fromZoneId) || !getZone(graph, toZoneId)) {
    return UNREACHABLE_RESULT;
  }

  const blockedSet = new Set<ZoneId>(options.blockedZoneIds ?? []);
  if (fromZoneId === toZoneId) {
    return {
      reachable: true,
      path: [fromZoneId],
      distance: 0,
      totalCost: 0,
    };
  }

  if (blockedSet.has(toZoneId)) {
    return UNREACHABLE_RESULT;
  }

  const algorithm = options.algorithm ?? "auto";
  const useDijkstra =
    algorithm === "dijkstra" || (algorithm === "auto" && hasNonUniformCosts(graph, options));

  return useDijkstra
    ? runDijkstra(graph, fromZoneId, toZoneId, options, blockedSet)
    : runBfs(graph, fromZoneId, toZoneId, options, blockedSet);
}

export function getDistance(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: PathfindingOptions = {},
): number | null {
  const result = findShortestPath(graph, fromZoneId, toZoneId, options);
  return result.reachable ? result.distance : null;
}
