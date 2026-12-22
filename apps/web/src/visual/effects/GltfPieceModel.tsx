import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  cloneSkinnedGltfScene,
  getLoadedGltfSync,
  loadGltfAsset,
  resolveAssetUrl,
} from "../assets";

export interface GltfPieceModelProps {
  readonly previewPath: string;
  readonly scale?: number;
  readonly rotationY?: number;
  readonly yOffset?: number;
  readonly castShadow?: boolean;
  readonly receiveShadow?: boolean;
  readonly onSceneReady?: (scene: THREE.Object3D) => void;
  readonly onFrameUpdate?: (scene: THREE.Object3D, delta: number) => boolean;
  readonly fallback: ReactNode;
}

function wrapGroundedScene(
  cloned: THREE.Object3D,
  scale: number,
  rotationY: number,
  yOffset: number,
): THREE.Group {
  cloned.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;
  }
  const wrapper = new THREE.Group();
  wrapper.scale.setScalar(scale);
  wrapper.position.y = yOffset;
  wrapper.rotation.y = rotationY;
  wrapper.add(cloned);
  return wrapper;
}

interface LoadedPieceEntry {
  readonly key: string;
  readonly cloned: THREE.Object3D;
  readonly wrapper: THREE.Group;
}

function useLoadedPieceScene(params: {
  readonly previewPath: string;
  readonly scale: number;
  readonly rotationY: number;
  readonly yOffset: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
  readonly onSceneReadyRef: React.RefObject<((scene: THREE.Object3D) => void) | undefined>;
  readonly clonedSceneRef: React.RefObject<THREE.Object3D | null>;
  readonly invalidate: () => void;
}): THREE.Group | null {
  const {
    previewPath,
    scale,
    rotationY,
    yOffset,
    castShadow,
    receiveShadow,
    onSceneReadyRef,
    clonedSceneRef,
    invalidate,
  } = params;
  const resolvedUrl = resolveAssetUrl(previewPath);
  const entryKey = `${resolvedUrl}|${scale}|${rotationY}|${yOffset}|${castShadow}|${receiveShadow}`;

  const syncEntry = useMemo<LoadedPieceEntry | null>(() => {
    const gltf = getLoadedGltfSync(resolvedUrl);
    if (!gltf) return null;
    const cloned = cloneSkinnedGltfScene(gltf, { castShadow, receiveShadow });
    const wrapper = wrapGroundedScene(cloned, scale, rotationY, yOffset);
    return { key: entryKey, cloned, wrapper };
  }, [resolvedUrl, entryKey, scale, rotationY, yOffset, castShadow, receiveShadow]);

  const [asyncEntry, setAsyncEntry] = useState<LoadedPieceEntry | null>(null);
  const activeEntry = syncEntry ?? (asyncEntry?.key === entryKey ? asyncEntry : null);

  useEffect(() => {
    if (syncEntry) {
      clonedSceneRef.current = syncEntry.cloned;
      onSceneReadyRef.current?.(syncEntry.cloned);
      invalidate();
      return () => {
        clonedSceneRef.current = null;
      };
    }

    let cancelled = false;
    async function load() {
      try {
        const gltf = await loadGltfAsset(resolvedUrl);
        if (cancelled) return;
        const cloned = cloneSkinnedGltfScene(gltf, { castShadow, receiveShadow });
        const wrapper = wrapGroundedScene(cloned, scale, rotationY, yOffset);
        clonedSceneRef.current = cloned;
        onSceneReadyRef.current?.(cloned);
        setAsyncEntry({ key: entryKey, cloned, wrapper });
        invalidate();
      } catch {
        if (cancelled) return;
        clonedSceneRef.current = null;
        setAsyncEntry(null);
        invalidate();
      }
    }
    void load();
    return () => {
      cancelled = true;
      clonedSceneRef.current = null;
    };
  }, [
    syncEntry,
    resolvedUrl,
    entryKey,
    scale,
    rotationY,
    yOffset,
    castShadow,
    receiveShadow,
    invalidate,
    onSceneReadyRef,
    clonedSceneRef,
  ]);

  return activeEntry?.wrapper ?? null;
}

export function GltfPieceModel({
  previewPath,
  scale = 1,
  rotationY = 0,
  yOffset = 0,
  castShadow = true,
  receiveShadow = true,
  onSceneReady,
  onFrameUpdate,
  fallback,
}: GltfPieceModelProps) {
  const invalidate = useThree((state) => state.invalidate);
  const clonedSceneRef = useRef<THREE.Object3D | null>(null);
  const onSceneReadyRef = useRef(onSceneReady);
  const onFrameUpdateRef = useRef(onFrameUpdate);

  useEffect(() => {
    onSceneReadyRef.current = onSceneReady;
    onFrameUpdateRef.current = onFrameUpdate;
  }, [onSceneReady, onFrameUpdate]);

  const sceneRoot = useLoadedPieceScene({
    previewPath,
    scale,
    rotationY,
    yOffset,
    castShadow,
    receiveShadow,
    onSceneReadyRef,
    clonedSceneRef,
    invalidate,
  });

  useFrame((_, delta) => {
    const cloned = clonedSceneRef.current;
    const updater = onFrameUpdateRef.current;
    if (!cloned || !updater) return;
    if (updater(cloned, Math.min(delta, 0.05))) invalidate();
  });

  if (!sceneRoot) return fallback;
  return <primitive object={sceneRoot} />;
}
