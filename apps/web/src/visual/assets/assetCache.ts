import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface CachedGltfEntry {
  readonly url: string;
  readonly gltf: GLTF;
}

const loadedPromises = new Map<string, Promise<GLTF>>();
const loadedResults = new Map<string, GLTF>();

export function getCachedGltf(url: string): GLTF | undefined {
  return loadedResults.get(url);
}

export function getCachedGltfPromise(url: string): Promise<GLTF> | undefined {
  return loadedPromises.get(url);
}

export function setCachedGltfPromise(url: string, promise: Promise<GLTF>): void {
  loadedPromises.set(url, promise);
  promise
    .then((gltf) => {
      loadedResults.set(url, gltf);
      return gltf;
    })
    .catch(() => {
      loadedPromises.delete(url);
    });
}

export function getAssetCacheStats(): {
  readonly pendingOrLoaded: number;
  readonly resolved: number;
} {
  return {
    pendingOrLoaded: loadedPromises.size,
    resolved: loadedResults.size,
  };
}

export function clearAssetCache(): void {
  for (const gltf of loadedResults.values()) {
    gltf.scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const geometry: unknown = node.geometry;
      if (geometry instanceof THREE.BufferGeometry) {
        geometry.dispose();
      }
      const material: unknown = node.material;
      const mats: readonly unknown[] = Array.isArray(material) ? material : [material];
      for (const mat of mats) {
        if (mat instanceof THREE.Material) {
          mat.dispose();
        }
      }
    });
  }
  loadedResults.clear();
  loadedPromises.clear();
}
