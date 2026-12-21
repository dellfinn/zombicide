import type {
  BoardFloorPlan,
  BoardGridMetrics,
  FloorCategory,
  WorldVec3,
  ZoneFloorSpec,
} from "./contractTypes.ts";
import { globalZoneCoordToWorldXZ } from "./layoutMath.ts";

export const ROAD_NETWORK_Y = 0.0015 as const;
export const ROAD_TEXTURE_BASE_URL = "/textures/floor/roads" as const;

export const ROAD_VARIANT_IDS = [
  "road_cobble_straight",
  "road_cobble_curve",
  "road_cobble_tee",
  "road_cobble_cross",
  "road_cobble_to_dirt",
  "road_cobble_moss_alley",
] as const;

export type RoadVariantId = (typeof ROAD_VARIANT_IDS)[number];
export type RoadExteriorCategory = "street" | "spawn" | "exit";

export const ROAD_MASK_NORTH = 1 as const;
export const ROAD_MASK_EAST = 2 as const;
export const ROAD_MASK_SOUTH = 4 as const;
export const ROAD_MASK_WEST = 8 as const;

export interface RoadPbrUrls {
  readonly albedo: string;
  readonly normal: string;
  readonly roughness: string;
}

export interface RoadVariantResolution {
  readonly variantId: RoadVariantId;
  readonly rotationY: number;
}

export interface RoadNetworkPlacement {
  readonly zoneId: string;
  readonly globalX: number;
  readonly globalY: number;
  readonly category: RoadExteriorCategory;
  readonly adjacencyMask: number;
  readonly variantId: RoadVariantId;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly width: number;
  readonly depth: number;
  readonly textures: RoadPbrUrls;
}

const EXTERIOR_ROAD_CATEGORIES: ReadonlySet<FloorCategory> = new Set(["street", "spawn", "exit"]);
const MOSS_ALLEY_THRESHOLD_PERCENT = 25;

const FIXED_ROAD_RESOLUTIONS: Readonly<Record<number, RoadVariantResolution>> = {
  0: { variantId: "road_cobble_cross", rotationY: 0 },
  [ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST]: {
    variantId: "road_cobble_cross",
    rotationY: 0,
  },
  [ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST]: {
    variantId: "road_cobble_tee",
    rotationY: 0,
  },
  [ROAD_MASK_NORTH | ROAD_MASK_SOUTH | ROAD_MASK_WEST]: {
    variantId: "road_cobble_tee",
    rotationY: -Math.PI / 2,
  },
  [ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_WEST]: {
    variantId: "road_cobble_tee",
    rotationY: Math.PI,
  },
  [ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_SOUTH]: {
    variantId: "road_cobble_tee",
    rotationY: Math.PI / 2,
  },
  [ROAD_MASK_EAST | ROAD_MASK_SOUTH]: { variantId: "road_cobble_curve", rotationY: 0 },
  [ROAD_MASK_NORTH | ROAD_MASK_EAST]: { variantId: "road_cobble_curve", rotationY: Math.PI / 2 },
  [ROAD_MASK_NORTH | ROAD_MASK_WEST]: { variantId: "road_cobble_curve", rotationY: Math.PI },
  [ROAD_MASK_SOUTH | ROAD_MASK_WEST]: { variantId: "road_cobble_curve", rotationY: -Math.PI / 2 },
  [ROAD_MASK_NORTH]: { variantId: "road_cobble_to_dirt", rotationY: 0 },
  [ROAD_MASK_EAST]: { variantId: "road_cobble_to_dirt", rotationY: -Math.PI / 2 },
  [ROAD_MASK_SOUTH]: { variantId: "road_cobble_to_dirt", rotationY: Math.PI },
  [ROAD_MASK_WEST]: { variantId: "road_cobble_to_dirt", rotationY: Math.PI / 2 },
};

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

