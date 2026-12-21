import type { AssembledZoneLayout } from "../../../../../../packages/engine/board/types.ts";
import type {
  Connection,
  Direction,
  ZoneCategory,
} from "../../../../../../packages/engine/navigation/types.ts";
import type {
  EdgeCardinalDirection,
  FloorCategory,
  FloorTextureManifest,
  FloorVariantSpec,
  MaterialFamily,
} from "./types.ts";

export const FNV1A_32_OFFSET_BASIS = 0x811c9dc5;
export const FNV1A_32_PRIME = 0x01000193;

export interface RoomAssignment {
  readonly roomGroupId: string;
  readonly materialFamily: MaterialFamily;
}

const OPPOSITE_CARDINAL_DIRECTION: Readonly<Record<EdgeCardinalDirection, EdgeCardinalDirection>> =
  {
    north: "south",
    east: "west",
    south: "north",
    west: "east",
  };

export function fnv1a32(input: string, seed: number = FNV1A_32_OFFSET_BASIS): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.codePointAt(i) ?? 0;
    hash = Math.imul(hash, FNV1A_32_PRIME) >>> 0;
  }
  return hash >>> 0;
}

export function mixBits32(hash: number): number {
  let h = hash >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function hashToUnitFloat(hash: number): number {
  return mixBits32(hash) / 0x100000000;
}

export function pickWeightedVariant(
  pool: readonly FloorVariantSpec[],
  hash: number,
): FloorVariantSpec {
  if (pool.length === 1) {
    return pool[0];
  }
  let totalWeight = 0;
  for (const item of pool) {
    totalWeight += item.weight > 0 ? item.weight : 1;
  }
  let target = hashToUnitFloat(hash) * totalWeight;
  for (const item of pool) {
    const w = item.weight > 0 ? item.weight : 1;
    if (target < w) {
      return item;
    }
    target -= w;
  }
  return pool.at(-1) ?? pool[0];
}

const NORMALIZED_FLOOR_CATEGORY: Readonly<Record<ZoneCategory, FloorCategory>> = {
  street: "street",
  building: "building",
  corridor: "corridor",
  vault: "vault",
  spawn: "spawn",
  exit: "exit",
  room: "street",
};

export function normalizeFloorCategory(category: ZoneCategory): FloorCategory {
  return NORMALIZED_FLOOR_CATEGORY[category];
}

export function makeCanonicalZonePairKey(zoneA: string, zoneB: string): string {
  return zoneA < zoneB ? `${zoneA}<->${zoneB}` : `${zoneB}<->${zoneA}`;
}

export function makeInternalEdgeKey(zoneA: string, zoneB: string): string {
  return `edge:${makeCanonicalZonePairKey(zoneA, zoneB)}`;
}

export function makeOuterEdgeKey(zoneId: string, direction: EdgeCardinalDirection): string {
  return `outer:${zoneId}:${direction}`;
}

export function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`;
}

export function isCardinalDirection(dir: Direction | undefined): dir is EdgeCardinalDirection {
  return dir === "north" || dir === "east" || dir === "south" || dir === "west";
}

export function oppositeCardinalDirection(dir: EdgeCardinalDirection): EdgeCardinalDirection {
  return OPPOSITE_CARDINAL_DIRECTION[dir];
}

function compareLayoutsRowMajor(a: AssembledZoneLayout, b: AssembledZoneLayout): number {
  if (a.globalY !== b.globalY) {
    return a.globalY - b.globalY;
  }
  if (a.globalX !== b.globalX) {
    return a.globalX - b.globalX;
  }
  return a.zoneId.localeCompare(b.zoneId);
}

export function sortLayoutsRowMajor(
  layouts: readonly AssembledZoneLayout[],
): AssembledZoneLayout[] {
  const result: AssembledZoneLayout[] = [];
  for (const layout of layouts) {
    let idx = result.length;
    while (idx > 0 && compareLayoutsRowMajor(result[idx - 1], layout) > 0) {
      result[idx] = result[idx - 1];
      idx -= 1;
    }
    result[idx] = layout;
  }
  return result;
}

function sortStringsLexicographically(values: readonly string[]): string[] {
  const result: string[] = [];
  for (const value of values) {
    let idx = result.length;
    while (idx > 0 && result[idx - 1].localeCompare(value) > 0) {
      result[idx] = result[idx - 1];
      idx -= 1;
    }
    result[idx] = value;
  }
  return result;
}

function buildOpenBuildingAdjacency(
  categoryByZone: ReadonlyMap<string, FloorCategory>,
  connections: readonly Connection[],
): ReadonlyMap<string, readonly string[]> {
  const raw = new Map<string, string[]>();
  for (const conn of connections) {
    if (
      conn.kind !== "open" ||
      categoryByZone.get(conn.from) !== "building" ||
      categoryByZone.get(conn.to) !== "building"
    ) {
      continue;
    }
    const listFrom = raw.get(conn.from) ?? [];
    listFrom.push(conn.to);
    raw.set(conn.from, listFrom);

    const listTo = raw.get(conn.to) ?? [];
    listTo.push(conn.from);
    raw.set(conn.to, listTo);
  }

  const sorted = new Map<string, readonly string[]>();
  for (const [zoneId, neighbors] of raw.entries()) {
    sorted.set(zoneId, sortStringsLexicographically(neighbors));
  }
  return sorted;
}

function collectBuildingFamilies(manifest: FloorTextureManifest): readonly MaterialFamily[] {
  const families: MaterialFamily[] = [];
  const seen = new Set<MaterialFamily>();
  for (const v of manifest.variants) {
    if (v.category === "building" && !seen.has(v.materialFamily)) {
      seen.add(v.materialFamily);
      families.push(v.materialFamily);
    }
  }
  return families.length > 0 ? families : ["wood-planks", "interior-stone"];
}

function collectConnectedComponent(
  startZoneId: string,
  adjacency: ReadonlyMap<string, readonly string[]>,
  visited: Set<string>,
): string[] {
  const component: string[] = [];
  const queue: string[] = [startZoneId];
  visited.add(startZoneId);

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) {
      break;
    }
    component.push(current);
    for (const next of adjacency.get(current) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return component;
}

/**
 * Agrupa zonas `building` conectadas por passagens `open` em componentes conexos
 * via BFS determinística e atribui uma família de material única por cômodo.
 */
export function assignBuildingRooms(
  sortedLayouts: readonly AssembledZoneLayout[],
  categoryByZone: ReadonlyMap<string, FloorCategory>,
  connections: readonly Connection[],
  manifest: FloorTextureManifest,
  missionId: string,
  seedOffset: number,
  missionSeed: number,
): ReadonlyMap<string, RoomAssignment> {
  const adjacency = buildOpenBuildingAdjacency(categoryByZone, connections);
  const availableFamilies = collectBuildingFamilies(manifest);
  const assignments = new Map<string, RoomAssignment>();
  const visited = new Set<string>();

  for (const layout of sortedLayouts) {
    if (categoryByZone.get(layout.zoneId) !== "building" || visited.has(layout.zoneId)) {
      continue;
    }
    const component = collectConnectedComponent(layout.zoneId, adjacency, visited);
    const roomGroupId = `room:${layout.globalX}_${layout.globalY}:${layout.zoneId}`;
    const familyHash = fnv1a32(
      `${missionId}|${seedOffset}|room-family|${roomGroupId}`,
      missionSeed,
    );
    const materialFamily = availableFamilies[familyHash % availableFamilies.length];
    for (const memberId of component) {
      assignments.set(memberId, { roomGroupId, materialFamily });
    }
  }

  return assignments;
}
