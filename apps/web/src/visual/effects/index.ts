export { DiceTrayOverlay } from './DiceTrayOverlay'
export { DoorMarker3D } from './DoorMarker3D'
export { NoiseToken3D } from './NoiseToken3D'
export { ObjectiveBeacon3D } from './ObjectiveBeacon3D'
export { SpawnZoneMarker3D } from './SpawnZoneMarker3D'

export { computeEdgeMidpoint, computeMarkerOffset } from './positioning'
export {
  classifyDiceRolls,
  getBeaconVisualState,
  getDeterministicSpinFace,
  getDoorVisualState,
  getNoiseTokenVisualState,
  getSpawnZoneVisualState,
  mapMissionObjectiveMarkers,
} from './stateMapping'
export {
  createEffectsResourcePool,
  disposeEffectsResourcePool,
  EffectsResourceContext,
  getOrCreateStandardMaterial,
  useEffectsResourcePool,
  type EffectsGeometrySet,
  type EffectsResourcePool,
  type StandardMaterialKey,
} from './resources'

export {
  SAMPLE_BEACONS,
  SAMPLE_DICE_ROLL,
  SAMPLE_DOORS,
  SAMPLE_MISSION_OBJECTIVE,
  SAMPLE_NOISE_BY_ZONE,
  SAMPLE_SPAWNS,
  SAMPLE_ZONE_BOUNDS,
  type SampleBeaconFixture,
  type SampleDoorFixture,
  type SampleSpawnFixture,
} from './fixtures'

export {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  FLAT_TOKEN_BASE_Y,
  FLAT_TOKEN_HEIGHT,
  NAVIGATION_OVERLAY_MAX_Y,
  NAVIGATION_OVERLAY_MIN_Y,
  TABLETOP_SURFACE_Y,
  type BeaconVisualState,
  type ClassifiedDie,
  type DiceRollClassification,
  type DiceRollResult,
  type DiceTrayOverlayProps,
  type DoorBadgeView,
  type DoorMarker3DProps,
  type DoorState,
  type DoorSymbolKind,
  type DoorVisualState,
  type EdgeAxis,
  type EdgeMidpointResult,
  type MarkerOffsetOptions,
  type MarkerSlot,
  type MissionObjective,
  type MissionObjectiveMarkerDescriptor,
  type NoiseIntensityTier,
  type NoiseToken3DProps,
  type NoiseTokenVisualState,
  type ObjectiveBeacon3DProps,
  type ObjectiveBeaconStatus,
  type ObjectiveMarkerVariant,
  type ObjectiveSymbolKind,
  type OpenDoorIntent,
  type SpawnZoneMarker3DProps,
  type SpawnZoneVariant,
  type SpawnZoneVisualState,
  type WorldVec3,
  type ZoneWorldBounds,
} from './types'
