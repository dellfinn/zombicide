import { useEffect, useRef, type JSX } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, type PointLight } from "three";

export const ACTIVE_HERO_LIGHT_DEFAULT_COLOR = "#ffaa55";
export const ACTIVE_HERO_LIGHT_DEFAULT_INTENSITY = 5.5;
export const ACTIVE_HERO_LIGHT_DEFAULT_DISTANCE = 5.2;
export const ACTIVE_HERO_LIGHT_DEFAULT_DECAY = 1.65;
export const ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET = 1.35;
export const ACTIVE_HERO_LIGHT_FLICKER_MIN = 0.88;
export const ACTIVE_HERO_LIGHT_FLICKER_MAX = 1.12;

const POSITION_DAMP_LAMBDA = 9.0;
const POSITION_SETTLE_EPSILON_SQ = 1e-5;
const FLICKER_INVALIDATE_INTERVAL_SEC = 0.05;

export interface ActiveHeroLightProps {
  readonly position: readonly [number, number, number] | null;
  readonly color?: string;
  readonly intensity?: number;
  readonly distance?: number;
  readonly reducedMotion?: boolean;
}

export function resolveActiveHeroLightPosition(
  position: readonly [number, number, number] | null,
  heightOffset: number = ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET,
): readonly [number, number, number] | null {
  if (!position) return null;
  const [x, y, z] = position;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const safeOffset = Number.isFinite(heightOffset)
    ? heightOffset
    : ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET;
  return [x, y + safeOffset, z];
}

export function computeHeroLanternFlicker(elapsedSec: number, reducedMotion: boolean): number {
  if (reducedMotion || !Number.isFinite(elapsedSec)) return 1.0;
  const wave =
    Math.sin(elapsedSec * 3.1) * 0.045 +
    Math.sin(elapsedSec * 7.3 + 1.1) * 0.025 +
    Math.cos(elapsedSec * 12.7 + 0.4) * 0.015;
  return Math.min(
    ACTIVE_HERO_LIGHT_FLICKER_MAX,
    Math.max(ACTIVE_HERO_LIGHT_FLICKER_MIN, 1.0 + wave),
  );
}

interface HeroLightFrameParams {
  readonly light: PointLight;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly intensity: number;
  readonly reducedMotion: boolean;
  readonly elapsedSec: number;
  readonly rawDelta: number;
  readonly initializedRef: { current: boolean };
  readonly flickerAccumRef: { current: number };
  readonly invalidate: () => void;
}

function stepHeroLightFrame(p: HeroLightFrameParams): void {
  const { light, targetX, targetY, targetZ, intensity, reducedMotion, invalidate } = p;
  if (reducedMotion) {
    if (
      light.position.x !== targetX ||
      light.position.y !== targetY ||
      light.position.z !== targetZ ||
      light.intensity !== intensity
    ) {
      light.position.set(targetX, targetY, targetZ);
      light.intensity = intensity;
      invalidate();
    }
    return;
  }
  const delta = Math.min(Math.max(p.rawDelta, 0), 0.05);
  if (!p.initializedRef.current) {
    light.position.set(targetX, targetY, targetZ);
    p.initializedRef.current = true;
  } else {
    light.position.x = MathUtils.damp(light.position.x, targetX, POSITION_DAMP_LAMBDA, delta);
    light.position.y = MathUtils.damp(light.position.y, targetY, POSITION_DAMP_LAMBDA, delta);
    light.position.z = MathUtils.damp(light.position.z, targetZ, POSITION_DAMP_LAMBDA, delta);
  }
  const dx = targetX - light.position.x;
  const dy = targetY - light.position.y;
  const dz = targetZ - light.position.z;
  const isMoving = dx * dx + dy * dy + dz * dz > POSITION_SETTLE_EPSILON_SQ;
  light.intensity = intensity * computeHeroLanternFlicker(p.elapsedSec, false);
  if (isMoving) {
    p.flickerAccumRef.current = 0;
    invalidate();
  } else {
    p.flickerAccumRef.current += delta;
    if (p.flickerAccumRef.current >= FLICKER_INVALIDATE_INTERVAL_SEC) {
      p.flickerAccumRef.current = 0;
      invalidate();
    }
  }
}

function useHeroLightLoop(
  lightRef: React.RefObject<PointLight | null>,
  target: readonly [number, number, number] | null,
  intensity: number,
  reducedMotion: boolean,
): void {
  const invalidate = useThree((state) => state.invalidate);
  const initializedRef = useRef(false);
  const flickerAccumRef = useRef(0);

  useEffect(() => {
    if (!target) {
      initializedRef.current = false;
      invalidate();
      return;
    }
    const light = lightRef.current;
    if (light && (reducedMotion || !initializedRef.current)) {
      light.position.set(target[0], target[1], target[2]);
      light.intensity = intensity;
      initializedRef.current = true;
    }
    invalidate();
  });

  useFrame((state, rawDelta) => {
    if (!lightRef.current || !target) return;
    stepHeroLightFrame({
      light: lightRef.current,
      targetX: target[0],
      targetY: target[1],
      targetZ: target[2],
      intensity,
      reducedMotion,
      elapsedSec: state.clock.getElapsedTime(),
      rawDelta,
      initializedRef,
      flickerAccumRef,
      invalidate,
    });
  });
}

export function ActiveHeroLight({
  position,
  color = ACTIVE_HERO_LIGHT_DEFAULT_COLOR,
  intensity = ACTIVE_HERO_LIGHT_DEFAULT_INTENSITY,
  distance = ACTIVE_HERO_LIGHT_DEFAULT_DISTANCE,
  reducedMotion = false,
}: ActiveHeroLightProps): JSX.Element | null {
  const lightRef = useRef<PointLight | null>(null);
  const target = resolveActiveHeroLightPosition(position);
  useHeroLightLoop(lightRef, target, intensity, reducedMotion);

  if (!target) return null;
  return (
    <pointLight
      ref={lightRef}
      name="active-hero-lantern-light"
      position={[target[0], target[1], target[2]]}
      color={color}
      intensity={intensity}
      distance={distance}
      decay={ACTIVE_HERO_LIGHT_DEFAULT_DECAY}
    />
  );
}
