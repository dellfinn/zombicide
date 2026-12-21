import type { AssembledBoardResult } from "../../../../../../packages/engine/board/types.ts";

/** Superfície caminhável principal do tabuleiro (contrato vertical 3D). */
export const FLOOR_SURFACE_Y = 0 as const;

/** Camada vertical dos decalques de variação sobre o piso. */
export const FLOOR_DECAL_Y = 0.004 as const;

/** Cota vertical máxima permitida para soleiras, degraus e frisos de piso. */
export const FLOOR_TRANSITION_MAX_Y = 0.016 as const;

/** Cota mínima reservada para overlays de navegação (invariante compartilhado). */
export const FLOOR_NAVIGATION_OVERLAY_MIN_Y = 0.02 as const;

/** Raio padrão de exclusão de decalques em portas externas (em unidades de zona). */
export const EXTERIOR_DOOR_EXCLUSION_RADIUS = 0.42 as const;

/** Raio padrão de exclusão de decalques em portas internas (em unidades de zona). */
export const INTERIOR_DOOR_EXCLUSION_RADIUS = 0.35 as const;

/** Limite máximo absoluto de deslocamento U/V de um decalque relativo ao centro da zona. */
export const FLOOR_DECAL_MAX_OFFSET = 0.35 as const;

export type FloorRenderMode = "modular-pbr" | "reference-scan";

export type FloorCategory = "street" | "building" | "corridor" | "vault" | "spawn" | "exit";

export type MaterialFamily =
  | "cobblestone"
  | "packed-earth"
  | "wood-planks"
  | "interior-stone"
  | "carved-stone";

export type EdgeTransitionKind =
  | "seamless-blend"
  | "cutaway-wall-trim"
  | "door-threshold-step"
  | "interior-arch"
  | "interior-door-threshold"
  | "interior-wall-trim"
  | "stairs-module"
  | "outer-bevel-border";

export type FloorRotationDeg = 0 | 90 | 180 | 270;
export type EdgeAxis = "horizontal" | "vertical";
export type EdgeCardinalDirection = "north" | "east" | "south" | "west";

export interface FloorVariantMetrics {
  readonly meanLuminance: number;
  readonly meanSaturation: number;
  readonly maxEdgeSeamDelta: number;
}

export interface FloorVariantSpec {
  readonly id: string;
  readonly category: FloorCategory;
  readonly materialFamily: MaterialFamily;
  readonly weight: number;
  readonly allowMirror: boolean;
  readonly albedo: string;
  readonly normal: string;
  readonly roughness: string;
  readonly metrics?: FloorVariantMetrics;
}

export interface FloorDecalSpec {
  readonly id: string;
  readonly allowedCategories: readonly FloorCategory[];
  readonly albedo: string;
  readonly minScale: number;
  readonly maxScale: number;
  readonly opacity: number;
}

export interface FloorTextureManifest {
  readonly version: number;
  readonly resolution: number;
  readonly decalResolution: number;
  readonly texelScaleMeters: number;
  readonly variants: readonly FloorVariantSpec[];
  readonly decals: readonly FloorDecalSpec[];
}

export interface ZoneFloorSpec {
  readonly zoneId: string;
  readonly tileInstanceId: string;
  readonly globalX: number;
  readonly globalY: number;
  readonly category: FloorCategory;
  readonly roomGroupId: string | null;
  readonly materialFamily: MaterialFamily;
  readonly variantId: string;
  readonly rotationDeg: FloorRotationDeg;
  readonly flipX: boolean;
  readonly flipY: boolean;
  readonly surfaceY: 0;
}

export interface DoorExclusionZone {
  readonly doorId: string;
  readonly edgeKey: string;
  readonly centerGlobalX: number;
  readonly centerGlobalY: number;
  readonly radiusZones: number;
}

export interface EdgeTransitionSpec {
  readonly edgeKey: string;
  readonly kind: EdgeTransitionKind;
  readonly fromZoneId: string;
  readonly toZoneId: string | null;
  readonly axis: EdgeAxis;
  readonly midpointGlobalX: number;
  readonly midpointGlobalY: number;
  readonly direction: EdgeCardinalDirection;
  readonly doorId?: string;
  readonly hasStep: boolean;
  readonly maxElevationY: number;
}

export interface FloorDecalPlacement {
  readonly id: string;
  readonly decalId: string;
  readonly zoneId: string;
  readonly offsetU: number;
  readonly offsetV: number;
  readonly scale: number;
  readonly rotationRad: number;
  readonly opacity: number;
  readonly elevationY: number;
}

export interface BoardFloorPlan {
  readonly missionId: string;
  readonly seed: number;
  readonly zones: readonly ZoneFloorSpec[];
  readonly transitions: readonly EdgeTransitionSpec[];
  readonly decals: readonly FloorDecalPlacement[];
  readonly doorExclusions: readonly DoorExclusionZone[];
}

export interface ResolveBoardFloorPlanParams {
  readonly missionId: string;
  readonly assembledBoard: AssembledBoardResult;
  readonly manifest?: FloorTextureManifest;
  readonly seedOffset?: number;
}

export type FloorPlanViolationCode =
  | "MISSING_ZONE"
  | "EXTRA_ZONE"
  | "INVALID_ZONE_SURFACE_Y"
  | "UNKNOWN_VARIANT_ID"
  | "CATEGORY_VARIANT_MISMATCH"
  | "ROOM_COHERENCE_MISMATCH"
  | "ORTHOGONAL_VARIANT_REPETITION"
  | "INVALID_MIRROR_FLAG"
  | "DUPLICATE_EDGE_KEY"
  | "MISSING_DOOR_TRANSITION"
  | "MISSING_DOOR_EXCLUSION"
  | "INVALID_TRANSITION_ELEVATION"
  | "INVALID_TRANSITION_KIND"
  | "MISSING_OUTER_BORDER"
  | "DECAL_IN_DOOR_EXCLUSION"
  | "INVALID_DECAL_ELEVATION"
  | "INVALID_DECAL_OFFSET"
  | "UNKNOWN_DECAL_ID"
  | "DECAL_CATEGORY_MISMATCH";

export interface FloorPlanViolation {
  readonly code: FloorPlanViolationCode;
  readonly message: string;
  readonly zoneId?: string;
  readonly edgeKey?: string;
  readonly doorId?: string;
  readonly decalId?: string;
}

export interface FloorPlanValidationResult {
  readonly valid: boolean;
  readonly violations: readonly FloorPlanViolation[];
}
