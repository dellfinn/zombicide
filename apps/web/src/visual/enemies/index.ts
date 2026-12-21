export { EnemyMiniature, type EnemyMiniatureProps } from "./EnemyMiniature";
export { EnemyHordeGroup, type EnemyHordeGroupProps } from "./EnemyHordeGroup";

export {
  computeEnemySlotOffsets,
  summarizeEnemyCrowd,
  DEFAULT_MAX_VISIBLE_MINIATURES,
  DEFAULT_CROWD_THRESHOLD,
  DEFAULT_ZONE_MARGIN,
  DEFAULT_SLOT_PADDING,
} from "./layout";

export {
  ENEMY_ARCHETYPE_SPECS,
  resolveEnemyArchetype,
  getEnemyVisualSpec,
  quarterTurnToRadians,
} from "./archetypes";

export {
  sampleEnemyAnimation,
  DEFAULT_ANIMATION_DURATIONS,
  type SampleEnemyAnimationParams,
} from "./animation";

export {
  createEnemyAssetCache,
  disposeEnemyAssetCache,
  type EnemyAssetCache,
  type EnemyArchetypeMaterials,
  type EnemySharedGeometries,
} from "./geometryCache";

export {
  SAMPLE_ENEMY_DEFINITIONS,
  SAMPLE_ZONE_BOUNDS,
  SAMPLE_SURVIVOR_SLOTS,
  createFixtureHorde,
} from "./fixtures";

export {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  MINIATURE_BASE_Y,
  NAVIGATION_OVERLAY_MIN_Y,
  NAVIGATION_OVERLAY_MAX_Y,
  type WorldVec3,
  type QuarterTurn,
  type ZoneWorldBounds,
  type EnemyDefinitionLike,
  type EnemyStateLike,
  type ZoneViewModelLike,
  type EnemyArchetype,
  type EnemyPalette,
  type EnemyVisualSpec,
  type EnemyVisualState,
  type EnemyVisualTransition,
  type EnemyVisualInstance,
  type EnemyLayoutInput,
  type OccupiedSlot,
  type ReservedZoneArea,
  type ComputeEnemySlotOffsetsOptions,
  type EnemySlotPlacement,
  type EnemyCrowdTypeCount,
  type EnemyCrowdSummary,
  type EnemyZoneLayoutResult,
  type EnemySelectIntent,
  type EnemyHoverIntent,
  type EnemyAnimationSample,
} from "./types";
