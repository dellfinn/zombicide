export {
  CORE_DEFAULT_TILE_SIZE,
  CORE_DEFAULT_TILE_THICKNESS,
  CORE_MINIATURE_BASE_Y,
  DEFAULT_CROWD_THRESHOLD,
  DEFAULT_MAX_VISIBLE_MINIATURES,
  DEFAULT_SLOT_PADDING,
  DEFAULT_ZONE_MARGIN,
  ENEMY_ARCHETYPE_SPECS,
  getEnemyVisualSpec,
  quarterTurnToRadians,
  resolveEnemyArchetype,
} from "./coreArchetypes.ts";
export { computeEnemySlotOffsets, summarizeEnemyCrowd } from "./coreLayout.ts";
export {
  DEFAULT_ANIMATION_DURATIONS,
  sampleEnemyAnimation,
  type SampleEnemyAnimationParams,
} from "./coreAnimation.ts";
export {
  SAMPLE_ENEMY_DEFINITIONS,
  SAMPLE_SURVIVOR_SLOTS,
  SAMPLE_ZONE_BOUNDS,
  createFixtureHorde,
} from "./coreFixtures.ts";
