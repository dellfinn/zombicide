import {
  clampCameraPose,
  clampNumber,
  computeCameraLimits,
  computeFitZoom,
  resolveCameraConfig,
} from "./mathCore.ts";
import type {
  BoardBounds,
  CameraConfig,
  CameraPose,
  FitBoardOptions,
  FocusEntityOptions,
  FocusZoneOptions,
  ViewportSize,
  WorldVec3,
  ZoneWorldBounds,
} from "./types.ts";

/**
 * Computes the ideal camera pose that frames the entire board for the current viewport.
 */
export function computeFitBoardPose(
  bounds: BoardBounds,
  viewport: ViewportSize,
  configOverrides?: Partial<CameraConfig>,
  currentAngles?: { readonly polarAngle: number; readonly azimuthAngle: number },
  options?: FitBoardOptions,
): CameraPose {
  const config = resolveCameraConfig(configOverrides);
  const resetAngles = options?.resetAngles ?? false;
  const polarAngle = resetAngles
    ? config.defaultPolarAngle
    : clampNumber(
        currentAngles?.polarAngle ?? config.defaultPolarAngle,
        config.minPolarAngle,
        config.maxPolarAngle,
      );
  const azimuthAngle = resetAngles
    ? config.defaultAzimuthAngle
    : (currentAngles?.azimuthAngle ?? config.defaultAzimuthAngle);

  const padding = options?.padding ?? config.fitPadding;
  const zoom = computeFitZoom(
    bounds.width,
    bounds.depth,
    viewport,
    polarAngle,
    azimuthAngle,
    padding,
  );
  const limits = computeCameraLimits(bounds, viewport, config, polarAngle, azimuthAngle);

  return clampCameraPose(
    {
      target: [bounds.center[0], 0, bounds.center[2]],
      zoom,
      polarAngle,
      azimuthAngle,
      distance: config.defaultDistance,
    },
    limits,
  );
}

/**
 * Computes the canonical reset pose (centered on board, default polar & azimuth angles, fitted zoom).
 */
export function computeResetCameraPose(
  bounds: BoardBounds,
  viewport: ViewportSize,
  configOverrides?: Partial<CameraConfig>,
): CameraPose {
  return computeFitBoardPose(bounds, viewport, configOverrides, undefined, {
    resetAngles: true,
  });
}

function resolveFocusEntityZoom(
  currentZoom: number,
  fitZoom: number,
  options?: FocusEntityOptions,
): number {
  if (typeof options?.zoom === "number") {
    return options.zoom;
  }
  const zoomFactor = options?.zoomFactor ?? 1.85;
  const computedZoom = fitZoom * zoomFactor;
  const preserveIfCloser = options?.preserveZoomIfCloser ?? true;
  return preserveIfCloser ? Math.max(currentZoom, computedZoom) : computedZoom;
}

/**
 * Computes the target camera pose to focus on an entity world position.
 */
export function computeFocusEntityPose(
  position: WorldVec3,
  currentPose: CameraPose,
  bounds: BoardBounds,
  viewport: ViewportSize,
  options?: FocusEntityOptions,
  configOverrides?: Partial<CameraConfig>,
): CameraPose {
  const config = resolveCameraConfig(configOverrides);
  const polarAngle = clampNumber(
    options?.polarAngle ?? currentPose.polarAngle,
    config.minPolarAngle,
    config.maxPolarAngle,
  );
  const azimuthAngle = options?.azimuthAngle ?? currentPose.azimuthAngle;
  const limits = computeCameraLimits(bounds, viewport, config, polarAngle, azimuthAngle);
  const fitZoom = computeFitZoom(
    bounds.width,
    bounds.depth,
    viewport,
    polarAngle,
    azimuthAngle,
    config.fitPadding,
  );
  const desiredZoom = resolveFocusEntityZoom(currentPose.zoom, fitZoom, options);

  return clampCameraPose(
    {
      target: [position[0], 0, position[2]],
      zoom: desiredZoom,
      polarAngle,
      azimuthAngle,
      distance: currentPose.distance,
    },
    limits,
  );
}

/**
 * Resolves the effective XZ center and dimensions of a ZoneWorldBounds,
 * accounting for an optional polygon override when present.
 */
export function resolveZoneDimensions(zone: ZoneWorldBounds): {
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
} {
  if (zone.polygon && zone.polygon.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const point of zone.polygon) {
      if (point[0] < minX) minX = point[0];
      if (point[0] > maxX) maxX = point[0];
      if (point[2] < minZ) minZ = point[2];
      if (point[2] > maxZ) maxZ = point[2];
    }
    const polyW = Math.max(0.5, maxX - minX);
    const polyD = Math.max(0.5, maxZ - minZ);
    return {
      center: [(minX + maxX) / 2, 0, (minZ + maxZ) / 2],
      width: polyW,
      depth: polyD,
    };
  }

  return {
    center: [zone.center[0], 0, zone.center[2]],
    width: Math.max(0.5, zone.width),
    depth: Math.max(0.5, zone.depth),
  };
}

/**
 * Computes the target camera pose to frame a specific board zone smoothly.
 */
export function computeFocusZonePose(
  zone: ZoneWorldBounds,
  currentPose: CameraPose,
  bounds: BoardBounds,
  viewport: ViewportSize,
  options?: FocusZoneOptions,
  configOverrides?: Partial<CameraConfig>,
): CameraPose {
  const config = resolveCameraConfig(configOverrides);
  const polarAngle = clampNumber(
    options?.polarAngle ?? currentPose.polarAngle,
    config.minPolarAngle,
    config.maxPolarAngle,
  );
  const azimuthAngle = options?.azimuthAngle ?? currentPose.azimuthAngle;
  const limits = computeCameraLimits(bounds, viewport, config, polarAngle, azimuthAngle);

  const resolved = resolveZoneDimensions(zone);
  const padding = options?.padding ?? 1.65;
  const zoneZoom = computeFitZoom(
    resolved.width,
    resolved.depth,
    viewport,
    polarAngle,
    azimuthAngle,
    padding,
  );

  return clampCameraPose(
    {
      target: resolved.center,
      zoom: zoneZoom,
      polarAngle,
      azimuthAngle,
      distance: currentPose.distance,
    },
    limits,
  );
}
