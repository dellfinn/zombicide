import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { BoardGridMetrics, EdgeTransitionSpec } from "./contractTypes.ts";
import { computeEdgeTransitionTransform } from "./layoutMath.ts";
import {
  buildEdgeTransitionBatches,
  buildStaticInstancedMesh,
  type TransitionMaterialKey,
} from "./modularInstancing.ts";

export interface EdgeTransitionLayerProps {
  readonly transitions: readonly EdgeTransitionSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly sharedUnitBox: THREE.BoxGeometry;
  readonly receiveShadow?: boolean;
  readonly castShadow?: boolean;
}

type TransitionMaterials = Readonly<Record<TransitionMaterialKey, THREE.MeshStandardMaterial>>;

function useTransitionMaterials(): TransitionMaterials {
  const materials = useMemo<TransitionMaterials>(
    () => ({
      thresholdStone: new THREE.MeshStandardMaterial({
        color: "#635c52",
        roughness: 0.84,
        metalness: 0.06,
      }),
      interiorThreshold: new THREE.MeshStandardMaterial({
        color: "#574a3c",
        roughness: 0.82,
        metalness: 0.05,
      }),
      wallTrim: new THREE.MeshStandardMaterial({
        color: "#342e28",
        roughness: 0.9,
        metalness: 0.06,
      }),
      archPilaster: new THREE.MeshStandardMaterial({
        color: "#6e675d",
        roughness: 0.8,
        metalness: 0.08,
      }),
      stairsStone: new THREE.MeshStandardMaterial({
        color: "#585a60",
        roughness: 0.82,
        metalness: 0.08,
      }),
      outerBevel: new THREE.MeshStandardMaterial({
        color: "#28221d",
        roughness: 0.88,
        metalness: 0.1,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      materials.thresholdStone.dispose();
      materials.interiorThreshold.dispose();
      materials.wallTrim.dispose();
      materials.archPilaster.dispose();
      materials.stairsStone.dispose();
      materials.outerBevel.dispose();
    },
    [materials],
  );
  return materials;
}

export function EdgeTransitionLayer({
  transitions,
  boardMetrics,
  gridSize,
  sharedUnitBox,
  receiveShadow = true,
  castShadow = true,
}: EdgeTransitionLayerProps) {
  const materials = useTransitionMaterials();
  const instancedBatches = useMemo(() => {
    const transforms = transitions
      .filter((t) => t.kind !== "seamless-blend")
      .map((transition) => computeEdgeTransitionTransform(transition, boardMetrics, gridSize));
    if (transforms.length === 0) return [];
    const batches = buildEdgeTransitionBatches(transforms, castShadow);
    return batches.map((batch) => ({
      key: batch.key,
      mesh: buildStaticInstancedMesh({
        name: `transition-batch-${batch.key}`,
        geometry: sharedUnitBox,
        material: materials[batch.materialKey],
        matrices: batch.matrices,
        castShadow: batch.castShadow,
        receiveShadow,
      }),
    }));
  }, [transitions, boardMetrics, gridSize, castShadow, receiveShadow, sharedUnitBox, materials]);

  useEffect(
    () => () => {
      for (const batch of instancedBatches) {
        batch.mesh.dispose();
      }
    },
    [instancedBatches],
  );

  if (instancedBatches.length === 0) return null;

  return (
    <group name="modular-floor-layer-3-transitions">
      {instancedBatches.map((batch) => (
        <primitive key={batch.key} object={batch.mesh} />
      ))}
    </group>
  );
}
