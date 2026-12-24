import { memo, useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import type * as THREE from "three";
import { Html } from "../HtmlOverlay";
import type { VisualAnimationState } from "../animations";
import { sampleEnemyAnimation } from "./animation";
import { getEnemyVisualSpec, quarterTurnToRadians } from "./archetypes";
import styles from "./EnemyCrowdBadge.module.css";
import { EnemyHitboxAndRing, EnemyModelContent } from "./EnemyMiniatureParts";
import { createEnemyAssetCache, type EnemyAssetCache } from "./geometryCache";
import { ProceduralEnemySculpt } from "./ProceduralEnemySculpt";
import {
  MINIATURE_BASE_Y,
  type EnemyArchetype,
  type EnemyHoverIntent,
  type EnemySelectIntent,
  type EnemyVisualInstance,
  type EnemyVisualState,
  type WorldVec3,
} from "./types";

export interface EnemyMiniatureProps {
  readonly enemy: EnemyVisualInstance;
  readonly position?: WorldVec3;
  readonly facingRadians?: number;
  readonly assetCache?: EnemyAssetCache;
  readonly isHovered?: boolean;
  readonly isInteractable?: boolean;
  readonly stackCount?: number;
  readonly onSelectEnemy?: (intent: EnemySelectIntent) => void;
  readonly onHoverEnemy?: (intent: EnemyHoverIntent | null) => void;
}

const DEFAULT_POSITION: WorldVec3 = [0, MINIATURE_BASE_Y, 0];

function resolveSkeletalState(
  visualState: EnemyVisualState,
  archetype: EnemyArchetype,
): VisualAnimationState {
  if (visualState === "eliminated") return "DYING";
  if (visualState === "damaged") return "TAKING_DAMAGE";
  if (visualState === "attacking") return archetype === "necromancer" ? "CASTING" : "ATTACKING";
  if (visualState === "moving") return archetype === "runner" ? "RUNNING" : "WALKING";
  return "IDLE";
}

interface EnemyFrameState {
  readonly enemy: EnemyVisualInstance;
  readonly position: WorldVec3;
  readonly visualState: EnemyVisualState;
  readonly isTargeted: boolean;
  readonly isHovered: boolean;
  readonly isInteractable: boolean;
  readonly resolvedFacing: number;
  readonly baseRadius: number;
  readonly transitionKey: string;
  readonly invalidate: () => void;
}

function applyEnemyFrameTransforms(
  group: THREE.Group,
  ring: THREE.Mesh | null,
  state: EnemyFrameState,
  elapsedSec: number,
): boolean {
  const sample = sampleEnemyAnimation({
    state: state.visualState,
    elapsedSec,
    durationSec: state.enemy.transition?.durationSec,
    fromPosition: state.enemy.transition?.fromPosition,
    toPosition: state.position,
    targetPosition: state.enemy.transition?.targetPosition,
    isTargeted: state.isTargeted,
  });
  group.visible = sample.visible;
  const hasGltf = state.enemy.modelUrl !== undefined && state.enemy.modelUrl.length > 0;
  group.position.set(
    state.position[0] + sample.offsetX,
    MINIATURE_BASE_Y + (hasGltf ? 0 : sample.offsetY),
    state.position[2] + sample.offsetZ,
  );
  group.rotation.set(hasGltf ? 0 : sample.tiltX, state.resolvedFacing, hasGltf ? 0 : sample.tiltZ);
  group.scale.setScalar(sample.scale);

  if (ring) {
    const showRing = state.isInteractable && (state.isTargeted || state.isHovered);
    ring.visible = showRing && sample.visible;
    if (showRing) {
      const pulseScale = state.baseRadius * (1.16 + sample.targetPulse * 0.14);
      ring.scale.set(pulseScale, pulseScale, 1);
    }
  }
  return sample.active;
}

function useEnemyAnimationFrame(
  rootRef: RefObject<THREE.Group | null>,
  ringRef: RefObject<THREE.Mesh | null>,
  state: EnemyFrameState,
): void {
  const elapsedRef = useRef<number>(0);
  const lastTransitionKeyRef = useRef<string>(state.transitionKey);

  useEffect(() => {
    if (lastTransitionKeyRef.current !== state.transitionKey) {
      lastTransitionKeyRef.current = state.transitionKey;
      elapsedRef.current = 0;
      state.invalidate();
    }
  }, [state]);

  useFrame((_, delta) => {
    const group = rootRef.current;
    if (!group) return;
    elapsedRef.current += Math.min(delta, 0.05);
    if (applyEnemyFrameTransforms(group, ringRef.current, state, elapsedRef.current)) {
      state.invalidate();
    }
  });
}

function useEnemyInteractionHandlers(
  enemy: EnemyVisualInstance,
  isInteractable: boolean,
  onSelectEnemy?: (intent: EnemySelectIntent) => void,
  onHoverEnemy?: (intent: EnemyHoverIntent | null) => void,
) {
  return {
    onClick: isInteractable
      ? (event: ThreeEvent<MouseEvent>) => {
          if (!onSelectEnemy) return;
          event.stopPropagation();
          if (event.delta < 8) {
            onSelectEnemy({
              kind: "select_enemy",
              enemyId: enemy.id,
              zoneId: enemy.zoneId,
              typeId: enemy.typeId,
            });
          }
        }
      : undefined,
    onPointerOver: isInteractable
      ? (event: ThreeEvent<PointerEvent>) => {
          if (!onHoverEnemy) return;
          event.stopPropagation();
          onHoverEnemy({
            kind: "hover_enemy",
            enemyId: enemy.id,
            zoneId: enemy.zoneId,
            typeId: enemy.typeId,
          });
        }
      : undefined,
    onPointerOut: isInteractable ? () => onHoverEnemy?.(null) : undefined,
  };
}

function useResolvedEnemyCache(assetCache?: EnemyAssetCache): EnemyAssetCache {
  const ownCache = useMemo(() => (assetCache ? null : createEnemyAssetCache()), [assetCache]);
  useEffect(
    () => () => {
      ownCache?.dispose();
    },
    [ownCache],
  );
  return assetCache ?? ownCache!;
}

function useEnemyMiniatureState(props: EnemyMiniatureProps) {
  const { enemy, position = DEFAULT_POSITION, isHovered = false, isInteractable = true } = props;
  const invalidate = useThree((state) => state.invalidate);
  const cache = useResolvedEnemyCache(props.assetCache);
  const spec = useMemo(() => getEnemyVisualSpec(enemy.typeId), [enemy.typeId]);
  const rootRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const visualState = enemy.transition?.state ?? enemy.visualState ?? "idle";
  const isTargeted = enemy.isTargeted === true || visualState === "targeted";
  const transitionKey = `${visualState}:${enemy.transition?.eventKey ?? ""}:${position[0]},${position[2]}`;
  const resolvedFacing =
    props.facingRadians ??
    enemy.facingRadians ??
    (enemy.facing !== undefined ? quarterTurnToRadians(enemy.facing) : 0);

  useEnemyAnimationFrame(rootRef, ringRef, {
    enemy,
    position,
    visualState,
    isTargeted,
    isHovered,
    isInteractable,
    resolvedFacing,
    baseRadius: spec.baseRadius,
    transitionKey,
    invalidate,
  });
  const handlers = useEnemyInteractionHandlers(
    enemy,
    isInteractable,
    props.onSelectEnemy,
    props.onHoverEnemy,
  );
  return {
    cache,
    spec,
    rootRef,
    ringRef,
    visualState,
    isTargeted,
    resolvedFacing,
    handlers,
    position,
    isHovered,
    isInteractable,
  };
}

export const EnemyMiniature = memo(function EnemyMiniature(props: EnemyMiniatureProps) {
  const s = useEnemyMiniatureState(props);
  const fallback = (
    <ProceduralEnemySculpt
      archetype={s.spec.archetype}
      baseRadius={s.spec.baseRadius}
      baseHeight={s.spec.baseHeight}
      geometries={s.cache.geometries}
      materials={s.cache.materials[s.spec.archetype]}
    />
  );

  return (
    <group
      ref={s.rootRef}
      name={`enemy-miniature-${props.enemy.id}`}
      position={[s.position[0], MINIATURE_BASE_Y, s.position[2]]}
      rotation={[0, s.resolvedFacing, 0]}
      {...s.handlers}
    >
      <EnemyHitboxAndRing
        enemyId={props.enemy.id}
        archetype={s.spec.archetype}
        baseRadius={s.spec.baseRadius}
        bodyHeight={s.spec.bodyHeight}
        isInteractable={s.isInteractable}
        showRing={s.isInteractable && (s.isTargeted || s.isHovered)}
        ringRef={s.ringRef}
        cache={s.cache}
      />
      <EnemyModelContent
        enemy={props.enemy}
        archetype={s.spec.archetype}
        bodyHeight={s.spec.bodyHeight}
        baseRadius={s.spec.baseRadius}
        skeletalState={resolveSkeletalState(s.visualState, s.spec.archetype)}
        fallback={fallback}
      />
      {props.stackCount !== undefined && props.stackCount >= 2 && s.visualState !== "eliminated" ? (
        <Html
          position={[0, s.spec.bodyHeight + 0.12, 0]}
          center
          zIndexRange={[24, 0]}
          style={{ pointerEvents: "none" }}
        >
          <span
            className={`${styles.stackBadge} ${
              s.isHovered || s.isTargeted ? styles.stackBadgeHighlighted : ""
            }`}
            style={{ backgroundColor: s.spec.palette.baseRing }}
            aria-label={`${props.stackCount} ${s.spec.label}`}
          >
            {`x${props.stackCount}`}
          </span>
        </Html>
      ) : null}
    </group>
  );
});
