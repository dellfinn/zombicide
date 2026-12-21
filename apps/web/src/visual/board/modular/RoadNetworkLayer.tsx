import { useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import type { BoardFloorPlan, BoardGridMetrics } from "./contractTypes.ts";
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

function RoadNetworkMesh({
  placement,
  material,
  sharedUnitPlane,
  receiveShadow,
}: {
  readonly placement: RoadNetworkPlacement;
  readonly material: THREE.MeshStandardMaterial;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly receiveShadow: boolean;
}) {
  return (
    <mesh
      name={`road-network-${placement.zoneId}`}
      geometry={sharedUnitPlane}
      material={material}
      position={[placement.position[0], placement.position[1], placement.position[2]]}
      rotation={[-Math.PI / 2, 0, placement.rotationY]}
      scale={[placement.width, placement.depth, 1]}
      receiveShadow={receiveShadow}
      raycast={NOOP_RAYCAST}
    />
  );
}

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

  if (placements.length === 0) return null;

  return (
    <group name="modular-floor-layer-road-network" raycast={NOOP_RAYCAST}>
      {placements.map((placement) => {
        const material = materialByVariant.get(placement.variantId);
        if (!material) return null;
        return (
          <RoadNetworkMesh
            key={placement.zoneId}
            placement={placement}
            material={material}
            sharedUnitPlane={sharedUnitPlane}
            receiveShadow={receiveShadow}
          />
        );
      })}
    </group>
  );
}
