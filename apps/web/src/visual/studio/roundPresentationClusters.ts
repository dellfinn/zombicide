import type { SoloEnemyMoveRecord } from "../../../../../packages/engine/singleplayer/index.ts";
import type { PresentationZonePosition } from "./roundPresentationTypes.ts";

export const DEFAULT_MOVEMENT_CLUSTER_RADIUS = 2.6;
export const DEFAULT_MOVEMENT_CLUSTER_MAX_SPAN = 4.0;

export interface MovementClusterOptions {
  readonly zonePositionsById?: Readonly<Record<string, PresentationZonePosition>>;
  readonly clusterRadius?: number;
  readonly maxSpan?: number;
}

export interface MovementCluster {
  readonly moves: readonly SoloEnemyMoveRecord[];
  readonly involvedZoneIds: readonly string[];
}

interface EdgeMoveGroup {
  readonly key: string;
  readonly fromZoneId: string;
  readonly toZoneId: string;
  readonly moves: SoloEnemyMoveRecord[];
  readonly points: readonly (readonly [number, number])[];
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly centerX: number;
  readonly centerZ: number;
}

interface MutableCluster {
  readonly moves: SoloEnemyMoveRecord[];
  readonly zoneIds: Set<string>;
  readonly points: (readonly [number, number])[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function resolveZoneXZ(
  zoneId: string,
  zonePositionsById: Readonly<Record<string, PresentationZonePosition>>,
): readonly [number, number] | null {
  if (!Object.hasOwn(zonePositionsById, zoneId)) return null;
  const center = zonePositionsById[zoneId].center;
  return [center[0], center[2]];
}

function buildEdgeMoveGroups(
  moves: readonly SoloEnemyMoveRecord[],
  zonePositionsById: Readonly<Record<string, PresentationZonePosition>>,
): { readonly positioned: EdgeMoveGroup[]; readonly unpositioned: SoloEnemyMoveRecord[] } {
  const byEdge = new Map<string, SoloEnemyMoveRecord[]>();
  for (const mv of moves) {
    const key = `${mv.fromZoneId}->${mv.toZoneId}`;
    const list = byEdge.get(key);
    if (list) list.push(mv);
    else byEdge.set(key, [mv]);
  }

  const positioned: EdgeMoveGroup[] = [];
  const unpositioned: SoloEnemyMoveRecord[] = [];

  for (const [key, groupMoves] of byEdge.entries()) {
    const first = groupMoves[0];
    const points: (readonly [number, number])[] = [];
    const fromPt = resolveZoneXZ(first.fromZoneId, zonePositionsById);
    const toPt = resolveZoneXZ(first.toZoneId, zonePositionsById);
    if (fromPt) points.push(fromPt);
    if (toPt) points.push(toPt);
    if (points.length === 0) {
      unpositioned.push(...groupMoves);
      continue;
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minZ = Number.POSITIVE_INFINITY;
    let maxZ = Number.NEGATIVE_INFINITY;
    for (const [x, z] of points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    positioned.push({
      key,
      fromZoneId: first.fromZoneId,
      toZoneId: first.toZoneId,
      moves: groupMoves,
      points,
      minX,
      maxX,
      minZ,
      maxZ,
      centerX: (minX + maxX) / 2,
      centerZ: (minZ + maxZ) / 2,
    });
  }

  positioned.sort((a, b) => {
    if (Math.abs(a.centerZ - b.centerZ) > 1e-6) return a.centerZ - b.centerZ;
    if (Math.abs(a.centerX - b.centerX) > 1e-6) return a.centerX - b.centerX;
    return a.key.localeCompare(b.key);
  });

  return { positioned, unpositioned };
}

function minPointDistanceXZ(
  pointsA: readonly (readonly [number, number])[],
  pointsB: readonly (readonly [number, number])[],
): number {
  let best = Number.POSITIVE_INFINITY;
  for (const [ax, az] of pointsA) {
    for (const [bx, bz] of pointsB) {
      const dist = Math.hypot(ax - bx, az - bz);
      if (dist < best) best = dist;
    }
  }
  return best;
}

function clusterCenterXZ(cluster: MutableCluster): readonly [number, number] {
  return [(cluster.minX + cluster.maxX) / 2, (cluster.minZ + cluster.maxZ) / 2];
}

function findBestMergeCluster(
  clusters: readonly MutableCluster[],
  group: EdgeMoveGroup,
  clusterRadius: number,
  maxSpan: number,
): MutableCluster | null {
  let bestCluster: MutableCluster | null = null;
  let bestCenterDist = Number.POSITIVE_INFINITY;

  for (const cluster of clusters) {
    const sharesZone = cluster.zoneIds.has(group.fromZoneId) || cluster.zoneIds.has(group.toZoneId);
    const nearEnough =
      sharesZone || minPointDistanceXZ(cluster.points, group.points) <= clusterRadius;
    if (!nearEnough) continue;

    const nextMinX = Math.min(cluster.minX, group.minX);
    const nextMaxX = Math.max(cluster.maxX, group.maxX);
    const nextMinZ = Math.min(cluster.minZ, group.minZ);
    const nextMaxZ = Math.max(cluster.maxZ, group.maxZ);
    const span = Math.max(nextMaxX - nextMinX, nextMaxZ - nextMinZ);
    if (span > maxSpan) continue;

    const [cx, cz] = clusterCenterXZ(cluster);
    const centerDist = Math.hypot(cx - group.centerX, cz - group.centerZ);
    if (centerDist < bestCenterDist) {
      bestCenterDist = centerDist;
      bestCluster = cluster;
    }
  }

  return bestCluster;
}

function orderClustersForCameraTravel(clusters: readonly MutableCluster[]): MutableCluster[] {
  if (clusters.length <= 2) return [...clusters];
  const [first, ...rest] = clusters;
  const remaining = [...rest];
  const ordered: MutableCluster[] = [first];
  let current = first;

  while (remaining.length > 0) {
    const [curX, curZ] = clusterCenterXZ(current);
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < remaining.length; i += 1) {
      const [candX, candZ] = clusterCenterXZ(remaining[i]);
      const dist = Math.hypot(candX - curX, candZ - curZ);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    current = next;
  }

  return ordered;
}

function collectInvolvedZones(moves: readonly SoloEnemyMoveRecord[]): readonly string[] {
  const zones = new Set<string>();
  for (const mv of moves) {
    zones.add(mv.fromZoneId);
    zones.add(mv.toZoneId);
  }
  return [...zones];
}

export function clusterMovementRecords(
  moves: readonly SoloEnemyMoveRecord[],
  options?: MovementClusterOptions,
): readonly MovementCluster[] {
  if (moves.length === 0) return [];
  const zonePositionsById = options?.zonePositionsById;
  if (!zonePositionsById) {
    return [{ moves, involvedZoneIds: collectInvolvedZones(moves) }];
  }

  const clusterRadius = options.clusterRadius ?? DEFAULT_MOVEMENT_CLUSTER_RADIUS;
  const maxSpan = options.maxSpan ?? DEFAULT_MOVEMENT_CLUSTER_MAX_SPAN;
  const { positioned, unpositioned } = buildEdgeMoveGroups(moves, zonePositionsById);

  if (positioned.length === 0) {
    return [{ moves, involvedZoneIds: collectInvolvedZones(moves) }];
  }

  const clusters: MutableCluster[] = [];
  for (const group of positioned) {
    const target = findBestMergeCluster(clusters, group, clusterRadius, maxSpan);
    if (target) {
      target.moves.push(...group.moves);
      target.zoneIds.add(group.fromZoneId);
      target.zoneIds.add(group.toZoneId);
      target.points.push(...group.points);
      target.minX = Math.min(target.minX, group.minX);
      target.maxX = Math.max(target.maxX, group.maxX);
      target.minZ = Math.min(target.minZ, group.minZ);
      target.maxZ = Math.max(target.maxZ, group.maxZ);
    } else {
      clusters.push({
        moves: [...group.moves],
        zoneIds: new Set([group.fromZoneId, group.toZoneId]),
        points: [...group.points],
        minX: group.minX,
        maxX: group.maxX,
        minZ: group.minZ,
        maxZ: group.maxZ,
      });
    }
  }

  const ordered = orderClustersForCameraTravel(clusters);
  const result: MovementCluster[] = ordered.map((c) => ({
    moves: c.moves,
    involvedZoneIds: [...c.zoneIds],
  }));

  if (unpositioned.length > 0) {
    result.push({
      moves: unpositioned,
      involvedZoneIds: collectInvolvedZones(unpositioned),
    });
  }

  return result;
}
