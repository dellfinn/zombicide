import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import type { BoardFloorPlan, BoardGridMetrics } from "./contractTypes.ts";
import { buildStaticInstancedMesh, composeStaticMatrix } from "./modularInstancing.ts";
import { RoadMaterialCache } from "./roadMaterialCache.ts";
import { computeRoadNetworkPlacements, type RoadNetworkPlacement } from "./roadOverlayMath.ts";

export interface RoadNetworkLayerProps {
  readonly plan: BoardFloorPlan;
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly seed?: number;
  readonly receiveShadow?: boolean;
}

const NOOP_RAYCAST: THREE.Object3D["raycast"] = () => {};

function useRoadMaterials(placements: readonly RoadNetworkPlacement[], invalidate: () => void) {
  const [materialCache] = useState(() => new RoadMaterialCache());
  const materialByVariant = useMemo(
    () => materialCache.getMaterialsForPlacements(placements),
    [materialCache, placements],
  );
  useEffect(() => {
    materialCache.setInvalidate(invalidate);
  }, [materialCache, invalidate]);
  useEffect(() => {
    materialCache.ensureLoaded(materialByVariant.keys());
  }, [materialCache, materialByVariant]);
  useEffect(() => {
    return () => {
      materialCache.disposeAll();
    };
  }, [materialCache]);
  return materialByVariant;
}

export function RoadNetworkLayer({
  plan,
  boardMetrics,
  gridSize,
  sharedUnitPlane,
  seed,
  receiveShadow = true,
}: RoadNetworkLayerProps) {
  const invalidate = useThree((state) => state.invalidate);
  const placements = useMemo(
    () => computeRoadNetworkPlacements(plan, boardMetrics, gridSize, seed),
    [plan, boardMetrics, gridSize, seed],
  );
  const materialByVariant = useRoadMaterials(placements, invalidate);

  const instancedRoads = useMemo(() => {
    if (placements.length === 0) return [];
    const grouped = new Map<
      string,
      { material: THREE.MeshStandardMaterial; matrices: THREE.Matrix4[] }
    >();
    for (const placement of placements) {
      const material = materialByVariant.get(placement.variantId);
      if (!material) continue;
      const matrix = composeStaticMatrix({
        position: placement.position,
        rotation: [-Math.PI / 2, 0, placement.rotationY],
        scale: [placement.width, placement.depth, 1],
      });
      const existing = grouped.get(placement.variantId);
      if (existing) {
        existing.matrices.push(matrix);
      } else {
        grouped.set(placement.variantId, { material, matrices: [matrix] });
      }
    }
    return [...grouped.entries()].map(([variantId, bucket]) => {
      const mesh = buildStaticInstancedMesh({
        name: `road-network-instanced-${variantId}`,
        geometry: sharedUnitPlane,
        material: bucket.material,
        matrices: bucket.matrices,
        castShadow: false,
        receiveShadow,
      });
      mesh.raycast = NOOP_RAYCAST;
      return { variantId, mesh };
    });
  }, [placements, materialByVariant, sharedUnitPlane, receiveShadow]);

  useEffect(
    () => () => {
      for (const item of instancedRoads) {
        item.mesh.dispose();
      }
    },
    [instancedRoads],
  );

  if (instancedRoads.length === 0) return null;

  return (
    <group name="modular-floor-layer-road-network" raycast={NOOP_RAYCAST}>
      {instancedRoads.map((item) => (
        <primitive key={item.variantId} object={item.mesh} />
      ))}
    </group>
  );
}
