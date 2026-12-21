export { BoardToken3D, type BoardToken3DProps, type BoardTokenKind } from "./BoardToken3D";
export {
  CRYPT_LEFT_LEAF_OPEN_RAD,
  CRYPT_RIGHT_LEAF_OPEN_RAD,
  CryptMarker3D,
  type CryptColor,
  type CryptMarker3DProps,
} from "./CryptMarker3D";
export {
  DIE_FACE_ROTATIONS,
  Dice3DCanvas,
  getDieTargetRotation,
  type Dice3DCanvasProps,
} from "./Dice3DCanvas";
export { DiceTrayOverlay } from "./DiceTrayOverlay";
export { DOOR_LEAF_OPEN_RAD, DoorMarker3D, type DoorMarker3DExtendedProps } from "./DoorMarker3D";
export { GltfPieceModel, type GltfPieceModelProps } from "./GltfPieceModel";
export { NoiseToken3D } from "./NoiseToken3D";
export { OutskirtsRing, type OutskirtsRingProps } from "./OutskirtsRing";
export {
  OUTSKIRTS_MAX_LIGHTS,
  OUTSKIRTS_MODEL_BASE_URL,
  OUTSKIRTS_SAFETY_MARGIN,
  OUTSKIRTS_TORCH_COLOR,
  computeBoardClearance,
  computeOutskirtsPlacements,
  extractOutskirtsLights,
  fnv1a32,
  type OutskirtsCategory,
  type OutskirtsPlacement,
  type OutskirtsTorchLight,
} from "./outskirtsLayout";
export { ObjectiveBeacon3D, type ObjectiveBeacon3DExtendedProps } from "./ObjectiveBeacon3D";
export { PortalAura, type PortalAuraProps } from "./PortalAura";
export { SpawnZoneMarker3D, type SpawnZoneMarker3DExtendedProps } from "./SpawnZoneMarker3D";
export { VaultChamber3D, type VaultChamber3DProps } from "./VaultChamber3D";
export {
  SPAWN_SEAL_BASE_DIAMETER,
  SPAWN_SEAL_SPARK_COUNT,
  SPAWN_SEAL_TEXTURE_URL,
  computeSpawnSealMetrics,
  generateSpawnSparkSeeds,
  getSpawnSealPalette,
  type SpawnMarkerColor,
  type SpawnSealMetrics,
  type SpawnSealPalette,
} from "./spawnSealConfig";

export { computeEdgeMidpoint, computeMarkerOffset } from "./positioning";
export {
  DOOR_OPENING_HALF_UV,
  TILE_ARCHITECTURE,
  TILE_LOCAL_ZONE_IDS,
  TILE_SPLIT_BY_FACE,
  TILE_ZONE_REGIONS_BY_FACE,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_EDGE_INSET_UV,
  WALL_HALF_THICKNESS_WORLD,
  WALL_MODEL_NATIVE_LENGTH,
  buildZoneRegionsFromSplit,
  collectBoardWallsWorld,
  deriveTileArchitectureFromDefinition,
  parseTileDoorId,
  pointToSegmentDistanceXZ,
  resolveBoardDoorPlacement,
  resolveDoorAnchorWorld,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  resolveWallSegmentWorld,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
  type DoorAnchorUV,
  type DoorWallOrientation,
  type PropPlacementUV,
  type ResolvedDoorWorld,
  type ResolvedPropLocal,
  type ResolvedPropWorld,
  type ResolvedWallLocal,
  type ResolvedWallWorld,
  type TileArchitectureSpec,
  type TileLocalZoneId,
  type TilePlacementInput,
  type TileQuadrant,
  type TileSplitSpec,
  type WallSegmentUV,
  type ZoneRectUV,
} from "./tileArchitecture";
export {
  classifyDiceRolls,
  formatDiceTraySummary,
  getBeaconVisualState,
  getDeterministicSpinFace,
  getDoorVisualState,
  getNoiseTokenVisualState,
  getSpawnZoneVisualState,
  mapMissionObjectiveMarkers,
} from "./stateMapping";
export {
  createEffectsResourcePool,
  disposeEffectsResourcePool,
  EffectsResourceContext,
  getOrCreateStandardMaterial,
  useEffectsResourcePool,
  type EffectsGeometrySet,
  type EffectsResourcePool,
  type StandardMaterialKey,
} from "./resources";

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
} from "./fixtures";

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
  type DiceTrayCombatSummary,
  type DiceTrayOverlayProps,
  type DiceTraySummaryView,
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
} from "./types";
