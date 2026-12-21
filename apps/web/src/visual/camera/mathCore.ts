import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  type BoardBounds,
  type CameraConfig,
  type CameraLimits,
  type CameraPose,
  type QuarterTurn,
  type ViewportSize,
  type WorldVec3,
} from "./types.ts";

const TILE_SIZE_DEFAULT = DEFAULT_TILE_SIZE;
const TILE_THICKNESS_DEFAULT = DEFAULT_TILE_THICKNESS;

/** Absolute safety bounds preventing camera inversion or clipping below Y = 0. */
export const SAFE_MIN_POLAR_ANGLE = 0.05;
export const SAFE_MAX_POLAR_ANGLE = Math.PI / 2 - 0.15;

export const DEFAULT_CAMERA_CONFIG: Readonly<CameraConfig> = Object.freeze({
  defaultPolarAngle: 0.58,
  defaultAzimuthAngle: 0.3,
  defaultDistance: 32,
  minPolarAngle: 0.08,
  maxPolarAngle: 1.22,
  fitPadding: 1.12,
  minZoomFactor: 0.65,
  maxZoomFactor: 3.5,
  panMarginRatio: 0,
  rotationStepRadians: Math.PI / 4,
  dragThresholdPx: 6,
  dragCooldownMs: 120,
  defaultTransitionDurationMs: 420,
  zoomWheelSensitivity: 0.0014,
  rotateSensitivity: 0.006,
  enableKeyboardShortcuts: true,
  enableRotation: true,
  enablePan: true,
  enableZoom: true,
});

