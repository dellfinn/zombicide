import { useMemo } from "react";
import type * as THREE from "three";
import type { BoardGridMetrics, FloorDecalPlacement, ZoneFloorSpec } from "./contractTypes.ts";
import { computeDecalWorldTransform, computeZoneWorldTransform } from "./layoutMath.ts";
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

interface RenderedDecalItem {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly scale: number;
  readonly rotationY: number;
  readonly material: THREE.MeshStandardMaterial;
}

function buildRenderedDecals(
  decals: readonly FloorDecalPlacement[],
  zones: readonly ZoneFloorSpec[],
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  materialPool: PbrResourcePool<THREE.MeshStandardMaterial>,
): readonly RenderedDecalItem[] {
  if (decals.length === 0 || zones.length === 0) return [];
  const zoneTransformById = new Map(
    zones.map((zone) => [zone.zoneId, computeZoneWorldTransform(zone, boardMetrics, gridSize)]),
  );

  const items: RenderedDecalItem[] = [];
  for (const decal of decals) {
    const zoneTransform = zoneTransformById.get(decal.zoneId);
    if (!zoneTransform) continue;
    const decalTransform = computeDecalWorldTransform(
      decal,
      zoneTransform.center,
      zoneTransform.width,
    );
    items.push({
      id: decalTransform.id,
      position: decalTransform.position,
      scale: decalTransform.scale,
      rotationY: decalTransform.rotationY,
      material: materialPool.getDecalMaterial(decal.decalId, decalTransform.opacity),
    });
  }
  return items;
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
  const renderedDecals = useMemo(
    () => buildRenderedDecals(decals, zones, boardMetrics, gridSize, materialPool),
    [decals, zones, boardMetrics, gridSize, materialPool],
  );

  if (renderedDecals.length === 0) return null;

  return (
    <group name="modular-floor-layer-2-decals">
      {renderedDecals.map((item) => (
        <mesh
          key={item.id}
          name={`floor-decal-${item.id}`}
          geometry={sharedUnitPlane}
          material={item.material}
          position={[item.position[0], item.position[1], item.position[2]]}
          rotation={[-Math.PI / 2, 0, item.rotationY]}
          scale={[item.scale, item.scale, 1]}
          receiveShadow={receiveShadow}
        />
      ))}
    </group>
  );
}
