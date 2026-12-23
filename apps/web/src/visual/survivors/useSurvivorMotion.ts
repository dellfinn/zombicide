import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { ANIMATION_DURATIONS_MS, DEFAULT_MINIATURE_BASE_RADIUS } from "./constants";
import { createProceduralResourcePool, type ProceduralResourcePool } from "./proceduralAssets";
import {
  enqueueWaypoints,
  POSITION_EPSILON,
  resolveTransitionWaypoints,
  shouldTeleportZoneTransition,
  stepSurvivorMotionFrame,
  type AnimationRuntime,
  type SurvivorMotionParams,
} from "./survivorMotionHelpers";
import type { SurvivorVisualState, WorldVec3 } from "./types";

export type { ProceduralResourcePool };

export function useResolvedSurvivorPool(
  resourcePool: ProceduralResourcePool | undefined,
  baseRadius: number | undefined,
): ProceduralResourcePool {
  const ownPool = useMemo(
    () =>
      resourcePool
        ? null
        : createProceduralResourcePool(baseRadius ?? DEFAULT_MINIATURE_BASE_RADIUS),
    [resourcePool, baseRadius],
  );
  useEffect(
    () => () => {
      ownPool?.dispose();
    },
    [ownPool],
  );
  return resourcePool ?? ownPool!;
}

function useWaypointSync(
  rootGroupRef: RefObject<THREE.Group | null>,
  currentPosRef: RefObject<THREE.Vector3>,
  waypointQueueRef: RefObject<THREE.Vector3[]>,
  isMovingRef: RefObject<boolean>,
  params: {
    zoneId: string;
    position: WorldVec3;
    pathWaypoints?: readonly WorldVec3[];
    reducedMotion: boolean;
    invalidate: () => void;
    onMovingChange: (moving: boolean) => void;
  },
): void {
  const initializedRef = useRef(false);
  const lastTargetRef = useRef(new THREE.Vector3());
  const lastZoneIdRef = useRef(params.zoneId);
  const { zoneId, position, pathWaypoints, reducedMotion, invalidate, onMovingChange } = params;
  const [targetX, targetY, targetZ] = position;

  useEffect(() => {
    const nextTarget = new THREE.Vector3(targetX, targetY, targetZ);
    if (!initializedRef.current) {
      initializedRef.current = true;
      lastTargetRef.current.copy(nextTarget);
      lastZoneIdRef.current = zoneId;
      currentPosRef.current.copy(nextTarget);
      waypointQueueRef.current = [];
      rootGroupRef.current?.position.copy(nextTarget);
      invalidate();
      return;
    }
    const previousZoneId = lastZoneIdRef.current;
    const sameZone = previousZoneId === zoneId;
    const teleport = shouldTeleportZoneTransition(previousZoneId, zoneId);
    lastZoneIdRef.current = zoneId;
    if (!teleport && lastTargetRef.current.distanceTo(nextTarget) <= POSITION_EPSILON) return;
    lastTargetRef.current.copy(nextTarget);
    if (!teleport && currentPosRef.current.distanceTo(nextTarget) <= POSITION_EPSILON) return;
    if (sameZone && isMovingRef.current && waypointQueueRef.current.length > 1) {
      waypointQueueRef.current[waypointQueueRef.current.length - 1] = nextTarget;
      invalidate();
      return;
    }
    enqueueWaypoints(
      currentPosRef.current,
      nextTarget,
      resolveTransitionWaypoints(previousZoneId, zoneId, pathWaypoints),
      reducedMotion || teleport,
      rootGroupRef.current,
      waypointQueueRef,
      isMovingRef,
      onMovingChange,
    );
    invalidate();
  }, [
    zoneId,
    targetX,
    targetY,
    targetZ,
    pathWaypoints,
    reducedMotion,
    invalidate,
    onMovingChange,
    rootGroupRef,
    currentPosRef,
    waypointQueueRef,
    isMovingRef,
  ]);
}

function useAnimationEventSync(
  animRef: RefObject<AnimationRuntime>,
  state: SurvivorVisualState,
  isDefeated: boolean,
  reducedMotion: boolean,
  invalidate: () => void,
): void {
  useEffect(() => {
    const event = state.activeAnimation;
    if (isDefeated) {
      if (animRef.current.kind !== "defeated") {
        animRef.current = {
          kind: "defeated",
          eventId: `defeated-${state.entityId}`,
          elapsedMs: reducedMotion ? ANIMATION_DURATIONS_MS.defeated : 0,
          durationMs: ANIMATION_DURATIONS_MS.defeated,
          active: !reducedMotion,
        };
        invalidate();
      }
      return;
    }
    if (event && event.id !== animRef.current.eventId) {
      const durationMs = event.durationMs ?? ANIMATION_DURATIONS_MS[event.kind] ?? 400;
      animRef.current = {
        kind: event.kind,
        eventId: event.id,
        elapsedMs: reducedMotion ? durationMs : 0,
        durationMs: Math.max(80, durationMs),
        active: !reducedMotion,
      };
      invalidate();
    }
  }, [animRef, state.activeAnimation, state.entityId, isDefeated, reducedMotion, invalidate]);
}

function useMotionRefs(params: SurvivorMotionParams) {
  const currentPosRef = useRef(new THREE.Vector3(...params.position));
  const waypointQueueRef = useRef<THREE.Vector3[]>([]);
  const facingRef = useRef(params.flags.facingRad);
  const lastDamageFlashRef = useRef(0);
  const isMovingRef = useRef(false);
  const animRef = useRef<AnimationRuntime>({
    kind: params.flags.isDefeated ? "defeated" : "idle",
    eventId: null,
    elapsedMs: 0,
    durationMs: ANIMATION_DURATIONS_MS.move,
    active: false,
  });
  return { currentPosRef, waypointQueueRef, facingRef, lastDamageFlashRef, isMovingRef, animRef };
}

export function useSurvivorMotion(
  rootGroupRef: RefObject<THREE.Group | null>,
  bodyGroupRef: RefObject<THREE.Group | null>,
  params: SurvivorMotionParams,
): { damageFlash: number; isMoving: boolean } {
  const [damageFlash, setDamageFlash] = useState(0);
  const [isMoving, setIsMoving] = useState(false);
  const refs = useMotionRefs(params);

  useWaypointSync(rootGroupRef, refs.currentPosRef, refs.waypointQueueRef, refs.isMovingRef, {
    zoneId: params.state.zoneId,
    position: params.position,
    pathWaypoints: params.state.pathWaypoints,
    reducedMotion: params.reducedMotion,
    invalidate: params.invalidate,
    onMovingChange: setIsMoving,
  });
  useAnimationEventSync(
    refs.animRef,
    params.state,
    params.flags.isDefeated,
    params.reducedMotion,
    params.invalidate,
  );

  useFrame((_, delta) => {
    if (!rootGroupRef.current || !bodyGroupRef.current) return;
    stepSurvivorMotionFrame(
      rootGroupRef.current,
      bodyGroupRef.current,
      refs,
      params,
      Math.min(delta, 0.05),
      setIsMoving,
      setDamageFlash,
    );
  });

  return { damageFlash, isMoving };
}
