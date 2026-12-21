import { Component, type ReactNode, type RefObject } from "react";
import type * as THREE from "three";
import type { VisualAnimationState } from "../animations";
import type { EnemyAssetCache } from "./geometryCache";
import { GltfEnemyModel } from "./GltfEnemyModel";
import type { EnemyArchetype, EnemyVisualInstance } from "./types";

class ModelErrorBoundary extends Component<
  { readonly fallback: ReactNode; readonly children: ReactNode },
  { readonly hasError: boolean }
> {
  constructor(props: { readonly fallback: ReactNode; readonly children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError(): { readonly hasError: boolean } {
    return { hasError: true };
  }
  override render(): ReactNode {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export function EnemyModelContent({
  enemy,
  archetype,
  bodyHeight,
  baseRadius,
  skeletalState,
  fallback,
}: {
  readonly enemy: EnemyVisualInstance;
  readonly archetype: EnemyArchetype;
  readonly bodyHeight: number;
  readonly baseRadius: number;
  readonly skeletalState: VisualAnimationState;
  readonly fallback: ReactNode;
}) {
  const modelUrl = enemy.modelUrl;
  if (modelUrl === undefined || modelUrl.length === 0) return fallback;
  return (
    <ModelErrorBoundary key={modelUrl} fallback={fallback}>
      <GltfEnemyModel
        enemyId={enemy.id}
        archetype={archetype}
        modelUrl={modelUrl}
        animationUrl={enemy.animationUrl}
        targetHeight={bodyHeight}
        targetDiameter={baseRadius * (archetype === "necromancer" ? 4.5 : 6)}
        baseHeight={0}
        animationState={skeletalState}
        fallback={fallback}
      />
    </ModelErrorBoundary>
  );
}

export function EnemyHitboxAndRing({
  enemyId,
  archetype,
  baseRadius,
  bodyHeight,
  isInteractable,
  showRing,
  ringRef,
  cache,
}: {
  readonly enemyId: string;
  readonly archetype: EnemyArchetype;
  readonly baseRadius: number;
  readonly bodyHeight: number;
  readonly isInteractable: boolean;
  readonly showRing: boolean;
  readonly ringRef: RefObject<THREE.Mesh | null>;
  readonly cache: EnemyAssetCache;
}) {
  const hitRadius = Math.max(0.46, baseRadius * 1.45);
  const hitHeight = Math.max(1.45, bodyHeight * 1.15);
  return (
    <>
      {isInteractable ? (
        <mesh
          name={`enemy-hitbox-${enemyId}`}
          geometry={cache.geometries.cylinder12}
          material={cache.hitColliderMaterial}
          position={[0, hitHeight * 0.5, 0]}
          scale={[hitRadius, hitHeight, hitRadius]}
        />
      ) : null}
      <mesh
        ref={ringRef}
        geometry={cache.geometries.targetRing}
        material={cache.materials[archetype].targetRing}
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[baseRadius * 1.2, baseRadius * 1.2, 1]}
        visible={showRing}
      />
    </>
  );
}
