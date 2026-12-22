import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { detachClonedScene, loadModelWithAnimations, resolveAssetUrl } from "../../assets";
import {
  attachNecromancerSignatureProps,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
} from "../../equipment";
import type { StudioClipInfo, StudioModelEntry, StudioModelTelemetry } from "../studioCatalog";
import { collectModelMetrics } from "./modelMetrics";

export interface UseStudioGltfLoaderParams {
  readonly model: StudioModelEntry;
  readonly hidePresentationNodes: boolean;
  readonly activeActionRef: RefObject<THREE.AnimationAction | null>;
  readonly onTelemetryRef: RefObject<(telemetry: StudioModelTelemetry) => void>;
  readonly onEndedRef: RefObject<(() => void) | undefined>;
}

export interface StudioGltfLoaderState {
  readonly loadedRoot: THREE.Group | null;
  readonly skeletonHelper: THREE.SkeletonHelper | null;
  readonly boxHelper: THREE.BoxHelper | null;
  readonly sceneRef: RefObject<THREE.Object3D | null>;
  readonly mixerRef: RefObject<THREE.AnimationMixer | null>;
  readonly clipsRef: RefObject<readonly THREE.AnimationClip[]>;
}

export function useStudioGltfLoader({
  model,
  hidePresentationNodes,
  activeActionRef,
  onTelemetryRef,
  onEndedRef,
}: UseStudioGltfLoaderParams): StudioGltfLoaderState {
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(null);
  const [skeletonHelper, setSkeletonHelper] = useState<THREE.SkeletonHelper | null>(null);
  const [boxHelper, setBoxHelper] = useState<THREE.BoxHelper | null>(null);

  const sceneRef = useRef<THREE.Object3D | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<readonly THREE.AnimationClip[]>([]);

  const baseModelUrl = resolveAssetUrl(model.manifest.path);
  const baseAnimationUrl =
    model.manifest.animationPath !== undefined && model.manifest.animationPath.length > 0
      ? resolveAssetUrl(model.manifest.animationPath)
      : undefined;

  useEffect(() => {
    let cancelled = false;
    let activeSkeletonHelper: THREE.SkeletonHelper | null = null;
    let activeBoxHelper: THREE.BoxHelper | null = null;
    let activeFinishedHandler: ((ev: { action: THREE.AnimationAction }) => void) | null = null;

    const cacheSuffix = import.meta.env.DEV ? `?t=${Date.now()}` : "";
    const modelUrl = `${baseModelUrl}${cacheSuffix}`;
    const animationUrl =
      baseAnimationUrl !== undefined ? `${baseAnimationUrl}${cacheSuffix}` : undefined;

    onTelemetryRef.current({
      status: "loading",
      clips: [],
      meshCount: 0,
      triangleCount: 0,
      boneCount: 0,
      foundBones: [],
      boundingBox: null,
      modelUrl,
      animationUrl,
    });

    const load = async () => {
      try {
        const { scene, animations } = await loadModelWithAnimations(modelUrl, animationUrl);
        if (cancelled) {
          detachClonedScene(scene);
          return;
        }

        const hasBaseNode =
          model.manifest.baseNodeName !== undefined && model.manifest.baseNodeName.length > 0;
        if (hidePresentationNodes) {
          prepareCharacterGltfHierarchy(scene, {
            presentationNodes: model.manifest.presentationNodes,
            hideBaseNode: hasBaseNode,
            baseNodeName: model.manifest.baseNodeName,
          });
        } else if (hasBaseNode) {
          prepareCharacterGltfHierarchy(scene, {
            presentationNodes: [],
            hideBaseNode: true,
            baseNodeName: model.manifest.baseNodeName,
          });
        }

        scene.updateMatrixWorld(true);
        const box = new THREE.Box3();
        scene.traverse((node) => {
          if (node instanceof THREE.Mesh && node.visible) {
            box.expandByObject(node);
          }
        });

        let boundingBox: StudioModelTelemetry["boundingBox"] = null;
        if (!box.isEmpty()) {
          const center = new THREE.Vector3();
          const size = new THREE.Vector3();
          box.getCenter(center);
          box.getSize(size);
          boundingBox = {
            width: Number(size.x.toFixed(2)),
            height: Number(size.y.toFixed(2)),
            depth: Number(size.z.toFixed(2)),
            minY: Number(box.min.y.toFixed(3)),
          };

          if (model.kind === "item") {
            const maxDim = Math.max(size.x, size.y, size.z);
            if (maxDim > 0) {
              const displayScale = 1.25 / maxDim;
              scene.scale.multiplyScalar(displayScale);
            }
            scene.updateMatrixWorld(true);
            const scaledBox = new THREE.Box3();
            scene.traverse((node) => {
              if (node instanceof THREE.Mesh && node.visible) {
                scaledBox.expandByObject(node);
              }
            });
            if (!scaledBox.isEmpty()) {
              const scaledCenter = new THREE.Vector3();
              const scaledSize = new THREE.Vector3();
              scaledBox.getCenter(scaledCenter);
              scaledBox.getSize(scaledSize);
              const targetMinY = Math.max(0.18, 0.9 - scaledSize.y / 2);
              scene.position.x -= scaledCenter.x;
              scene.position.z -= scaledCenter.z;
              scene.position.y += targetMinY - scaledBox.min.y;
            }
          } else {
            scene.position.x -= center.x;
            scene.position.z -= center.z;
            scene.position.y -= box.min.y;
          }
        }

        const root = new THREE.Group();
        root.name = `studio-model-${model.id}`;
        root.add(scene);

        if (model.id === "necromante" && hidePresentationNodes) {
          attachNecromancerSignatureProps(scene);
        }

        const mixer = new THREE.AnimationMixer(scene);
        const finishedHandler = (ev: { action: THREE.AnimationAction }) => {
          if (ev.action === activeActionRef.current) {
            onEndedRef.current?.();
          }
        };
        activeFinishedHandler = finishedHandler;
        mixer.addEventListener("finished", finishedHandler);

        sceneRef.current = scene;
        mixerRef.current = mixer;
        clipsRef.current = animations;
        activeActionRef.current = null;

        const skel = new THREE.SkeletonHelper(scene);
        activeSkeletonHelper = skel;
        setSkeletonHelper(skel);
        const bHelper = new THREE.BoxHelper(root, 0xf5c869);
        activeBoxHelper = bHelper;
        setBoxHelper(bHelper);
        setLoadedRoot(root);

        const metrics = collectModelMetrics(scene);
        const clipInfos: StudioClipInfo[] = animations.map((clip) => ({
          name: clip.name,
          duration: clip.duration,
          tracks: clip.tracks.length,
        }));

        onTelemetryRef.current({
          status: "loaded",
          clips: clipInfos,
          meshCount: metrics.meshCount,
          triangleCount: metrics.triangleCount,
          boneCount: metrics.boneCount,
          foundBones: metrics.foundBones,
          boundingBox,
          modelUrl,
          animationUrl,
        });
      } catch (err) {
        if (cancelled) return;
        setLoadedRoot(null);
        setSkeletonHelper(null);
        setBoxHelper(null);
        sceneRef.current = null;
        mixerRef.current = null;
        clipsRef.current = [];
        activeActionRef.current = null;
        onTelemetryRef.current({
          status: "error",
          errorMessage: err instanceof Error ? err.message : "Falha ao carregar modelo GLB.",
          clips: [],
          meshCount: 0,
          triangleCount: 0,
          boneCount: 0,
          foundBones: [],
          boundingBox: null,
          modelUrl,
          animationUrl,
        });
      }
    };
    void load();

    return () => {
      cancelled = true;
      if (mixerRef.current) {
        if (activeFinishedHandler) {
          mixerRef.current.removeEventListener("finished", activeFinishedHandler);
        }
        mixerRef.current.stopAllAction();
        if (sceneRef.current) {
          mixerRef.current.uncacheRoot(sceneRef.current);
        }
        mixerRef.current = null;
      }
      if (sceneRef.current) {
        clearAttachedEquipment(sceneRef.current);
        detachClonedScene(sceneRef.current);
        sceneRef.current = null;
      }
      activeSkeletonHelper?.dispose();
      activeBoxHelper?.dispose();
      activeActionRef.current = null;
      clipsRef.current = [];
      setLoadedRoot(null);
      setSkeletonHelper(null);
      setBoxHelper(null);
    };
  }, [
    model.id,
    model.manifest.baseNodeName,
    model.manifest.presentationNodes,
    baseModelUrl,
    baseAnimationUrl,
    hidePresentationNodes,
    activeActionRef,
    onTelemetryRef,
    onEndedRef,
  ]);

  return {
    loadedRoot,
    skeletonHelper,
    boxHelper,
    sceneRef,
    mixerRef,
    clipsRef,
  };
}
