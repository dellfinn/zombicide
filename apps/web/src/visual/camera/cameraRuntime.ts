import * as THREE from "three";
import type { CameraContextInternalValue } from "./CameraContext";
import { createDragGestureTracker } from "./gestures";
import {
  arePosesNearlyEqual,
  clampCameraPose,
  computeCameraLimits,
  computeFitBoardPose,
  interpolateCameraPose,
  sphericalToCartesian,
} from "./math";
import {
  computeShakeOffset,
  type BoardBounds,
  type CameraConfig,
  type CameraLimits,
  type CameraPose,
  type CameraTransitionOptions,
  type DragGestureTracker,
  type EasingName,
  type ViewportSize,
} from "./types";

interface ActiveTransition {
  readonly from: CameraPose;
  readonly to: CameraPose;
  readonly durationMs: number;
  readonly easing: EasingName;
  elapsedMs: number;
}

interface ActiveShake {
  intensity: number;
  durationMs: number;
  elapsedMs: number;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function applyPoseToOrthographicCamera(camera: THREE.Camera, pose: CameraPose): void {
  const [x, y, z] = sphericalToCartesian(
    pose.target,
    pose.distance,
    pose.polarAngle,
    pose.azimuthAngle,
  );
  camera.position.set(x, y, z);
  camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
  if (camera instanceof THREE.OrthographicCamera && camera.zoom !== pose.zoom) {
    camera.zoom = pose.zoom;
    camera.updateProjectionMatrix();
  }
}

export interface CameraRuntimeSync {
  readonly bounds: BoardBounds;
  readonly viewport: ViewportSize;
  readonly config: CameraConfig;
  readonly onPoseChange?: (pose: CameraPose) => void;
  readonly onDragStateChange?: (isDragging: boolean) => void;
  readonly context: CameraContextInternalValue | null;
  readonly camera: THREE.Camera;
  readonly invalidate: () => void;
}

export class CameraRuntime {
  bounds: BoardBounds;
  viewport: ViewportSize;
  config: CameraConfig;
  onPoseChange?: (pose: CameraPose) => void;
  onDragStateChange?: (isDragging: boolean) => void;
  context: CameraContextInternalValue | null;
  camera: THREE.Camera;
  invalidate: () => void;
  pose: CameraPose;
  transition: ActiveTransition | null = null;
  shake: ActiveShake | null = null;
  shakeApplied = false;
  dragTracker: DragGestureTracker;
  mounted = false;

  constructor(init: CameraRuntimeSync) {
    this.bounds = init.bounds;
    this.viewport = init.viewport;
    this.config = init.config;
    this.onPoseChange = init.onPoseChange;
    this.onDragStateChange = init.onDragStateChange;
    this.context = init.context;
    this.camera = init.camera;
    this.invalidate = init.invalidate;
    this.pose = computeFitBoardPose(init.bounds, init.viewport, init.config, undefined, {
      resetAngles: true,
    });
    this.dragTracker = createDragGestureTracker({
      thresholdPx: init.config.dragThresholdPx,
      cooldownMs: init.config.dragCooldownMs,
    });
  }

  sync(next: CameraRuntimeSync): void {
    this.bounds = next.bounds;
    this.viewport = next.viewport;
    this.config = next.config;
    this.onPoseChange = next.onPoseChange;
    this.onDragStateChange = next.onDragStateChange;
    this.context = next.context;
    this.camera = next.camera;
    this.invalidate = next.invalidate;
  }

  recreateDragTracker(thresholdPx: number, cooldownMs: number): void {
    this.dragTracker = createDragGestureTracker({ thresholdPx, cooldownMs });
  }

  getCurrentLimits(bounds: BoardBounds = this.bounds, pose: CameraPose = this.pose): CameraLimits {
    return computeCameraLimits(
      bounds,
      this.viewport,
      this.config,
      pose.polarAngle,
      pose.azimuthAngle,
    );
  }

  commitPose(nextPose: CameraPose): void {
    this.pose = nextPose;
    applyPoseToOrthographicCamera(this.camera, nextPose);
    this.invalidate();
    this.onPoseChange?.(nextPose);
    this.context?.notifyPoseChange(nextPose);
  }

