export {
  DEFAULT_DRAG_THRESHOLD_PX,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  NAVIGATION_LAYER_Y,
} from "./types";

export type {
  AccessibilityCue,
  AccessibilityPattern,
  AccessibilitySymbol,
  AssembledZoneLayout,
  BoardGridSpec,
  BoardViewModel,
  ConfirmedMovementTrack,
  DomainTileCoord,
  DomainZoneCoord,
  DoorBadgeView,
  DoorId,
  DoorOverlayVisual,
  DoorState,
  EntityId,
  LineOfSightOverlayVisual,
  LineOfSightResult,
  MoveNavigationIntent,
  MutableVec3Like,
  NavigationErrorCode,
  NavigationIntent,
  NavigationIntentEmitter,
  NavigationOpacityConfig,
  NavigationPalette,
  NavigationRejectionFeedback,
  NavigationRejectionInput,
  NavigationState,
  NavigationTheme,
  NavigationVisualInput,
  NavigationVisualModel,
  NavigationVisualRole,
  OpenDoorNavigationIntent,
  PartialNavigationTheme,
  PathOverlayVisual,
  PathResult,
  PlacedTile,
  PlayerId,
  PointerNDC,
  QuarterTurn,
  RejectionExplainer,
  SampledMovementPose,
  ScreenPoint,
  TextureUV,
  TileDefinition,
  ViewportRect,
  WorldVec3,
  ZoneCategory,
  ZoneId,
  ZoneViewModel,
  ZoneVisualState,
  ZoneWorldBounds,
} from "./types";

export {
  assembledLayoutToZoneBounds,
  domainTileToWorldCenter,
  domainZoneToWorldBounds,
  isPointerDrag,
  pointInZoneBounds,
  pointerNDCToScreen,
  quarterTurnToRadians,
  rotateLocalCell,
  rotateTextureUV,
  screenToPointerNDC,
  textureUVToWorld,
  worldToDomainTile,
  worldToTextureUV,
} from "./coordinates";

export {
  DEFAULT_NAVIGATION_THEME,
  getAccessibilityCue,
  getDoorAccessibilityCue,
  mergeNavigationTheme,
  resolveRoleColor,
} from "./theme";

export { projectNavigationOverlays } from "./projection";

export { createNavigationIntentController, createRejectionFeedback } from "./intents";
export type { NavigationIntentController, NavigationIntentControllerOptions } from "./intents";

export {
  createConfirmedMovementTrack,
  DEFAULT_MOVEMENT_ARC_HEIGHT,
  DEFAULT_MOVEMENT_DURATION_MS,
  getConfirmedRestingWorldPosition,
  hasConfirmedZoneChanged,
  sampleMovementTrack,
  sampleMovementTrackInto,
} from "./interpolation";
export type { CreateMovementTrackOptions } from "./interpolation";

export { NavigationResourcePool } from "./resources";

export { NavigationLayer } from "./components/NavigationLayer";
export type { NavigationLayerProps } from "./components/NavigationLayer";

export { ZoneOverlays } from "./components/ZoneOverlays";
export type { ZoneOverlaysProps } from "./components/ZoneOverlays";

export { PathAndLosOverlay } from "./components/PathAndLosOverlay";
export type { PathAndLosOverlayProps } from "./components/PathAndLosOverlay";

export { DoorAndObstacleOverlay } from "./components/DoorAndObstacleOverlay";
export type { DoorAndObstacleOverlayProps } from "./components/DoorAndObstacleOverlay";

export { ConfirmedEntityMover } from "./components/ConfirmedEntityMover";
export type { ConfirmedEntityMoverProps } from "./components/ConfirmedEntityMover";

export { NavigationFeedbackOverlay } from "./components/NavigationFeedbackOverlay";
export type { NavigationFeedbackOverlayProps } from "./components/NavigationFeedbackOverlay";
