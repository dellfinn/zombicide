import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { BoardBounds, ZoneWorldBounds } from "../board";
import { TABLETOP_SURFACE_Y } from "./types";
import {
  BOARD_DECAL_Y_OFFSET,
  computeBoardDecals,
  type BoardDecalKind,
  type BoardDecalPlacement,
} from "./boardDecalsLayout";
import { acquireDecalTextures, releaseDecalTextures } from "./boardDecalsTextures";

export interface BoardDecalsLayerProps {
  readonly bounds: BoardBounds;
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  readonly spawnZones: readonly string[];
  readonly beaconZones?: readonly string[];
  readonly seed?: number | string;
}

interface DecalMaterialProfile {
  readonly roughness: number;
  readonly metalness: number;
}

const DECAL_MATERIAL_PROFILES: Readonly<Record<BoardDecalKind, DecalMaterialProfile>> = {
  blood_stain: { roughness: 0.45, metalness: 0.04 },
  soot_scorch: { roughness: 0.95, metalness: 0.0 },
  moss_patch: { roughness: 0.9, metalness: 0.0 },
  stone_crack: { roughness: 0.88, metalness: 0.0 },
};

const BOARD_DECAL_KINDS: readonly BoardDecalKind[] = [
  "blood_stain",
  "soot_scorch",
  "moss_patch",
  "stone_crack",
];

function createBoardDecalInstancedMaterial(
  kind: BoardDecalKind,
  map: THREE.CanvasTexture,
): THREE.MeshStandardMaterial {
  const profile = DECAL_MATERIAL_PROFILES[kind];
  const mat = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    roughness: profile.roughness,
    metalness: profile.metalness,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aDecalOpacity;\nvarying float vDecalOpacity;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvDecalOpacity = aDecalOpacity;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vDecalOpacity;")
      .replace(
        "#include <dithering_fragment>",
        "gl_FragColor.a *= vDecalOpacity;\n#include <dithering_fragment>",
      );
  };
  mat.customProgramCacheKey = () => `board-decal-instanced-${kind}-v1`;
  return mat;
}

function buildDecalKindInstancedMesh(params: {
  readonly kind: BoardDecalKind;
  readonly items: readonly BoardDecalPlacement[];
  readonly decalY: number;
  readonly baseGeometry: THREE.PlaneGeometry;
  readonly material: THREE.MeshStandardMaterial;
}): { mesh: THREE.InstancedMesh; geometry: THREE.BufferGeometry } {
  const geometry = params.baseGeometry.clone();
  const opacities = new Float32Array(params.items.length);
  const mesh = new THREE.InstancedMesh(geometry, params.material, params.items.length);
  mesh.name = `board-decals-instanced-${params.kind}`;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scl = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();

  for (let i = 0; i < params.items.length; i++) {
    const decal = params.items[i];
    pos.set(decal.position[0], params.decalY, decal.position[2]);
    euler.set(-Math.PI / 2, 0, decal.rotationY, "XYZ");
    quat.setFromEuler(euler);
    scl.set(decal.scale[0], decal.scale[1], 1);
    mat4.compose(pos, quat, scl);
    mesh.setMatrixAt(i, mat4);
    opacities[i] = decal.opacity;
  }

  geometry.setAttribute("aDecalOpacity", new THREE.InstancedBufferAttribute(opacities, 1));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();

  return { mesh, geometry };
}

export function BoardDecalsLayer({
  bounds,
  zoneBoundsById,
  spawnZones,
  beaconZones,
  seed,
}: BoardDecalsLayerProps): React.JSX.Element {
  const decals = useMemo(
    () => computeBoardDecals({ bounds, zoneBoundsById, spawnZones, beaconZones, seed }),
    [bounds, zoneBoundsById, spawnZones, beaconZones, seed],
  );
  const textures = useMemo(() => acquireDecalTextures(), []);
  const baseGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const materials = useMemo(() => {
    const map = new Map<BoardDecalKind, THREE.MeshStandardMaterial>();
    for (const kind of BOARD_DECAL_KINDS) {
      const tex = textures[kind];
      if (tex) {
        map.set(kind, createBoardDecalInstancedMaterial(kind, tex));
      }
    }
    return map;
  }, [textures]);

  useEffect(
    () => () => {
      for (const mat of materials.values()) mat.dispose();
      releaseDecalTextures();
      baseGeometry.dispose();
    },
    [materials, baseGeometry],
  );

  const decalY = TABLETOP_SURFACE_Y + BOARD_DECAL_Y_OFFSET;

  const instancedBatches = useMemo(() => {
    const grouped = new Map<BoardDecalKind, BoardDecalPlacement[]>();
    for (const decal of decals) {
      const list = grouped.get(decal.kind);
      if (list) list.push(decal);
      else grouped.set(decal.kind, [decal]);
    }
    const batches: Array<{
      readonly kind: BoardDecalKind;
      readonly mesh: THREE.InstancedMesh;
      readonly geometry: THREE.BufferGeometry;
    }> = [];
    for (const [kind, items] of grouped.entries()) {
      const material = materials.get(kind);
      if (!material || items.length === 0) continue;
      const built = buildDecalKindInstancedMesh({
        kind,
        items,
        decalY,
        baseGeometry,
        material,
      });
      batches.push({ kind, ...built });
    }
    return batches;
  }, [decals, materials, decalY, baseGeometry]);

  useEffect(
    () => () => {
      for (const batch of instancedBatches) {
        batch.mesh.dispose();
        batch.geometry.dispose();
      }
    },
    [instancedBatches],
  );

  return (
    <group name="board-decals-layer">
      {instancedBatches.map((batch) => (
        <primitive key={batch.kind} object={batch.mesh} />
      ))}
    </group>
  );
}
