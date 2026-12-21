import type { EnemyAnimationSample, EnemyVisualState, WorldVec3 } from "./types";

export const DEFAULT_ANIMATION_DURATIONS: Readonly<Record<EnemyVisualState, number>> = {
  idle: 0,
  targeted: 1.4,
  damaged: 0.42,
  eliminated: 0.52,
  moving: 0.45,
  attacking: 0.38,
};

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 3;
}

function easeInOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 2 * clamped * clamped : 1 - (-2 * clamped + 2) ** 2 / 2;
}

export interface SampleEnemyAnimationParams {
  readonly state: EnemyVisualState;
  readonly elapsedSec: number;
  readonly durationSec?: number;
  readonly fromPosition?: WorldVec3;
  readonly toPosition: WorldVec3;
  readonly targetPosition?: WorldVec3;
  readonly isTargeted?: boolean;
}

function sampleDamaged(
  progress: number,
  targetPulse: number,
  isTargeted: boolean,
): EnemyAnimationSample {
  const decay = 1 - progress;
  const shake = Math.sin(progress * Math.PI * 5) * 0.08 * decay;
  return {
    offsetX: shake,
    offsetY: 0,
    offsetZ: -0.05 * Math.sin(progress * Math.PI),
    scale: 1,
    tiltX: -0.18 * Math.sin(progress * Math.PI),
    tiltZ: shake * 1.6,
    emissiveIntensity: 0.95 * decay,
    targetPulse,
    visible: true,
    active: progress < 1 || isTargeted,
  };
}

function sampleEliminated(progress: number): EnemyAnimationSample {
  const eased = easeOutCubic(progress);
  return {
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    scale: Math.max(0, 1 - eased),
    tiltX: eased * 0.85,
    tiltZ: eased * 0.35,
    emissiveIntensity: 0.65 * (1 - eased),
    targetPulse: 0,
    visible: progress < 1,
    active: progress < 1,
  };
}

function sampleMoving(
  progress: number,
  fromPosition: WorldVec3 | undefined,
  toPosition: WorldVec3,
  targetPulse: number,
  isTargeted: boolean,
): EnemyAnimationSample {
  const eased = easeInOutQuad(progress);
  const start = fromPosition ?? toPosition;
  const rawOffsetX = (start[0] - toPosition[0]) * (1 - eased);
  const rawOffsetZ = (start[2] - toPosition[2]) * (1 - eased);
  const offsetX = progress >= 1 || Object.is(rawOffsetX, -0) ? 0 : rawOffsetX;
  const offsetZ = progress >= 1 || Object.is(rawOffsetZ, -0) ? 0 : rawOffsetZ;
  const stepHop = Math.sin(progress * Math.PI * 2);
  const offsetY = Math.max(0, Math.abs(stepHop) * 0.14 * (1 - Math.abs(2 * progress - 1) * 0.2));
  return {
    offsetX,
    offsetY: progress >= 1 ? 0 : offsetY,
    offsetZ,
    scale: 1,
    tiltX: progress >= 1 ? 0 : 0.1 * Math.sin(progress * Math.PI),
    tiltZ: progress >= 1 ? 0 : 0.08 * Math.sin(progress * Math.PI * 2),
    emissiveIntensity: isTargeted ? 0.22 + targetPulse * 0.25 : 0,
    targetPulse,
    visible: true,
    active: progress < 1 || isTargeted,
  };
}

function sampleAttacking(
  progress: number,
  toPosition: WorldVec3,
  targetPosition: WorldVec3 | undefined,
  targetPulse: number,
  isTargeted: boolean,
): EnemyAnimationSample {
  const lungeCurve = Math.sin(progress * Math.PI);
  let dirX = 0;
  let dirZ = 1;
  if (targetPosition) {
    const dx = targetPosition[0] - toPosition[0];
    const dz = targetPosition[2] - toPosition[2];
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) {
      dirX = dx / len;
      dirZ = dz / len;
    }
  }
  const lungeDist = 0.26 * lungeCurve;
  return {
    offsetX: dirX * lungeDist,
    offsetY: 0.06 * lungeCurve,
    offsetZ: dirZ * lungeDist,
    scale: 1 + 0.04 * lungeCurve,
    tiltX: 0.22 * lungeCurve,
    tiltZ: 0,
    emissiveIntensity: 0.35 * lungeCurve + (isTargeted ? 0.22 : 0),
    targetPulse,
    visible: true,
    active: progress < 1 || isTargeted,
  };
}

function sampleIdleOrTargeted(
  state: "idle" | "targeted",
  targetPulse: number,
  isTargeted: boolean,
): EnemyAnimationSample {
  if (state === "targeted") {
    return {
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      scale: 1 + targetPulse * 0.03,
      tiltX: 0,
      tiltZ: 0,
      emissiveIntensity: 0.25 + targetPulse * 0.32,
      targetPulse,
      visible: true,
      active: true,
    };
  }
  return {
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
    scale: 1,
    tiltX: 0,
    tiltZ: 0,
    emissiveIntensity: isTargeted ? 0.22 + targetPulse * 0.25 : 0,
    targetPulse,
    visible: true,
    active: isTargeted,
  };
}

export function sampleEnemyAnimation(params: SampleEnemyAnimationParams): EnemyAnimationSample {
  const {
    state,
    elapsedSec,
    fromPosition,
    toPosition,
    targetPosition,
    isTargeted = false,
  } = params;
  const duration = Math.max(0.05, params.durationSec ?? DEFAULT_ANIMATION_DURATIONS[state]);
  const t = Math.max(0, elapsedSec);
  const targetPulse =
    isTargeted || state === "targeted"
      ? 0.5 + 0.5 * Math.sin((t / DEFAULT_ANIMATION_DURATIONS.targeted) * Math.PI * 2)
      : 0;

  if (state === "idle" || state === "targeted") {
    return sampleIdleOrTargeted(state, targetPulse, isTargeted);
  }
  const progress = Math.min(1, t / duration);
  if (state === "damaged") return sampleDamaged(progress, targetPulse, isTargeted);
  if (state === "eliminated") return sampleEliminated(progress);
  if (state === "moving") {
    return sampleMoving(progress, fromPosition, toPosition, targetPulse, isTargeted);
  }
  return sampleAttacking(progress, toPosition, targetPosition, targetPulse, isTargeted);
}
