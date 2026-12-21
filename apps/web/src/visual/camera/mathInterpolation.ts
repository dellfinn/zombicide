import { clampNumber } from "./mathCore.ts";
import type { CameraPose, EasingName } from "./types.ts";

export function applyEasing(t: number, easing: EasingName = "easeOutCubic"): number {
  const clamped = clampNumber(t, 0, 1);
  if (easing === "linear") {
    return clamped;
  }
  if (easing === "easeOutCubic") {
    return 1 - Math.pow(1 - clamped, 3);
  }
  return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Returns the shortest signed angular difference in [-pi, pi] from `from` to `to`.
 */
export function normalizeAngleDelta(from: number, to: number): number {
  const twoPi = Math.PI * 2;
  let delta = (to - from) % twoPi;
  if (delta > Math.PI) delta -= twoPi;
  if (delta < -Math.PI) delta += twoPi;
  return delta;
}

/**
 * Smoothly interpolates between two CameraPoses using shortest-arc azimuth interpolation.
 */
export function interpolateCameraPose(
  from: CameraPose,
  to: CameraPose,
  t: number,
  easing: EasingName = "easeOutCubic",
): CameraPose {
  const k = applyEasing(t, easing);
  const azimuthDelta = normalizeAngleDelta(from.azimuthAngle, to.azimuthAngle);
  return {
    target: [
      from.target[0] + (to.target[0] - from.target[0]) * k,
      from.target[1] + (to.target[1] - from.target[1]) * k,
      from.target[2] + (to.target[2] - from.target[2]) * k,
    ],
    zoom: from.zoom + (to.zoom - from.zoom) * k,
    polarAngle: from.polarAngle + (to.polarAngle - from.polarAngle) * k,
    azimuthAngle: from.azimuthAngle + azimuthDelta * k,
    distance: from.distance + (to.distance - from.distance) * k,
  };
}

/**
 * Converts a screen-space pointer drag delta (pixels) into XZ world-plane pan deltas
 * for an orthographic camera at (zoom, polarAngle, azimuthAngle).
 */
export function screenDeltaToWorldPan(
  deltaPxX: number,
  deltaPxY: number,
  zoom: number,
  polarAngle: number,
  azimuthAngle: number,
): readonly [number, number] {
  const safeZoom = Math.max(0.25, zoom);
  const cosAz = Math.cos(azimuthAngle);
  const sinAz = Math.sin(azimuthAngle);
  const cosPol = Math.max(0.25, Math.cos(polarAngle));

  const worldRight = deltaPxX / safeZoom;
  const worldUp = deltaPxY / (safeZoom * cosPol);

  const deltaX = -worldRight * cosAz - worldUp * sinAz;
  const deltaZ = worldRight * sinAz - worldUp * cosAz;
  return [deltaX, deltaZ];
}

/**
 * Returns true if two camera poses are effectively equal within epsilon.
 */
export function arePosesNearlyEqual(a: CameraPose, b: CameraPose, epsilon: number = 1e-4): boolean {
  return (
    Math.abs(a.target[0] - b.target[0]) <= epsilon &&
    Math.abs(a.target[1] - b.target[1]) <= epsilon &&
    Math.abs(a.target[2] - b.target[2]) <= epsilon &&
    Math.abs(a.zoom - b.zoom) <= epsilon &&
    Math.abs(a.polarAngle - b.polarAngle) <= epsilon &&
    Math.abs(normalizeAngleDelta(a.azimuthAngle, b.azimuthAngle)) <= epsilon &&
    Math.abs(a.distance - b.distance) <= epsilon
  );
}
