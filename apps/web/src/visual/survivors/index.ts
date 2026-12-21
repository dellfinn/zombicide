// Componentes 3D públicos
export { SurvivorMiniature } from "./SurvivorMiniature";
export { SurvivorGroup, SurvivorsLayer } from "./SurvivorGroup";
export { SurvivorIndicators, ZoneCrowdBadge } from "./SurvivorIndicators";
export { ProceduralSurvivorMesh } from "./ProceduralSurvivorMesh";
export { GltfSurvivorModel } from "./GltfSurvivorModel";

// Utilitários puros (layout de zona, estado visual, animações e recursos WebGL)
export {
  assignEntitiesToZoneSlots,
  buildSurvivorOccupiedSlotsByZone,
  computeZoneSlotOffsets,
  type SurvivorOccupiedSlot,
} from "./zoneLayout";
export {
  adaptCharacterSheetToVisualState,
  computeAnimationSample,
  deriveShortTag,
  isValidModelUrl,
  resolveFacingRadians,
  resolveSurvivorVisualFlags,
} from "./visualState";
export {
  createProceduralResourcePool,
  disposeObject3DResources,
  type ProceduralGeometryLibrary,
  type ProceduralResourcePool,
} from "./proceduralAssets";

// Constantes, presets e fixtures
export {
  ANIMATION_DURATIONS_MS,
  DANGER_LEVEL_COLORS,
  DEFAULT_MINIATURE_BASE_HEIGHT,
  DEFAULT_MINIATURE_BASE_RADIUS,
  DEFAULT_PLAYER_COLORS,
  DEFAULT_SURVIVOR_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  MAX_CLICK_POINTER_DELTA,
  MINIATURE_BASE_Y,
  quarterTurnToRotationY,
  SURVIVOR_MODEL_PRESETS,
} from "./constants";
export { createCrowdedZoneFixture, SAMPLE_SURVIVOR_ENTRIES, SAMPLE_ZONE_BOUNDS } from "./fixtures";

// Contratos TypeScript
export type {
  AnimationTransformSample,
  AssignedZoneLayoutResult,
  AssignedZoneSlot,
  CharacterSheetViewCompatible,
  ModelLoadStatus,
  QuarterTurn,
  ResolvedSurvivorVisualFlags,
  SurvivorAnimationEvent,
  SurvivorAnimationKind,
  SurvivorArchetype,
  SurvivorDangerLevel,
  SurvivorGroupProps,
  SurvivorInteractionHandlers,
  SurvivorLabelMode,
  SurvivorMiniatureProps,
  SurvivorModelSpec,
  SurvivorPalette,
  SurvivorsLayerProps,
  SurvivorVisualEntry,
  SurvivorVisualState,
  SurvivorWeaponVisual,
  WorldVec3,
  ZoneCrowdSummary,
  ZoneSlotLayoutOptions,
  ZoneSlotLayoutResult,
  ZoneSlotOffset,
  ZoneWorldBounds,
} from "./types";
