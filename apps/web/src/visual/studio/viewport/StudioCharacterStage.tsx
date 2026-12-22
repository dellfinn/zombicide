import { useEffect, useRef, type ComponentRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { LOOPING_CLIP_NAMES } from "../../animations";
import {
  cloneSkinnedGltfScene,
  getEquipmentAsset,
  loadGltfAsset,
  resolveAssetUrl,
} from "../../assets";
import { attachEquipmentToSkeleton, clearAttachedEquipment } from "../../equipment";
import { DEFAULT_MINIATURE_BASE_HEIGHT } from "../../survivors/constants";
import {
  resolveEquipmentLoadoutWithFallback,
  type EquipmentStance,
} from "../../survivors/GltfSurvivorModel";
import { resolveStudioEquipmentAssetId } from "../studioCatalog";
import { applyWireframeToScene } from "./modelMetrics";
import { createStudioQaBridge, registerStudioQaBridge } from "./studioQaBridge";
import type { StudioViewport3DProps } from "./types";
import { useStudioGltfLoader } from "./useStudioGltfLoader";

export type StudioCharacterStageProps = Omit<
  StudioViewport3DProps,
  "showGrid" | "autoRotate" | "lightingPreset" | "cameraPreset" | "cameraResetVersion"
> & {
  readonly externalControlsRef?: RefObject<ComponentRef<typeof OrbitControls> | null>;
};

export function StudioCharacterStage({
  model,
  selectedClipName,
  isPlaying,
  forceLoop,
  playbackSpeed,
  seekTimeSec,
  seekVersion,
  clipReplayVersion = 0,
  equippedItemIds,
  activeStance,
  hidePresentationNodes,
  showBase,
  showSkeleton,
  showWireframe,
  showBounds,
  onTelemetryChange,
  onPlaybackProgress,
  onClipEnded,
  externalControlsRef,
}: StudioCharacterStageProps) {
  const { camera } = useThree();
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const lastProgressEmitRef = useRef(0);
  const isPlayingRef = useRef(isPlaying);

  const onTelemetryRef = useRef(onTelemetryChange);
  const onProgressRef = useRef(onPlaybackProgress);
  const onEndedRef = useRef(onClipEnded);

  useEffect(() => {
    onTelemetryRef.current = onTelemetryChange;
    onProgressRef.current = onPlaybackProgress;
    onEndedRef.current = onClipEnded;
  }, [onTelemetryChange, onPlaybackProgress, onClipEnded]);

  const { loadedRoot, skeletonHelper, boxHelper, sceneRef, mixerRef, clipsRef } =
    useStudioGltfLoader({
      model,
      hidePresentationNodes,
      activeActionRef,
      onTelemetryRef,
      onEndedRef,
    });

  const baseHeightOffset = showBase ? DEFAULT_MINIATURE_BASE_HEIGHT : 0;

  // Wireframe toggle sem recarregar o GLB
  useEffect(() => {
    if (loadedRoot === null || sceneRef.current === null) return;
    applyWireframeToScene(sceneRef.current, showWireframe);
  }, [showWireframe, loadedRoot, sceneRef]);

  // Equipamentos encaixados nos ossos (RightHand / LeftHand) sem recarregar o GLB
  const effectiveStance: EquipmentStance = activeStance ?? "unarmed";
  useEffect(() => {
    let cancelled = false;
    const scene = sceneRef.current;
    if (scene !== null && loadedRoot !== null && model.kind === "hero") {
      clearAttachedEquipment(scene);

      const safeEquippedIds = equippedItemIds
        .map((id) => resolveStudioEquipmentAssetId(id) ?? id)
        .filter((id) => id.length > 0);
      const loadout = resolveEquipmentLoadoutWithFallback(
        model.id,
        safeEquippedIds,
        effectiveStance,
      );

      if (loadout.length > 0) {
        void Promise.all(
          loadout.map(async (entry) => {
            const resolvedId = entry.assetId.length > 0 ? entry.assetId : entry.itemId;
            if (resolvedId.length === 0) return;
            const assetEntry = getEquipmentAsset(resolvedId);
            if (!assetEntry) return;
            try {
              const gltf = await loadGltfAsset(resolveAssetUrl(assetEntry.path));
              if (cancelled) return;
              const clone = cloneSkinnedGltfScene(gltf);
              applyWireframeToScene(clone, showWireframe);
              attachEquipmentToSkeleton(scene, clone, assetEntry.id, entry.config);
            } catch {
              // Ignora item sem GLB carregável
            }
          }),
        );
      }
    }

    return () => {
      cancelled = true;
    };
  }, [loadedRoot, model.id, model.kind, equippedItemIds, effectiveStance, showWireframe, sceneRef]);

  // Troca de clipe / postura / loop com cross-fade suave sem recarregar o GLB
  useEffect(() => {
    if (loadedRoot === null || clipReplayVersion < 0) return;
    const mixer = mixerRef.current;
    const clips = clipsRef.current;
    if (!mixer || clips.length === 0) {
      activeActionRef.current = null;
      onProgressRef.current(0, 0);
      return;
    }

    const baseName = selectedClipName?.trim().toLowerCase() ?? "repouso";
    const stanceCandidates =
      model.kind === "hero" && effectiveStance !== "unarmed"
        ? [`${baseName}_${effectiveStance}`, `${baseName}-${effectiveStance}`]
        : [];

    let chosenClip: THREE.AnimationClip | undefined;
    for (const candidate of stanceCandidates) {
      chosenClip = clips.find((c) => c.name.toLowerCase() === candidate);
      if (chosenClip) break;
    }
    if (chosenClip === undefined && selectedClipName !== null && selectedClipName.length > 0) {
      chosenClip = clips.find((c) => c.name.toLowerCase() === baseName);
    }
    chosenClip ??= clips.find((c) => c.name.toLowerCase() === "repouso") ?? clips[0];

    const prevAction = activeActionRef.current;
    const action = mixer.clipAction(chosenClip);
    const shouldLoop = forceLoop || LOOPING_CLIP_NAMES.has(chosenClip.name.trim().toLowerCase());
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.setEffectiveTimeScale(1);
    if (shouldLoop) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    } else {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }

    if (prevAction && prevAction !== action) {
      action.play();
      prevAction.crossFadeTo(action, 0.16, false);
    } else {
      if (prevAction !== action) {
        mixer.stopAllAction();
      }
      action.play();
    }
    action.paused = !isPlayingRef.current;
    mixer.update(0);

    activeActionRef.current = action;
    onProgressRef.current(0, chosenClip.duration);
  }, [
    loadedRoot,
    selectedClipName,
    effectiveStance,
    model.kind,
    forceLoop,
    clipReplayVersion,
    mixerRef,
    clipsRef,
  ]);

  // Play / Pause e Velocidade
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (activeActionRef.current) {
      activeActionRef.current.paused = !isPlaying;
    }
  }, [isPlaying]);

  useEffect(() => {
    if (mixerRef.current) {
      mixerRef.current.timeScale = playbackSpeed;
    }
  }, [playbackSpeed, mixerRef]);

  // Seek manual (scrubber ou passo quadro a quadro)
  useEffect(() => {
    if (seekTimeSec === null || seekVersion < 0) return;
    const mixer = mixerRef.current;
    const action = activeActionRef.current;
    if (!mixer || !action) return;
    const dur = action.getClip().duration;
    const clamped = Math.max(0, Math.min(seekTimeSec, dur));
    const wasPaused = action.paused;
    action.paused = false;
    action.time = clamped;
    mixer.update(0);
    action.paused = wasPaused;
    onProgressRef.current(clamped, dur);
  }, [seekTimeSec, seekVersion, mixerRef]);

  // Loop de atualização de frame + BoxHelper
  useFrame((state, delta) => {
    const mixer = mixerRef.current;
    const action = activeActionRef.current;
    if (mixer && action && isPlaying) {
      const clampedDelta = Math.min(delta, 0.05);
      mixer.update(clampedDelta);
      const now = state.clock.elapsedTime;
      if (now - lastProgressEmitRef.current >= 0.04) {
        lastProgressEmitRef.current = now;
        const dur = action.getClip().duration;
        const t = dur > 0 ? Math.min(action.time, dur) : 0;
        onProgressRef.current(t, dur);
      }
    }
    if (showBounds && boxHelper) {
      boxHelper.update();
    }
  });

  // Ponte de QA multi-ângulo (somente leitura + câmera de close-up) para validação automatizada
  useEffect(() => {
    const bridge = createStudioQaBridge({
      modelId: model.id,
      getScene: () => sceneRef.current,
      getMixer: () => mixerRef.current,
      getActiveAction: () => activeActionRef.current,
      getCamera: () => camera,
      getControls: () => externalControlsRef?.current ?? null,
      onProgress: (time, duration) => {
        onProgressRef.current(time, duration);
      },
    });
    return registerStudioQaBridge(bridge);
  }, [model.id, camera, externalControlsRef, sceneRef, mixerRef]);

  return (
    <group position={[0, 0, 0]}>
      {showBase ? (
        <mesh position={[0, DEFAULT_MINIATURE_BASE_HEIGHT / 2, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[0.42, 0.46, DEFAULT_MINIATURE_BASE_HEIGHT, 32]} />
          <meshStandardMaterial
            color={
              model.kind === "hero" ? "#2c3c52" : model.kind === "item" ? "#4a3b22" : "#4a2323"
            }
            roughness={0.62}
            metalness={0.28}
          />
        </mesh>
      ) : null}

      {loadedRoot ? (
        <group position={[0, baseHeightOffset, 0]}>
          <primitive object={loadedRoot} />
        </group>
      ) : null}

      {showSkeleton && skeletonHelper ? <primitive object={skeletonHelper} /> : null}
      {showBounds && boxHelper ? <primitive object={boxHelper} /> : null}
    </group>
  );
}
