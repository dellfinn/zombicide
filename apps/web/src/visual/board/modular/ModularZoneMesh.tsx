import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { BoardGridMetrics, EdgeTransitionSpec, ZoneFloorSpec } from "./contractTypes.ts";
import {
  applyZoneUvTransformToPoint,
  computeEdgeTransitionTransform,
  computeZoneUvTransform,
  computeZoneWorldTransform,
} from "./layoutMath.ts";
import { buildStaticInstancedMesh, composeStaticMatrix } from "./modularInstancing.ts";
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

interface ZoneQuadInput {
  readonly cx: number;
  readonly cz: number;
  readonly width: number;
  readonly depth: number;
  readonly uvs: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
}

function buildMergedZoneGeometry(quads: readonly ZoneQuadInput[]): THREE.BufferGeometry {
  const count = quads.length;
  const positions = new Float32Array(count * 4 * 3);
  const normals = new Float32Array(count * 4 * 3);
  const uvs = new Float32Array(count * 4 * 2);
  const indices = new Uint32Array(count * 6);

  for (let i = 0; i < count; i += 1) {
    const q = quads[i];
    const hw = q.width * 0.5;
    const hd = q.depth * 0.5;
    const vBase = i * 4;
    const pBase = vBase * 3;
    const uBase = vBase * 2;
    const iBase = i * 6;

    // v0: (-hw, 0, -hd), v1: (+hw, 0, -hd), v2: (-hw, 0, +hd), v3: (+hw, 0, +hd)
    positions[pBase] = q.cx - hw;
    positions[pBase + 1] = 0;
    positions[pBase + 2] = q.cz - hd;

    positions[pBase + 3] = q.cx + hw;
    positions[pBase + 4] = 0;
    positions[pBase + 5] = q.cz - hd;

    positions[pBase + 6] = q.cx - hw;
    positions[pBase + 7] = 0;
    positions[pBase + 8] = q.cz + hd;

    positions[pBase + 9] = q.cx + hw;
    positions[pBase + 10] = 0;
    positions[pBase + 11] = q.cz + hd;

    for (let v = 0; v < 4; v += 1) {
      normals[pBase + v * 3] = 0;
      normals[pBase + v * 3 + 1] = 1;
      normals[pBase + v * 3 + 2] = 0;
      uvs[uBase + v * 2] = q.uvs[v][0];
      uvs[uBase + v * 2 + 1] = q.uvs[v][1];
    }

    indices[iBase] = vBase;
    indices[iBase + 1] = vBase + 2;
    indices[iBase + 2] = vBase + 1;
    indices[iBase + 3] = vBase + 2;
    indices[iBase + 4] = vBase + 3;
    indices[iBase + 5] = vBase + 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

interface ZoneMergedBatch {
  readonly key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.MeshStandardMaterial;
}

function useZoneMergedBatches(params: {
  readonly zones: readonly ZoneFloorSpec[];
  readonly boardMetrics: BoardGridMetrics;
  readonly gridSize: number;
  readonly materialPool: PbrResourcePool<THREE.MeshStandardMaterial>;
}): readonly ZoneMergedBatch[] {
  const { zones, boardMetrics, gridSize, materialPool } = params;

  const batches = useMemo(() => {
    const materialIds = new Map<THREE.MeshStandardMaterial, number>();
    let nextMatId = 0;
    const grouped = new Map<
      number,
      {
        material: THREE.MeshStandardMaterial;
        quads: ZoneQuadInput[];
      }
    >();

    for (const zone of zones) {
      const transform = computeZoneWorldTransform(zone, boardMetrics, gridSize);
      const uvTransform = computeZoneUvTransform(zone.rotationDeg, zone.flipX, zone.flipY);
      const material = materialPool.getVariantMaterial(
        zone.variantId,
        zone.category,
        zone.materialFamily,
      );
      let matId = materialIds.get(material);
      if (matId === undefined) {
        matId = nextMatId;
        nextMatId += 1;
        materialIds.set(material, matId);
      }

      const quad: ZoneQuadInput = {
        cx: transform.center[0],
        cz: transform.center[2],
        width: transform.width,
        depth: transform.depth,
        uvs: [
          applyZoneUvTransformToPoint(0, 1, uvTransform),
          applyZoneUvTransformToPoint(1, 1, uvTransform),
          applyZoneUvTransformToPoint(0, 0, uvTransform),
          applyZoneUvTransformToPoint(1, 0, uvTransform),
        ],
      };

      const existing = grouped.get(matId);
      if (existing) {
        existing.quads.push(quad);
      } else {
        grouped.set(matId, { material, quads: [quad] });
      }
    }

    return [...grouped.entries()].map(([matId, bucket]) => ({
      key: `m${matId}`,
      geometry: buildMergedZoneGeometry(bucket.quads),
      material: bucket.material,
    }));
  }, [zones, boardMetrics, gridSize, materialPool]);

  useEffect(
    () => () => {
      for (const batch of batches) {
        batch.geometry.dispose();
      }
    },
    [batches],
  );

  return batches;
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

  const zoneBatches = useZoneMergedBatches({
    zones,
    boardMetrics,
    gridSize,
    materialPool,
  });

  const seamInstancedMesh = useMemo(() => {
    const seamStrips = seamlessTransitions
      .filter((t) => t.kind === "seamless-blend")
      .map((transition) => computeEdgeTransitionTransform(transition, boardMetrics, gridSize));
    if (seamStrips.length === 0) return null;
    const matrices = seamStrips.map((strip) =>
      composeStaticMatrix({
        position: [strip.position[0], SEAM_BLEND_Y, strip.position[2]],
        rotation: [-Math.PI / 2, 0, strip.rotationY],
        scale: [strip.length, strip.width, 1],
      }),
    );
    return buildStaticInstancedMesh({
      name: "modular-floor-seamless-blends-instanced",
      geometry: sharedUnitPlane,
      material: seamBlendMaterial,
      matrices,
      castShadow: false,
      receiveShadow,
    });
  }, [
    seamlessTransitions,
    boardMetrics,
    gridSize,
    sharedUnitPlane,
    seamBlendMaterial,
    receiveShadow,
  ]);

  useEffect(
    () => () => {
      seamInstancedMesh?.dispose();
    },
    [seamInstancedMesh],
  );

  return (
    <group name="modular-floor-layer-1-zones">
      {zoneBatches.map((batch) => (
        <mesh
          key={batch.key}
          name={`floor-zone-merged-${batch.key}`}
          geometry={batch.geometry}
          material={batch.material}
          castShadow={false}
          receiveShadow={receiveShadow}
          frustumCulled={false}
        />
      ))}
      {seamInstancedMesh ? <primitive object={seamInstancedMesh} /> : null}
    </group>
  );
}
