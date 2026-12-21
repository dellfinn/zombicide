import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  tileCoordToWorldCenter,
} from "./coordinates";
import { createPlaceholderTextureStore, type PlaceholderTextureStore } from "./placeholderTextures";
import type { BoardTextureCache } from "./textureCache";
import { createThreeBoardTextureCache } from "./threeTextureLoader";
import type { BoardBounds, BoardGridMetrics } from "./types";

export {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  tileCoordToWorldCenter,
};

export interface BoardSharedResources {
  readonly unitPlane: THREE.PlaneGeometry;
  readonly unitBox: THREE.BoxGeometry;
  readonly bodyMaterial: THREE.MeshStandardMaterial;
  readonly frameMaterial: THREE.MeshStandardMaterial;
  readonly trimMaterial: THREE.MeshStandardMaterial;
}

function createBoardSharedResources(): BoardSharedResources {
  return {
    unitPlane: new THREE.PlaneGeometry(1, 1),
    unitBox: new THREE.BoxGeometry(1, 1, 1),
    bodyMaterial: new THREE.MeshStandardMaterial({
      color: "#2b2019",
      roughness: 0.9,
      metalness: 0.08,
    }),
    frameMaterial: new THREE.MeshStandardMaterial({
      color: "#332319",
      roughness: 0.82,
      metalness: 0.18,
    }),
    trimMaterial: new THREE.MeshStandardMaterial({
      color: "#b88d48",
      roughness: 0.36,
      metalness: 0.72,
      emissive: "#3b290d",
      emissiveIntensity: 0.45,
    }),
  };
}

export function useBoardRendererResources(
  externalTextureCache?: BoardTextureCache<THREE.Texture>,
): {
  readonly textureCache: BoardTextureCache<THREE.Texture>;
  readonly placeholderStore: PlaceholderTextureStore;
  readonly sharedResources: BoardSharedResources;
} {
  const ownsTextureCache = externalTextureCache === undefined;
  const textureCache = useMemo(
    () => externalTextureCache ?? createThreeBoardTextureCache(),
    [externalTextureCache],
  );
  const placeholderStore = useMemo(() => createPlaceholderTextureStore(), []);
  const sharedResources = useMemo(() => createBoardSharedResources(), []);

  useEffect(() => {
    return () => {
      sharedResources.unitPlane.dispose();
      sharedResources.unitBox.dispose();
      sharedResources.bodyMaterial.dispose();
      sharedResources.frameMaterial.dispose();
      sharedResources.trimMaterial.dispose();
      placeholderStore.disposeAll();
      if (ownsTextureCache) {
        textureCache.disposeAll();
      }
    };
  }, [sharedResources, placeholderStore, ownsTextureCache, textureCache]);

  return { textureCache, placeholderStore, sharedResources };
}

export function metricsToBoardBounds(metrics: BoardGridMetrics): BoardBounds {
  return {
    minX: metrics.minX,
    maxX: metrics.maxX,
    minZ: metrics.minZ,
    maxZ: metrics.maxZ,
    width: metrics.width,
    depth: metrics.depth,
    center: metrics.center,
    cols: metrics.cols,
    rows: metrics.rows,
    tileSize: metrics.tileSize,
    tileThickness: metrics.tileThickness,
  };
}
