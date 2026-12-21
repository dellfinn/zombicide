// Required public exports
export { CameraController, type CameraControllerProps } from "./CameraController";
export {
  CameraProvider,
  useBoardCamera,
  type CameraProviderProps,
  type UseBoardCameraResult,
} from "./CameraContext";
export { fitBoard, focusEntity, focusZone, resetCamera } from "./commands";

// Standalone test scene
export { CameraTestScene } from "./CameraTestScene";

// Pure math & framing utilities
export {
  DEFAULT_CAMERA_CONFIG,
  SAFE_MAX_POLAR_ANGLE,
  SAFE_MIN_POLAR_ANGLE,
  applyEasing,
  arePosesNearlyEqual,
  clampCameraPose,
  clampNumber,
  computeCameraLimits,
  computeFitBoardPose,
  computeFitZoom,
  computeFocusEntityPose,
  computeFocusZonePose,
  computeProjectedExtent,
  computeResetCameraPose,
  createBoardBoundsFromGrid,
  interpolateCameraPose,
  normalizeAngleDelta,
  quarterTurnToRadians,
  resolveCameraConfig,
  resolveZoneDimensions,
  screenDeltaToWorldPan,
  sphericalToCartesian,
} from "./math";

// Gesture classification & HTML HUD isolation utilities
export {
  computePinchState,
  createDragGestureTracker,
  isTypingElement,
  shouldIgnoreDomEvent,
  type DragGestureOptions,
  type MinimalDomTarget,
} from "./gestures";

// Shared 3D contract & public types
export {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  OVERLAY_Y_MAX,
  OVERLAY_Y_MIN,
  type BoardBounds,
  type BoardCameraHandle,
  type CameraConfig,
  type CameraLimits,
  type CameraPose,
  type CameraTransitionOptions,
  type DragGestureState,
  type DragGestureTracker,
  type EasingName,
  type FitBoardOptions,
  type FocusEntityOptions,
  type FocusZoneOptions,
  type PinchMetrics,
  type QuarterTurn,
  type TouchPoint2D,
  type ViewportSize,
  type WorldVec3,
  type ZoneWorldBounds,
} from "./types";
