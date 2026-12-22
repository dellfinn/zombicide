import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { attribute } from "three/tsl";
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

export function createBoardDecalInstancedMaterial(
  kind: BoardDecalKind,
  map: THREE.Texture,
): MeshStandardNodeMaterial {
  const profile = DECAL_MATERIAL_PROFILES[kind];
  const mat = new MeshStandardNodeMaterial({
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
  mat.opacityNode = attribute("aDecalOpacity", "float");
  return mat;
}

function buildDecalKindInstancedMesh(params: {
  readonly kind: BoardDecalKind;
  readonly items: readonly BoardDecalPlacement[];
  readonly decalY: number;
  readonly baseGeometry: THREE.PlaneGeometry;
  readonly material: MeshStandardNodeMaterial;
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

export const BoardDecalsLayer = memo(function BoardDecalsLayer({
  bounds,
  zoneBoundsById,
  spawnZones,
  beaconZones,
  seed,
}: BoardDecalsLayerProps): React.JSX.Element {
  const spawnZonesKey = spawnZones.join("\0");
  const beaconZonesKey = beaconZones ? beaconZones.join("\0") : "";
  const decals = useMemo(() => {
    const stableSpawnZones = spawnZonesKey.length > 0 ? spawnZonesKey.split("\0") : [];
    const stableBeaconZones = beaconZonesKey.length > 0 ? beaconZonesKey.split("\0") : undefined;
    return computeBoardDecals({
      bounds,
      zoneBoundsById,
      spawnZones: stableSpawnZones,
      beaconZones: stableBeaconZones,
      seed,
    });
  }, [bounds, zoneBoundsById, spawnZonesKey, beaconZonesKey, seed]);
  const textures = useMemo(() => acquireDecalTextures(), []);
  const baseGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const materials = useMemo(() => {
    const map = new Map<BoardDecalKind, MeshStandardNodeMaterial>();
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
});