export function resolveCameraConfig(overrides?: Partial<CameraConfig>): CameraConfig {
  if (!overrides) {
    return DEFAULT_CAMERA_CONFIG;
  }
  const merged: CameraConfig = {
    ...DEFAULT_CAMERA_CONFIG,
    ...overrides,
  };
  const minPolar = clampNumber(
    merged.minPolarAngle,
    SAFE_MIN_POLAR_ANGLE,
    SAFE_MAX_POLAR_ANGLE - 0.05,
  );
  const maxPolar = clampNumber(merged.maxPolarAngle, minPolar + 0.05, SAFE_MAX_POLAR_ANGLE);
  return {
    ...merged,
    minPolarAngle: minPolar,
    maxPolarAngle: maxPolar,
    defaultPolarAngle: clampNumber(merged.defaultPolarAngle, minPolar, maxPolar),
    fitPadding: Math.max(1.0, merged.fitPadding),
    minZoomFactor: Math.max(0.1, merged.minZoomFactor),
    maxZoomFactor: Math.max(merged.minZoomFactor + 0.1, merged.maxZoomFactor),
    panMarginRatio: Math.max(0, merged.panMarginRatio),
    dragThresholdPx: Math.max(1, merged.dragThresholdPx),
    dragCooldownMs: Math.max(0, merged.dragCooldownMs),
    defaultTransitionDurationMs: Math.max(0, merged.defaultTransitionDurationMs),
    defaultDistance: Math.max(5, merged.defaultDistance),
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Converts a clockwise QuarterTurn (looking from +Y down) into Three.js rotation.y radians.
 */
export function quarterTurnToRadians(rotation: QuarterTurn): number {
  const rad = -(rotation * Math.PI) / 180;
  return Object.is(rad, -0) ? 0 : rad;
}

/**
 * Builds BoardBounds from a rectangular tile grid using the shared 3D contract
 * (default 5 Three.js units per square tile, centered at origin (0, 0, 0)).
 */
export function createBoardBoundsFromGrid(
  columns: number,
  rows: number,
  tileSize: number = TILE_SIZE_DEFAULT,
  center: WorldVec3 = [0, 0, 0],
): BoardBounds {
  const safeCols = Math.max(1, columns);
  const safeRows = Math.max(1, rows);
  const safeSize = Math.max(0.1, tileSize);
  return {
    width: safeCols * safeSize,
    depth: safeRows * safeSize,
    center: [center[0], 0, center[2]],
  };
}

/**
 * Computes the projected orthographic width and height of a horizontal XZ rectangle
 * viewed at (polarAngle, azimuthAngle).
 */
export function computeProjectedExtent(
  width: number,
  depth: number,
  polarAngle: number,
  azimuthAngle: number,
  thickness: number = TILE_THICKNESS_DEFAULT,
): { readonly projectedWidth: number; readonly projectedHeight: number } {
  const safeW = Math.max(0.1, width);
  const safeD = Math.max(0.1, depth);
  const absCosAz = Math.abs(Math.cos(azimuthAngle));
  const absSinAz = Math.abs(Math.sin(azimuthAngle));
  const absCosPol = Math.max(0.15, Math.abs(Math.cos(polarAngle)));
  const absSinPol = Math.abs(Math.sin(polarAngle));

  const projectedWidth = safeW * absCosAz + safeD * absSinAz;
  const projectedHeight = (safeW * absSinAz + safeD * absCosAz) * absCosPol + thickness * absSinPol;

  return {
    projectedWidth: Math.max(0.1, projectedWidth),
    projectedHeight: Math.max(0.1, projectedHeight),
  };
}

/**
 * Computes the orthographic zoom level required to fit a horizontal area (width x depth)
 * inside the given viewport with padding.
 */
export function computeFitZoom(
  width: number,
  depth: number,
  viewport: ViewportSize,
  polarAngle: number,
  azimuthAngle: number,
  padding: number,
): number {
  const safeViewportW = Math.max(1, viewport.width);
  const safeViewportH = Math.max(1, viewport.height);
  const safePadding = Math.max(1.0, padding);
  const { projectedWidth, projectedHeight } = computeProjectedExtent(
    width,
    depth,
    polarAngle,
    azimuthAngle,
  );
  const zoomX = safeViewportW / (projectedWidth * safePadding);
  const zoomY = safeViewportH / (projectedHeight * safePadding);
  return Math.max(0.5, Math.min(zoomX, zoomY));
}

/**
 * Computes pan, zoom, and polar limits proportional to BoardBounds and viewport size.
 */
export function computeCameraLimits(
  bounds: BoardBounds,
  viewport: ViewportSize,
  configOverrides?: Partial<CameraConfig>,
  polarAngle?: number,
  azimuthAngle?: number,
): CameraLimits {
  const config = resolveCameraConfig(configOverrides);
  const effectivePolar = clampNumber(
    polarAngle ?? config.defaultPolarAngle,
    config.minPolarAngle,
    config.maxPolarAngle,
  );
  const effectiveAzimuth = azimuthAngle ?? config.defaultAzimuthAngle;

  const fitZoom = computeFitZoom(
    bounds.width,
    bounds.depth,
    viewport,
    effectivePolar,
    effectiveAzimuth,
    config.fitPadding,
  );

  const minZoom = Math.max(0.25, fitZoom * config.minZoomFactor);
  const maxZoom = Math.max(minZoom + 1, fitZoom * config.maxZoomFactor);

  const halfW = (Math.max(0.1, bounds.width) / 2) * (1 + config.panMarginRatio);
  const halfD = (Math.max(0.1, bounds.depth) / 2) * (1 + config.panMarginRatio);

  return {
    minZoom,
    maxZoom,
    minPolarAngle: config.minPolarAngle,
    maxPolarAngle: config.maxPolarAngle,
    minX: bounds.center[0] - halfW,
    maxX: bounds.center[0] + halfW,
    minZ: bounds.center[2] - halfD,
    maxZ: bounds.center[2] + halfD,
  };
}

/**
 * Clamps any CameraPose against CameraLimits, keeping target on Y = 0 and
 * preventing polar inversion or board clipping.
 */
export function clampCameraPose(pose: CameraPose, limits: CameraLimits): CameraPose {
  return {
    target: [
      clampNumber(pose.target[0], limits.minX, limits.maxX),
      0,
      clampNumber(pose.target[2], limits.minZ, limits.maxZ),
    ],
    zoom: clampNumber(pose.zoom, limits.minZoom, limits.maxZoom),
    polarAngle: clampNumber(pose.polarAngle, limits.minPolarAngle, limits.maxPolarAngle),
    azimuthAngle: Number.isFinite(pose.azimuthAngle) ? pose.azimuthAngle : 0,
    distance: Math.max(5, Number.isFinite(pose.distance) ? pose.distance : 32),
  };
}

/**
 * Converts spherical camera coordinates around target into a Cartesian WorldVec3 position.
 * For valid polarAngle in (0, pi/2), Y is strictly greater than target[1] (>= 0).
 */
export function sphericalToCartesian(
  target: WorldVec3,
  distance: number,
  polarAngle: number,
  azimuthAngle: number,
): WorldVec3 {
  const sinPolar = Math.sin(polarAngle);
  const cosPolar = Math.cos(polarAngle);
  const x = target[0] + distance * sinPolar * Math.sin(azimuthAngle);
  const y = target[1] + distance * cosPolar;
  const z = target[2] + distance * sinPolar * Math.cos(azimuthAngle);
  return [x, y, z];
}
