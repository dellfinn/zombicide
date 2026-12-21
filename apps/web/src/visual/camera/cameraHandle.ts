import type { CameraRuntime } from "./cameraRuntime";
import {
  clampCameraPose,
  clampNumber,
  computeFitBoardPose,
  computeFocusEntityPose,
  computeFocusZonePose,
  computeResetCameraPose,
} from "./math";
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

class BoardCameraHandleImpl implements BoardCameraHandle {
  private readonly runtime: CameraRuntime;

  constructor(runtime: CameraRuntime) {
    this.runtime = runtime;
  }

  focusEntity(position: WorldVec3, options?: FocusEntityOptions): void {
    const r = this.runtime;
    r.startTransition(
      computeFocusEntityPose(position, r.pose, r.bounds, r.viewport, options, r.config),
      options,
    );
  }

  focusZone(zoneBounds: ZoneWorldBounds, options?: FocusZoneOptions): void {
    const r = this.runtime;
    r.startTransition(
      computeFocusZonePose(zoneBounds, r.pose, r.bounds, r.viewport, options, r.config),
      options,
    );
  }

  resetCamera(options?: CameraTransitionOptions): void {
    const r = this.runtime;
    r.startTransition(computeResetCameraPose(r.bounds, r.viewport, r.config), options);
  }

  fitBoard(customBounds?: BoardBounds, options?: FitBoardOptions): void {
    const r = this.runtime;
    const targetBounds = customBounds ?? r.bounds;
    if (customBounds) {
      r.bounds = customBounds;
    }
    r.startTransition(
      computeFitBoardPose(
        targetBounds,
        r.viewport,
        r.config,
        { polarAngle: r.pose.polarAngle, azimuthAngle: r.pose.azimuthAngle },
        options,
      ),
      options,
    );
  }

  rotateBy(deltaAzimuthRad: number, options?: CameraTransitionOptions): void {
    const r = this.runtime;
    if (!r.config.enableRotation) return;
    const base = r.transition?.to ?? r.pose;
    r.startTransition({ ...base, azimuthAngle: base.azimuthAngle + deltaAzimuthRad }, options);
  }

  rotateStep(direction: "cw" | "ccw", options?: CameraTransitionOptions): void {
    const r = this.runtime;
    if (!r.config.enableRotation) return;
    const step = r.config.rotationStepRadians;
    this.rotateBy(direction === "cw" ? -step : step, options);
  }

  setPolarAngle(polarRad: number, options?: CameraTransitionOptions): void {
    const r = this.runtime;
    const base = r.transition?.to ?? r.pose;
    const limits = r.getCurrentLimits(r.bounds, base);
    r.startTransition(
      { ...base, polarAngle: clampNumber(polarRad, limits.minPolarAngle, limits.maxPolarAngle) },
      options,
    );
  }

  panBy(deltaX: number, deltaZ: number): void {
    const r = this.runtime;
    if (!r.config.enablePan) return;
    r.cancelTransition();
    const current = r.pose;
    const limits = r.getCurrentLimits(r.bounds, current);
    r.commitPose(
      clampCameraPose(
        { ...current, target: [current.target[0] + deltaX, 0, current.target[2] + deltaZ] },
        limits,
      ),
    );
  }

  zoomBy(factor: number, options?: CameraTransitionOptions): void {
    const r = this.runtime;
    if (!r.config.enableZoom) return;
    const base = r.transition?.to ?? r.pose;
    const limits = r.getCurrentLimits(r.bounds, base);
    const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
    r.startTransition(clampCameraPose({ ...base, zoom: base.zoom * safeFactor }, limits), options);
  }

  setZoom(zoom: number, options?: CameraTransitionOptions): void {
    const r = this.runtime;
    if (!r.config.enableZoom) return;
    const base = r.transition?.to ?? r.pose;
    const limits = r.getCurrentLimits(r.bounds, base);
    r.startTransition(clampCameraPose({ ...base, zoom }, limits), options);
  }

  shake(intensity?: number, durationMs?: number): void {
    this.runtime.triggerShake(intensity, durationMs);
  }

  getPose() {
    return this.runtime.pose;
  }

  getLimits() {
    return this.runtime.getCurrentLimits();
  }

  wasDragGesture(nowMs?: number): boolean {
    return this.runtime.dragTracker.wasDragGesture(nowMs);
  }

  shouldSuppressClick(nowMs?: number): boolean {
    return this.runtime.dragTracker.shouldSuppressClick(nowMs);
  }

  isAnimating(): boolean {
    return this.runtime.transition !== null;
  }

  isDragging(): boolean {
    return this.runtime.dragTracker.isDragging();
  }
}

export function createBoardCameraHandle(runtime: CameraRuntime): BoardCameraHandle {
  return new BoardCameraHandleImpl(runtime);
}
