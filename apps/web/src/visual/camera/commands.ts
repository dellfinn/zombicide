import type {
  BoardBounds,
  BoardCameraHandle,
  CameraTransitionOptions,
  FitBoardOptions,
  FocusEntityOptions,
  FocusZoneOptions,
  WorldVec3,
  ZoneWorldBounds,
} from "./types";

/**
 * Smoothly focuses the board camera on a specific world entity position.
 */
export function focusEntity(
  controller: BoardCameraHandle,
  position: WorldVec3,
  options?: FocusEntityOptions,
): void {
  controller.focusEntity(position, options);
}

/**
 * Smoothly frames a specific board zone (center/width/depth or polygon bounds).
 */
export function focusZone(
  controller: BoardCameraHandle,
  bounds: ZoneWorldBounds,
  options?: FocusZoneOptions,
): void {
  controller.focusZone(bounds, options);
}

/**
 * Resets the board camera back to its default centered framing and angles.
 */
export function resetCamera(
  controller: BoardCameraHandle,
  options?: CameraTransitionOptions,
): void {
  controller.resetCamera(options);
}

/**
 * Fits the entire board (or custom BoardBounds) cleanly inside the current viewport.
 */
export function fitBoard(
  controller: BoardCameraHandle,
  bounds?: BoardBounds,
  options?: FitBoardOptions,
): void {
  controller.fitBoard(bounds, options);
}
