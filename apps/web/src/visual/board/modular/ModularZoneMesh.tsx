import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type {
  BoardGridMetrics,
  EdgeTransitionSpec,
  QuarterTurn,
  ZoneFloorSpec,
} from "./contractTypes.ts";
import {
  applyZoneUvTransformToPoint,
  computeEdgeTransitionTransform,
  computeZoneUvTransform,
  computeZoneWorldTransform,
} from "./layoutMath.ts";
import type { PbrResourcePool } from "./pbrMaterialPool.ts";

export interface ModularZoneMeshProps {
  readonly zones: readonly ZoneFloorSpec[];
  readonly seamlessTransitions?: readonly EdgeTransitionSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly materialPool: PbrResourcePool<THREE.MeshStandardMaterial>;
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly receiveShadow?: boolean;
}

const SEAM_BLEND_Y = 0.001;
const EMPTY_TRANSITIONS: readonly EdgeTransitionSpec[] = [];

function makeD4Key(rotationDeg: QuarterTurn, flipX: boolean, flipY: boolean): string {
  return `${rotationDeg}:${flipX ? 1 : 0}:${flipY ? 1 : 0}`;
}

function createD4PlaneGeometry(
  rotationDeg: QuarterTurn,
  flipX: boolean,
  flipY: boolean,
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const uv = geometry.attributes.uv;
  const transform = computeZoneUvTransform(rotationDeg, flipX, flipY);

  for (let i = 0; i < uv.count; i++) {
    const [tu, tv] = applyZoneUvTransformToPoint(uv.getX(i), uv.getY(i), transform);
    uv.setXY(i, tu, tv);
  }
  uv.needsUpdate = true;
  return geometry;
}

function useModularZoneResources(zones: readonly ZoneFloorSpec[]) {
  const d4Geometries = useMemo(() => {
    const map = new Map<string, THREE.PlaneGeometry>();
    for (const zone of zones) {
      const key = makeD4Key(zone.rotationDeg, zone.flipX, zone.flipY);
      if (!map.has(key)) {
        map.set(key, createD4PlaneGeometry(zone.rotationDeg, zone.flipX, zone.flipY));
      }
    }
    return map;
  }, [zones]);

  useEffect(
    () => () => {
      for (const geom of d4Geometries.values()) geom.dispose();
    },
    [d4Geometries],
  );

  const seamBlendMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3f3b35",
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
        roughness: 0.94,
        metalness: 0.02,
      }),
    [],
  );

  useEffect(
    () => () => {
      seamBlendMaterial.dispose();
    },
    [seamBlendMaterial],
  );
  return { d4Geometries, seamBlendMaterial };
}

function SeamlessBlendGroup({
  seamStrips,
  sharedUnitPlane,
  seamBlendMaterial,
  receiveShadow,
}: {
  readonly seamStrips: readonly ReturnType<typeof computeEdgeTransitionTransform>[];
  readonly sharedUnitPlane: THREE.PlaneGeometry;
  readonly seamBlendMaterial: THREE.MeshStandardMaterial;
  readonly receiveShadow: boolean;
}) {
  if (seamStrips.length === 0) return null;
  return (
    <group name="modular-floor-seamless-blends">
      {seamStrips.map((strip) => (
        <mesh
          key={strip.edgeKey}
          geometry={sharedUnitPlane}
          material={seamBlendMaterial}
          position={[strip.position[0], SEAM_BLEND_Y, strip.position[2]]}
          rotation={[-Math.PI / 2, 0, strip.rotationY]}
          scale={[strip.length, strip.width, 1]}
          receiveShadow={receiveShadow}
        />
      ))}
    </group>
  );
}

function useRenderedZones(
  zones: readonly ZoneFloorSpec[],
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  d4Geometries: ReadonlyMap<string, THREE.PlaneGeometry>,
  sharedUnitPlane: THREE.PlaneGeometry,
  materialPool: PbrResourcePool<THREE.MeshStandardMaterial>,
) {
  return useMemo(
    () =>
      zones.map((zone) => ({
        zone,
        transform: computeZoneWorldTransform(zone, boardMetrics, gridSize),
        geometry:
          d4Geometries.get(makeD4Key(zone.rotationDeg, zone.flipX, zone.flipY)) ?? sharedUnitPlane,
        material: materialPool.getVariantMaterial(
          zone.variantId,
          zone.category,
          zone.materialFamily,
        ),
      })),
    [zones, boardMetrics, gridSize, d4Geometries, sharedUnitPlane, materialPool],
  );
}

export function ModularZoneMesh({
  zones,
  seamlessTransitions = EMPTY_TRANSITIONS,
  boardMetrics,
  gridSize,
  materialPool,
  sharedUnitPlane,
  receiveShadow = true,
}: ModularZoneMeshProps) {
  const { d4Geometries, seamBlendMaterial } = useModularZoneResources(zones);
  const renderedZones = useRenderedZones(
    zones,
    boardMetrics,
    gridSize,
    d4Geometries,
    sharedUnitPlane,
    materialPool,
  );
  const seamStrips = useMemo(
    () =>
      seamlessTransitions
        .filter((t) => t.kind === "seamless-blend")
        .map((transition) => computeEdgeTransitionTransform(transition, boardMetrics, gridSize)),
    [seamlessTransitions, boardMetrics, gridSize],
  );

  return (
    <group name="modular-floor-layer-1-zones">
      {renderedZones.map(({ zone, transform, geometry, material }) => (
        <mesh
          key={zone.zoneId}
          name={`floor-zone-${zone.zoneId}`}
          geometry={geometry}
          material={material}
          position={[transform.center[0], 0, transform.center[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[transform.width, transform.depth, 1]}
          receiveShadow={receiveShadow}
        />
      ))}
      <SeamlessBlendGroup
        seamStrips={seamStrips}
        sharedUnitPlane={sharedUnitPlane}
        seamBlendMaterial={seamBlendMaterial}
        receiveShadow={receiveShadow}
      />
    </group>
  );
}
