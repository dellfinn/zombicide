import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { cloneSkinnedGltfScene, loadGltfAsset, resolveAssetUrl } from "../assets";

export interface GltfPieceModelProps {
  readonly previewPath: string;
  readonly scale?: number;
  readonly rotationY?: number;
  readonly yOffset?: number;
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

function useLoadedPieceScene(params: {
  readonly previewPath: string;
  readonly scale: number;
  readonly rotationY: number;
  readonly yOffset: number;
  readonly onSceneReadyRef: React.RefObject<((scene: THREE.Object3D) => void) | undefined>;
  readonly clonedSceneRef: React.RefObject<THREE.Object3D | null>;
  readonly invalidate: () => void;
}): THREE.Group | null {
  const { previewPath, scale, rotationY, yOffset, onSceneReadyRef, clonedSceneRef, invalidate } =
    params;
  const [sceneRoot, setSceneRoot] = useState<THREE.Group | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const gltf = await loadGltfAsset(resolveAssetUrl(previewPath));
        if (cancelled) return;
        const cloned = cloneSkinnedGltfScene(gltf);
        const wrapper = wrapGroundedScene(cloned, scale, rotationY, yOffset);
        clonedSceneRef.current = cloned;
        onSceneReadyRef.current?.(cloned);
        setSceneRoot(wrapper);
        invalidate();
      } catch {
        if (cancelled) return;
        clonedSceneRef.current = null;
        setSceneRoot(null);
        invalidate();
      }
    }
    void load();
    return () => {
      cancelled = true;
      clonedSceneRef.current = null;
      setSceneRoot(null);
    };
  }, [previewPath, scale, rotationY, yOffset, invalidate, onSceneReadyRef, clonedSceneRef]);

  return sceneRoot;
}

export function GltfPieceModel({
  previewPath,
  scale = 1,
  rotationY = 0,
  yOffset = 0,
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
