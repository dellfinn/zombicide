import type { RefObject } from "react";
import * as THREE from "three";
import type {
  ResolvedSurvivorVisualFlags,
  SurvivorAnimationKind,
  SurvivorModelSpec,
  SurvivorVisualState,
  WorldVec3,
} from "./types";
import { computeAnimationSample } from "./visualState.ts";

export interface AnimationRuntime {
  kind: SurvivorAnimationKind;
  eventId: string | null;
  elapsedMs: number;
  durationMs: number;
  active: boolean;
}

export interface SurvivorMotionParams {
  readonly state: SurvivorVisualState;
  readonly model: SurvivorModelSpec;
  readonly flags: ResolvedSurvivorVisualFlags;
  readonly position: WorldVec3;
  readonly targetFacingRad: number;
  readonly reducedMotion: boolean;
  readonly moveLerpSpeed: number;
  readonly invalidate: () => void;
}

export interface MotionRefs {
  currentPosRef: RefObject<THREE.Vector3>;
  waypointQueueRef: RefObject<THREE.Vector3[]>;
  facingRef: RefObject<number>;
  lastDamageFlashRef: RefObject<number>;
  isMovingRef: RefObject<boolean>;
  animRef: RefObject<AnimationRuntime>;
}

export const POSITION_EPSILON = 0.004;

export function stepWaypointQueue(
  currentPos: THREE.Vector3,
  queue: THREE.Vector3[],
  facingRef: RefObject<number>,
  moveLerpSpeed: number,
  clampedDelta: number,
): boolean {
  if (queue.length === 0) return false;
  const waypoint = queue[0];
  const dx = waypoint.x - currentPos.x;
  const dz = waypoint.z - currentPos.z;
  const dist = Math.hypot(dx, dz);

  if (dist > 0.02) facingRef.current = Math.atan2(dx, dz);
  const maxStep = Math.max(2.2, moveLerpSpeed) * clampedDelta;
  if (dist <= maxStep || dist <= POSITION_EPSILON) {
    currentPos.copy(waypoint);
    queue.shift();
  } else {
    const ratio = maxStep / dist;
    currentPos.x += dx * ratio;
    currentPos.y += (waypoint.y - currentPos.y) * ratio;
    currentPos.z += dz * ratio;
  }
  return queue.length > 0;
}

export function resolveFrameSample(
  anim: AnimationRuntime,
  isDefeated: boolean,
  clampedDelta: number,
) {
  if (anim.active) {
    anim.elapsedMs += clampedDelta * 1000;
    const progress = Math.min(1, anim.elapsedMs / anim.durationMs);
    const sample = computeAnimationSample(anim.kind, progress);
    if (progress < 1) return { sample, needsNextFrame: true };
    anim.active = false;
    return {
      sample: anim.kind === "defeated" ? sample : computeAnimationSample("idle", 0),
      needsNextFrame: false,
    };
  }
  return {
    sample: computeAnimationSample(isDefeated ? "defeated" : "idle", isDefeated ? 1 : 0),
    needsNextFrame: false,
  };
}

export function shouldTeleportZoneTransition(fromZoneId: string, toZoneId: string): boolean {
  if (fromZoneId === toZoneId) return false;
  return fromZoneId.startsWith("vault:") || toZoneId.startsWith("vault:");
}

export function resolveTransitionWaypoints(
  fromZoneId: string,
  toZoneId: string,
  pathWaypoints: readonly WorldVec3[] | undefined,
): readonly WorldVec3[] | undefined {
  if (fromZoneId === toZoneId || shouldTeleportZoneTransition(fromZoneId, toZoneId)) {
    return undefined;
  }
  return pathWaypoints;
}

export function enqueueWaypoints(
  currentPos: THREE.Vector3,
  nextTarget: THREE.Vector3,
  pathWaypoints: readonly WorldVec3[] | undefined,
  reducedMotion: boolean,
  rootGroup: THREE.Group | null,
  waypointQueueRef: RefObject<THREE.Vector3[]>,
  isMovingRef: RefObject<boolean>,
  onMovingChange: (moving: boolean) => void,
): void {
  if (reducedMotion) {
    currentPos.copy(nextTarget);
    waypointQueueRef.current = [];
    rootGroup?.position.copy(nextTarget);
    if (isMovingRef.current) {
      isMovingRef.current = false;
      onMovingChange(false);
    }
    return;
  }
  const queue = (pathWaypoints ?? []).map((pt) => new THREE.Vector3(pt[0], pt[1], pt[2]));
  const lastInQueue = queue.at(-1);
  if (!lastInQueue || lastInQueue.distanceTo(nextTarget) > POSITION_EPSILON) queue.push(nextTarget);
  waypointQueueRef.current = queue;
  if (!isMovingRef.current) {
    isMovingRef.current = true;
    onMovingChange(true);
  }
}

function applySurvivorBodyTransform(
  body: THREE.Group,
  model: SurvivorModelSpec,
  sample: ReturnType<typeof computeAnimationSample>,
  totalYaw: number,
): void {
  const isGltf =
    model.modelUrl !== undefined && model.modelUrl !== null && model.modelUrl.length > 0;
  body.position.set(0, isGltf ? 0 : sample.yOffset, 0);
  body.rotation.set(isGltf ? 0 : sample.pitchRad, totalYaw, isGltf ? 0 : sample.rollRad, "YXZ");
  body.scale.set(1, isGltf ? 1 : sample.scaleY, 1);
}

export function stepSurvivorMotionFrame(
  root: THREE.Group,
  body: THREE.Group,
  refs: MotionRefs,
  params: SurvivorMotionParams,
  clampedDelta: number,
  setIsMoving: (v: boolean) => void,
  setDamageFlash: (v: number) => void,
): void {
  const stillMoving = stepWaypointQueue(
    refs.currentPosRef.current,
    refs.waypointQueueRef.current,
    refs.facingRef,
    params.moveLerpSpeed,
    clampedDelta,
  );
  if (!stillMoving && refs.isMovingRef.current) {
    refs.isMovingRef.current = false;
    setIsMoving(false);
  }
  root.position.copy(refs.currentPosRef.current);
  const { sample, needsNextFrame } = resolveFrameSample(
    refs.animRef.current,
    params.flags.isDefeated,
    clampedDelta,
  );
  const yaw =
    (refs.isMovingRef.current ? refs.facingRef.current : params.targetFacingRad) +
    sample.yawOffsetRad;
  applySurvivorBodyTransform(body, params.model, sample, yaw);
  const nextFlash = Number(sample.damageFlash.toFixed(2));
  if (Math.abs(nextFlash - refs.lastDamageFlashRef.current) >= 0.04) {
    refs.lastDamageFlashRef.current = nextFlash;
    setDamageFlash(nextFlash);
  }
  if (stillMoving || needsNextFrame) params.invalidate();
}
