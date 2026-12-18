/**
 * Shared 3D Contract & Camera Controller public types.
 *
 * Coordinate system:
 * - Horizontal board plane: XZ
 * - Vertical axis: +Y
 * - Board tile top surface: Y = 0 (thickness Y in [-DEFAULT_TILE_THICKNESS, 0])
 * - Navigation overlays: Y in [0.02, 0.06]
 * - Miniatures base: resting at Y = 0
 * - Origin (0, 0, 0) at the geometric center of the board
 */

export const DEFAULT_TILE_SIZE = 5
export const DEFAULT_TILE_THICKNESS = 0.16
export const OVERLAY_Y_MIN = 0.02
export const OVERLAY_Y_MAX = 0.06

export type WorldVec3 = readonly [number, number, number]

/** Clockwise rotation in degrees when looking down from +Y. */
export type QuarterTurn = 0 | 90 | 180 | 270

export interface ZoneWorldBounds {
  readonly zoneId: string
  readonly tileId: string
  readonly center: WorldVec3
  readonly width: number
  readonly depth: number
  readonly polygon?: readonly WorldVec3[]
}

export interface BoardBounds {
  readonly width: number
  readonly depth: number
  readonly center: WorldVec3
}

export interface ViewportSize {
  readonly width: number
  readonly height: number
}

export interface CameraPose {
  readonly target: WorldVec3
  readonly zoom: number
  /** Angle from +Y vertical axis in radians (0 = top-down, pi/2 = horizon). */
  readonly polarAngle: number
  /** Horizontal orbit angle around +Y in radians (0 = camera on +Z looking toward -Z). */
  readonly azimuthAngle: number
  /** Distance from target along the spherical ray. */
  readonly distance: number
}

export interface CameraLimits {
  readonly minZoom: number
  readonly maxZoom: number
  readonly minPolarAngle: number
  readonly maxPolarAngle: number
  readonly minX: number
  readonly maxX: number
  readonly minZ: number
  readonly maxZ: number
}

export type EasingName = 'linear' | 'easeOutCubic' | 'easeInOutCubic'

export interface CameraConfig {
  readonly defaultPolarAngle: number
  readonly defaultAzimuthAngle: number
  readonly defaultDistance: number
  readonly minPolarAngle: number
  readonly maxPolarAngle: number
  readonly fitPadding: number
  readonly minZoomFactor: number
  readonly maxZoomFactor: number
  readonly panMarginRatio: number
  readonly rotationStepRadians: number
  readonly dragThresholdPx: number
  readonly dragCooldownMs: number
  readonly defaultTransitionDurationMs: number
  readonly zoomWheelSensitivity: number
  readonly rotateSensitivity: number
  readonly enableKeyboardShortcuts: boolean
  readonly enableRotation: boolean
  readonly enablePan: boolean
  readonly enableZoom: boolean
}

export interface CameraTransitionOptions {
  readonly durationMs?: number
  readonly immediate?: boolean
  readonly easing?: EasingName
}

export interface FocusEntityOptions extends CameraTransitionOptions {
  readonly zoom?: number
  readonly zoomFactor?: number
  readonly polarAngle?: number
  readonly azimuthAngle?: number
  readonly preserveZoomIfCloser?: boolean
}

export interface FocusZoneOptions extends CameraTransitionOptions {
  readonly padding?: number
  readonly polarAngle?: number
  readonly azimuthAngle?: number
}

export interface FitBoardOptions extends CameraTransitionOptions {
  readonly padding?: number
  readonly resetAngles?: boolean
}

export interface BoardCameraHandle {
  focusEntity(position: WorldVec3, options?: FocusEntityOptions): void
  focusZone(bounds: ZoneWorldBounds, options?: FocusZoneOptions): void
  resetCamera(options?: CameraTransitionOptions): void
  fitBoard(bounds?: BoardBounds, options?: FitBoardOptions): void
  rotateBy(deltaAzimuthRad: number, options?: CameraTransitionOptions): void
  rotateStep(direction: 'cw' | 'ccw', options?: CameraTransitionOptions): void
  setPolarAngle(polarRad: number, options?: CameraTransitionOptions): void
  panBy(deltaX: number, deltaZ: number): void
  zoomBy(factor: number, options?: CameraTransitionOptions): void
  setZoom(zoom: number, options?: CameraTransitionOptions): void
  getPose(): CameraPose
  getLimits(): CameraLimits
  wasDragGesture(nowMs?: number): boolean
  shouldSuppressClick(nowMs?: number): boolean
  isAnimating(): boolean
  isDragging(): boolean
}

export interface DragGestureState {
  readonly active: boolean
  readonly dragging: boolean
  readonly lastGestureWasDrag: boolean
  readonly lastDragEndMs: number
  readonly maxDistancePx: number
}

export interface DragGestureTracker {
  pointerDown(x: number, y: number, pointerId: number, timestampMs?: number): void
  pointerMove(x: number, y: number, pointerId: number): boolean
  pointerUp(pointerId: number, timestampMs?: number): boolean
  pointerCancel(pointerId?: number, timestampMs?: number): void
  isDragging(): boolean
  wasDragGesture(nowMs?: number): boolean
  shouldSuppressClick(nowMs?: number): boolean
  getState(): DragGestureState
  reset(): void
}

export interface TouchPoint2D {
  readonly id: number
  readonly x: number
  readonly y: number
}

export interface PinchMetrics {
  readonly centerX: number
  readonly centerY: number
  readonly distance: number
}
