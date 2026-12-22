import { useEffect, useMemo } from "react";
import type * as THREE from "three";
import type { BoardGridMetrics, FloorDecalPlacement, ZoneFloorSpec } from "./contractTypes.ts";
import { computeDecalWorldTransform, computeZoneWorldTransform } from "./layoutMath.ts";
import { buildStaticInstancedMesh, composeStaticMatrix } from "./modularInstancing.ts";
import type { PbrResourcePool } from "./pbrMaterialPool.ts";

export interface FloorDecalLayerProps {
  readonly decals: readonly FloorDecalPlacement[];
  readonly zones: readonly ZoneFloorSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly materialPool: PbrResourcePool<THREE.MeshStandardMaterial>;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly receiveShadow?: boolean;
}

interface DecalMaterialBucket {
  readonly key: string;
  readonly material: THREE.MeshStandardMaterial;
  readonly matrices: THREE.Matrix4[];
}

function buildDecalMaterialBuckets(
  decals: readonly FloorDecalPlacement[],
  zones: readonly ZoneFloorSpec[],
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  materialPool: PbrResourcePool<THREE.MeshStandardMaterial>,
): readonly DecalMaterialBucket[] {
  if (decals.length === 0 || zones.length === 0) return [];
  const zoneTransformById = new Map(
    zones.map((zone) => [zone.zoneId, computeZoneWorldTransform(zone, boardMetrics, gridSize)]),
  );

  const bucketsByMaterial = new Map<THREE.MeshStandardMaterial, DecalMaterialBucket>();
  let nextIndex = 0;

  for (const decal of decals) {
    const zoneTransform = zoneTransformById.get(decal.zoneId);
    if (!zoneTransform) continue;
    const decalTransform = computeDecalWorldTransform(
      decal,
      zoneTransform.center,
      zoneTransform.width,
    );
    const material = materialPool.getDecalMaterial(decal.decalId, decalTransform.opacity);
    const matrix = composeStaticMatrix({
      position: decalTransform.position,
      rotation: [-Math.PI / 2, 0, decalTransform.rotationY],
      scale: [decalTransform.scale, decalTransform.scale, 1],
    });
    const existing = bucketsByMaterial.get(material);
    if (existing) {
      existing.matrices.push(matrix);
    } else {
      bucketsByMaterial.set(material, {
        key: `${decal.decalId}-${nextIndex++}`,
        material,
        matrices: [matrix],
      });
    }
  }

  return [...bucketsByMaterial.values()];
}

export function FloorDecalLayer({
  decals,
  zones,
  boardMetrics,
  gridSize,
  materialPool,
  sharedUnitPlane,
  receiveShadow = true,
}: FloorDecalLayerProps) {
  const instancedDecals = useMemo(() => {
    const buckets = buildDecalMaterialBuckets(decals, zones, boardMetrics, gridSize, materialPool);
    return buckets.map((bucket) => ({
      key: bucket.key,
      mesh: buildStaticInstancedMesh({
        name: `floor-decal-batch-${bucket.key}`,
        geometry: sharedUnitPlane,
        material: bucket.material,
        matrices: bucket.matrices,
        castShadow: false,
        receiveShadow,
      }),
    }));
  }, [decals, zones, boardMetrics, gridSize, materialPool, sharedUnitPlane, receiveShadow]);

  useEffect(
    () => () => {
      for (const item of instancedDecals) {
        item.mesh.dispose();
      }
    },
    [instancedDecals],
  );

  if (instancedDecals.length === 0) return null;

  return (
    <group name="modular-floor-layer-2-decals">
      {instancedDecals.map((item) => (
        <primitive key={item.key} object={item.mesh} />
      ))}
    </group>
  );
}
