export {
  EXTERIOR_DOOR_EXCLUSION_RADIUS,
  FLOOR_DECAL_MAX_OFFSET,
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  INTERIOR_DOOR_EXCLUSION_RADIUS,
} from "./types.ts";

export type {
  BoardFloorPlan,
  DoorExclusionZone,
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorCategory,
  FloorDecalPlacement,
  FloorDecalSpec,
  FloorPlanValidationResult,
  FloorPlanViolation,
  FloorPlanViolationCode,
  FloorRenderMode,
  FloorRotationDeg,
  FloorTextureManifest,
  FloorVariantMetrics,
  FloorVariantSpec,
  MaterialFamily,
  ResolveBoardFloorPlanParams,
  ZoneFloorSpec,
} from "./types.ts";

export {
  DEFAULT_FLOOR_MANIFEST,
  FLOOR_CATEGORIES,
  FLOOR_MANIFEST_PUBLIC_PATH,
  MATERIAL_FAMILIES,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
  getEligibleVariantsForCategory,
  parseFloorManifest,
} from "./catalog.ts";

export {
  FNV1A_32_OFFSET_BASIS,
  FNV1A_32_PRIME,
  fnv1a32,
  makeCanonicalZonePairKey,
  makeInternalEdgeKey,
  makeOuterEdgeKey,
  normalizeFloorCategory,
  resolveBoardFloorPlan,
} from "./resolver.ts";

export { validateFloorPlan } from "./validator.ts";

export {
  DEFAULT_GAME_FLOOR_RENDER_MODE,
  buildAssembledBoardFromMatch,
  resolveMatchFloorPlan,
  type MatchFloorSource,
} from "./matchAdapter.ts";
