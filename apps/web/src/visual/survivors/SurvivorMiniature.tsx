import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useCallback, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import type { VisualAnimationState } from "../animations";
import { DEFAULT_SURVIVOR_SCALE, MAX_CLICK_POINTER_DELTA } from "./constants";
import { GltfSurvivorModel } from "./GltfSurvivorModel";
import { SurvivorIndicators } from "./SurvivorIndicators";
import type {
  ModelLoadStatus,
  SurvivorMiniatureProps,
  SurvivorModelSpec,
  SurvivorVisualState,
  WorldVec3,
} from "./types";
import {
  useResolvedSurvivorPool,
  useSurvivorMotion,
  type ProceduralResourcePool,
} from "./useSurvivorMotion";
import { resolveSurvivorVisualFlags } from "./visualState";

export interface SurvivorMiniatureInternalProps extends SurvivorMiniatureProps {
  readonly resourcePool?: ProceduralResourcePool;
  readonly labelHeight?: number;
}

function resolveTargetFacing(
  state: SurvivorVisualState,
  position: WorldVec3,
  fallbackRad: number,
): number {
  const target = state.activeAnimation?.targetPosition;
  if (target) {
    const dx = target[0] - position[0];
    const dz = target[2] - position[2];
    if (Math.hypot(dx, dz) > 0.01) return Math.atan2(dx, dz);
  }
  return fallbackRad;
}

function resolveSkeletalState(
  isDefeated: boolean,
  isMoving: boolean,
  kind: string | undefined,
  archetype: SurvivorModelSpec["archetype"],
): VisualAnimationState {
  if (isDefeated) return "DYING";
  if (isMoving) return "WALKING";
  if (kind === "attack") return archetype === "mage" ? "CASTING" : "ATTACKING";
  if (kind === "interact") return "OPENING";
  if (kind === "damage") return "TAKING_DAMAGE";
  return "IDLE";
}

function useSurvivorPointerHandlers(
  entityId: string,
  zoneId: string,
  invalidate: () => void,
  setLocalHovered: (hovered: boolean) => void,
  callbacks: Pick<SurvivorMiniatureProps, "onSelect" | "onHoverChange" | "onModelStatusChange">,
) {
  const { onSelect, onHoverChange, onModelStatusChange } = callbacks;
  const handlePointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setLocalHovered(true);
      onHoverChange?.(entityId, zoneId);
      invalidate();
    },
    [onHoverChange, entityId, zoneId, invalidate, setLocalHovered],
  );
  const handlePointerOut = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setLocalHovered(false);
      onHoverChange?.(null, null);
      invalidate();
    },
    [onHoverChange, invalidate, setLocalHovered],
  );
  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta < MAX_CLICK_POINTER_DELTA) onSelect?.(entityId, zoneId);
    },
    [onSelect, entityId, zoneId],
  );
  const handleModelStatus = useCallback(
    (status: ModelLoadStatus) => onModelStatusChange?.(entityId, status),
    [onModelStatusChange, entityId],
  );
  return { handlePointerOver, handlePointerOut, handleClick, handleModelStatus };
}

function useSurvivorMiniatureState(
  props: SurvivorMiniatureInternalProps,
  rootGroupRef: React.RefObject<THREE.Group | null>,
  bodyGroupRef: React.RefObject<THREE.Group | null>,
) {
  const { state, model, position, reducedMotion = false, moveLerpSpeed = 7.5 } = props;
  const invalidate = useThree((s) => s.invalidate);
  const activePool = useResolvedSurvivorPool(props.resourcePool, model.baseRadius);
  const [localHovered, setLocalHovered] = useState(false);
  const effectiveState = useMemo(
    () => ({ ...state, isHovered: state.isHovered ?? localHovered }),
    [state, localHovered],
  );
  const flags = useMemo(
    () => resolveSurvivorVisualFlags(effectiveState, model),
    [effectiveState, model],
  );
  const targetFacingRad = useMemo(
    () => resolveTargetFacing(state, position, flags.facingRad),
    [state, position, flags.facingRad],
  );
  const motion = useSurvivorMotion(rootGroupRef, bodyGroupRef, {
    state,
    model,
    flags,
    position,
    targetFacingRad,
    reducedMotion,
    moveLerpSpeed,
    invalidate,
  });
  const handlers = useSurvivorPointerHandlers(
    state.entityId,
    state.zoneId,
    invalidate,
    setLocalHovered,
    props,
  );
  const skeletalState = resolveSkeletalState(
    flags.isDefeated,
    motion.isMoving,
    state.activeAnimation?.kind,
    model.archetype,
  );
  const pulseFactor = state.isActiveTurn && !flags.isDefeated && !reducedMotion ? 0.5 : 0;
  return { activePool, effectiveState, flags, motion, handlers, skeletalState, pulseFactor };
}

export function SurvivorMiniature(props: SurvivorMiniatureInternalProps) {
  const {
    state,
    model,
    scale = DEFAULT_SURVIVOR_SCALE,
    labelMode = "always",
    reducedMotion = false,
    deferSecondaryAssets = false,
    deferModelLoad = false,
    labelHeight,
  } = props;
  const rootGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const { activePool, effectiveState, flags, motion, handlers, skeletalState, pulseFactor } =
    useSurvivorMiniatureState(props, rootGroupRef, bodyGroupRef);

  return (
    <group
      ref={rootGroupRef}
      name={`survivor-miniature-${state.entityId}`}
      scale={[scale, scale, scale]}
      onPointerOver={handlers.handlePointerOver}
      onPointerOut={handlers.handlePointerOut}
      onClick={handlers.handleClick}
    >
      <group ref={bodyGroupRef}>
        <GltfSurvivorModel
          model={model}
          flags={flags}
          pool={activePool}
          damageFlash={motion.damageFlash}
          animationState={skeletalState}
          equippedHandItemIds={state.equippedHandItemIds}
          reducedMotion={reducedMotion}
          deferSecondaryAssets={deferSecondaryAssets}
          deferModelLoad={deferModelLoad}
          onStatusChange={handlers.handleModelStatus}
        />
      </group>
      <SurvivorIndicators
        state={effectiveState}
        flags={flags}
        pool={activePool}
        labelMode={labelMode}
        pulseFactor={pulseFactor}
        labelHeight={labelHeight}
      />
    </group>
  );
}
