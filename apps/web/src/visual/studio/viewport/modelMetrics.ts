import * as THREE from "three";
import type { StudioModelMetrics } from "./types.ts";

const TRACKED_BONE_TOKENS = [
  "righthand",
  "lefthand",
  "spine",
  "spine1",
  "spine2",
  "head",
  "hips",
] as const;

export function hasWireframe(mat: unknown): mat is THREE.Material & { wireframe: boolean } {
  return mat instanceof THREE.Material && "wireframe" in mat && typeof mat.wireframe === "boolean";
}

export function applyWireframeToScene(root: THREE.Object3D, wireframe: boolean): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const materials: unknown[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of materials) {
      if (hasWireframe(mat)) {
        mat.wireframe = wireframe;
      }
    }
  });
}

export function collectModelMetrics(scene: THREE.Object3D): StudioModelMetrics {
  let meshCount = 0;
  let triangleCount = 0;
  const boneNames = new Set<string>();
  const interestingBones = new Set<string>();

  scene.traverse((node) => {
    if (node instanceof THREE.Bone) {
      boneNames.add(node.name);
      const lower = node.name.toLowerCase();
      if (TRACKED_BONE_TOKENS.some((token) => lower.includes(token))) {
        interestingBones.add(node.name);
      }
    }
    if (node instanceof THREE.Mesh && node.visible) {
      meshCount += 1;
      const geom: unknown = node.geometry;
      if (geom instanceof THREE.BufferGeometry) {
        const positionAttr: unknown = geom.getAttribute("position");
        if (geom.index !== null) {
          triangleCount += Math.floor(geom.index.count / 3);
        } else if (
          positionAttr instanceof THREE.BufferAttribute ||
          positionAttr instanceof THREE.InterleavedBufferAttribute
        ) {
          triangleCount += Math.floor(positionAttr.count / 3);
        }
      }
    }
  });

  return {
    meshCount,
    triangleCount,
    boneCount: boneNames.size,
    foundBones: [...interestingBones].toSorted((a, b) => a.localeCompare(b)),
  };
}
