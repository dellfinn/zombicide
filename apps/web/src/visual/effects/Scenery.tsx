import { memo, useEffect, useMemo, useState } from "react";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { loadGltfAsset, resolveAssetUrl } from "../assets";
import { DEFAULT_TILE_SIZE, type BoardTileData } from "../board";
import {
  buildInstancedSceneryMeshes,
  collectSceneryInstanceGroups,
  extractGroundedStaticSubmeshes,
  type SceneryInstanceGroup,
} from "./sceneryInstancing";

export interface SceneryProps {
  readonly tiles: readonly BoardTileData[];
  readonly tileSize?: number;
}

function InstancedSceneryGroup({ group }: { readonly group: SceneryInstanceGroup }) {
  const invalidate = useThree((state) => state.invalidate);
  const [meshes, setMeshes] = useState<readonly THREE.InstancedMesh[]>([]);

  useEffect(() => {
    let cancelled = false;
    let builtMeshes: readonly THREE.InstancedMesh[] = [];

    async function loadAndBuild() {
      try {
        const gltf = await loadGltfAsset(resolveAssetUrl(group.previewPath));
        if (cancelled) return;
        const submeshes = extractGroundedStaticSubmeshes(gltf.scene);
        const nextMeshes = buildInstancedSceneryMeshes(submeshes, group.transforms);
        if (cancelled) {
          for (const mesh of nextMeshes) mesh.dispose();
          return;
        }
        builtMeshes = nextMeshes;
        setMeshes(nextMeshes);
        invalidate();
      } catch {
        if (cancelled) return;
        setMeshes([]);
        invalidate();
      }
    }

    void loadAndBuild();

    return () => {
      cancelled = true;
      for (const mesh of builtMeshes) {
        mesh.dispose();
      }
      setMeshes([]);
    };
  }, [group, invalidate]);

  if (meshes.length === 0) return null;

  return (
    <group name={`scenery-group:${group.previewPath}`}>
      {meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </group>
  );
}

export const Scenery = memo(function Scenery({
  tiles,
  tileSize = DEFAULT_TILE_SIZE,
}: SceneryProps) {
  const instanceGroups = useMemo(
    () => collectSceneryInstanceGroups(tiles, tileSize),
    [tiles, tileSize],
  );

  return (
    <group name="scenery">
      {instanceGroups.map((group) => (
        <InstancedSceneryGroup key={group.previewPath} group={group} />
      ))}
    </group>
  );
});