function hashFnv1a32(input: string, seed = 0): number {
  let hash = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`;
}

function quantizedMidpointKey(midpointGlobalX: number, midpointGlobalY: number): string {
  return `${Math.round(midpointGlobalX * 2)},${Math.round(midpointGlobalY * 2)}`;
}

function canonicalPairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function isExteriorRoadCategory(category: FloorCategory): category is RoadExteriorCategory {
  return EXTERIOR_ROAD_CATEGORIES.has(category);
}

export function getRoadVariantPbrUrls(
  variantId: RoadVariantId,
  baseUrl: string = ROAD_TEXTURE_BASE_URL,
): RoadPbrUrls {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return {
    albedo: `${normalizedBase}/${variantId}_albedo.webp`,
    normal: `${normalizedBase}/${variantId}_normal.webp`,
    roughness: `${normalizedBase}/${variantId}_roughness.webp`,
  };
}

export function resolveRoadVariantAndRotation(
  adjacencyMask: number,
  zoneId: string,
  seed = 0,
  baseVariantId?: string,
): RoadVariantResolution {
  const mask = adjacencyMask & 0b1111;
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_SOUTH) || mask === (ROAD_MASK_EAST | ROAD_MASK_WEST)) {
    const useMossAlley =
      baseVariantId === "street_cobble_moss" ||
      hashFnv1a32(zoneId, seed) % 100 < MOSS_ALLEY_THRESHOLD_PERCENT;
    return {
      variantId: useMossAlley ? "road_cobble_moss_alley" : "road_cobble_straight",
      rotationY: mask === (ROAD_MASK_NORTH | ROAD_MASK_SOUTH) ? 0 : Math.PI / 2,
    };
  }
  const fixed: RoadVariantResolution | undefined = FIXED_ROAD_RESOLUTIONS[mask];
  return fixed ?? { variantId: "road_cobble_cross", rotationY: 0 };
}

function collectBlockedEdges(plan: BoardFloorPlan): {
  readonly blockedPairs: ReadonlySet<string>;
  readonly blockedMidpoints: ReadonlySet<string>;
} {
  const blockedPairs = new Set<string>();
  const blockedMidpoints = new Set<string>();
  for (const transition of plan.transitions) {
    if (transition.kind !== "cutaway-wall-trim") continue;
    if (transition.toZoneId !== null && transition.toZoneId !== "") {
      blockedPairs.add(canonicalPairKey(transition.fromZoneId, transition.toZoneId));
    }
    blockedMidpoints.add(
      quantizedMidpointKey(transition.midpointGlobalX, transition.midpointGlobalY),
    );
  }
  return { blockedPairs, blockedMidpoints };
}

function computeZoneRoadMask(
  zone: ZoneFloorSpec,
  exteriorByCoord: ReadonlyMap<string, ZoneFloorSpec>,
  blockedPairs: ReadonlySet<string>,
  blockedMidpoints: ReadonlySet<string>,
): number {
  const offsets: readonly (readonly [number, number, number])[] = [
    [0, -1, ROAD_MASK_NORTH],
    [1, 0, ROAD_MASK_EAST],
    [0, 1, ROAD_MASK_SOUTH],
    [-1, 0, ROAD_MASK_WEST],
  ];
  let mask = 0;
  for (const [dx, dy, bit] of offsets) {
    const neighbor = exteriorByCoord.get(coordKey(zone.globalX + dx, zone.globalY + dy));
    if (!neighbor) continue;
    if (blockedPairs.has(canonicalPairKey(zone.zoneId, neighbor.zoneId))) continue;
    if (
      blockedMidpoints.has(quantizedMidpointKey(zone.globalX + dx * 0.5, zone.globalY + dy * 0.5))
    )
      continue;
    mask |= bit;
  }
  return mask;
}

function buildRoadPlacement(
  zone: ZoneFloorSpec,
  category: RoadExteriorCategory,
  mask: number,
  resolvedSeed: number,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  cellSize: number,
): RoadNetworkPlacement {
  const { variantId, rotationY } = resolveRoadVariantAndRotation(
    mask,
    zone.zoneId,
    resolvedSeed,
    zone.variantId,
  );
  const [worldX, worldZ] = globalZoneCoordToWorldXZ(
    zone.globalX,
    zone.globalY,
    boardMetrics,
    gridSize,
  );
  return {
    zoneId: zone.zoneId,
    globalX: zone.globalX,
    globalY: zone.globalY,
    category,
    adjacencyMask: mask,
    variantId,
    position: [worldX, ROAD_NETWORK_Y, worldZ],
    rotationY: cleanZero(rotationY),
    width: cellSize,
    depth: cellSize,
    textures: getRoadVariantPbrUrls(variantId),
  };
}

export function computeRoadNetworkPlacements(
  plan: BoardFloorPlan,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  seed?: number,
): readonly RoadNetworkPlacement[] {
  if (!Number.isFinite(boardMetrics.tileSize) || boardMetrics.tileSize <= 0) {
    throw new Error(`boardMetrics.tileSize inválido: ${String(boardMetrics.tileSize)}`);
  }
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`);
  }

  const resolvedSeed = seed ?? plan.seed ?? 0;
  const cellSize = boardMetrics.tileSize / gridSize;
  const exteriorZones = plan.zones.filter((zone) => isExteriorRoadCategory(zone.category));
  if (exteriorZones.length === 0) return [];

  const exteriorByCoord = new Map(exteriorZones.map((z) => [coordKey(z.globalX, z.globalY), z]));
  const { blockedPairs, blockedMidpoints } = collectBlockedEdges(plan);

  const placements: RoadNetworkPlacement[] = [];
  for (const zone of exteriorZones) {
    if (!isExteriorRoadCategory(zone.category)) continue;
    const mask = computeZoneRoadMask(zone, exteriorByCoord, blockedPairs, blockedMidpoints);
    placements.push(
      buildRoadPlacement(zone, zone.category, mask, resolvedSeed, boardMetrics, gridSize, cellSize),
    );
  }
  return placements;
}