  cancelTransition(): void {
    if (this.transition !== null) {
      this.transition = null;
      this.context?.notifyAnimatingState(false);
    }
  }

  clearShake(): void {
    this.shake = null;
    this.shakeApplied = false;
  }

  notifyDrag(dragging: boolean): void {
    this.onDragStateChange?.(dragging);
    this.context?.notifyDragState(dragging);
  }

  startTransition(targetPose: CameraPose, options?: CameraTransitionOptions): void {
    const limits = this.getCurrentLimits(this.bounds, targetPose);
    const clampedTarget = clampCameraPose(targetPose, limits);
    const durationMs =
      options?.immediate === true
        ? 0
        : (options?.durationMs ?? this.config.defaultTransitionDurationMs);

    if (durationMs <= 0 || arePosesNearlyEqual(this.pose, clampedTarget)) {
      this.cancelTransition();
      this.commitPose(clampedTarget);
      return;
    }

    this.transition = {
      from: this.pose,
      to: clampedTarget,
      durationMs,
      easing: options?.easing ?? "easeOutCubic",
      elapsedMs: 0,
    };
    this.context?.notifyAnimatingState(true);
    this.invalidate();
  }

  triggerShake(intensity: number = 0.08, durationMs: number = 180): void {
    if (
      prefersReducedMotion() ||
      !Number.isFinite(intensity) ||
      !Number.isFinite(durationMs) ||
      intensity <= 0 ||
      durationMs <= 0
    ) {
      return;
    }
    if (this.shake) {
      const remainingRatio = Math.max(0, 1 - this.shake.elapsedMs / this.shake.durationMs);
      const remainingIntensity = this.shake.intensity * remainingRatio * remainingRatio;
      if (remainingIntensity > intensity) {
        return;
      }
    }
    this.shake = { intensity, durationMs, elapsedMs: 0 };
    this.invalidate();
  }

  private stepTransition(clampedDeltaMs: number): boolean {
    const active = this.transition;
    if (!active) return false;
    active.elapsedMs += clampedDeltaMs;
    const progress = active.durationMs <= 0 ? 1 : Math.min(1, active.elapsedMs / active.durationMs);
    const nextPose = interpolateCameraPose(active.from, active.to, progress, active.easing);
    this.commitPose(nextPose);
    if (progress >= 1) {
      this.transition = null;
      this.context?.notifyAnimatingState(false);
      return false;
    }
    return true;
  }

  private stepShake(clampedDeltaMs: number): boolean {
    const activeShake = this.shake;
    if (!activeShake) return false;
    if (prefersReducedMotion()) {
      this.shake = null;
      if (this.shakeApplied) {
        applyPoseToOrthographicCamera(this.camera, this.pose);
        this.shakeApplied = false;
      }
      return false;
    }
    activeShake.elapsedMs += clampedDeltaMs;
    applyPoseToOrthographicCamera(this.camera, this.pose);
    if (activeShake.elapsedMs >= activeShake.durationMs) {
      this.shake = null;
      this.shakeApplied = false;
      return false;
    }
    const [ox, oy, oz] = computeShakeOffset(
      activeShake.elapsedMs,
      activeShake.durationMs,
      activeShake.intensity,
    );
    this.camera.position.x += ox;
    this.camera.position.y += oy;
    this.camera.position.z += oz;
    this.shakeApplied = true;
    return true;
  }

  stepFrame(deltaSeconds: number): void {
    if (!this.transition && !this.shake) {
      return;
    }
    const clampedDeltaMs = Math.min(deltaSeconds, 0.1) * 1000;
    const keepTransition = this.stepTransition(clampedDeltaMs);
    const keepShake = this.stepShake(clampedDeltaMs);
    if (keepTransition || keepShake) {
      this.invalidate();
    }
  }
  mountFit(): void {
    const pose = computeFitBoardPose(this.bounds, this.viewport, this.config, undefined, {
      resetAngles: true,
    });
    this.commitPose(pose);
    this.mounted = true;
  }
}
