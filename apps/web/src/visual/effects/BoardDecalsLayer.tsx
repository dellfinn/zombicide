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

function BoardDecalMesh({
  decal,
  decalY,
  geometry,
  map,
}: {
  readonly decal: BoardDecalPlacement;
  readonly decalY: number;
  readonly geometry: THREE.PlaneGeometry;
  readonly map: THREE.CanvasTexture;
}) {
  const profile = DECAL_MATERIAL_PROFILES[decal.kind];
  return (
    <mesh
      name={`board-decal-${decal.id}`}
      geometry={geometry}
      position={[decal.position[0], decalY, decal.position[2]]}
      rotation={[-Math.PI / 2, 0, decal.rotationY]}
      scale={[decal.scale[0], decal.scale[1], 1]}
      receiveShadow
      castShadow={false}
    >
      <meshStandardMaterial
        map={map}
        transparent
        opacity={decal.opacity}
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
        roughness={profile.roughness}
        metalness={profile.metalness}
      />
    </mesh>
  );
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
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  useEffect(
    () => () => {
      releaseDecalTextures();
      geometry.dispose();
    },
    [geometry],
  );
  const decalY = TABLETOP_SURFACE_Y + BOARD_DECAL_Y_OFFSET;

  return (
    <group name="board-decals-layer">
      {decals.map((decal) => {
        const map = textures[decal.kind];
        return map ? (
          <BoardDecalMesh
            key={decal.id}
            decal={decal}
            decalY={decalY}
            geometry={geometry}
            map={map}
          />
        ) : null;
      })}
    </group>
  );
}
