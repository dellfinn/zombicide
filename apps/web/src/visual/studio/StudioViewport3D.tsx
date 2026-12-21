import {
  Component,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { LOOPING_CLIP_NAMES } from "../animations";
import {
  cloneSkinnedGltfScene,
  getEquipmentAsset,
  loadGltfAsset,
  loadModelWithAnimations,
  resolveAssetUrl,
} from "../assets";
import {
  attachEquipmentToSkeleton,
  attachNecromancerSignatureProps,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
} from "../equipment";
import { DEFAULT_MINIATURE_BASE_HEIGHT } from "../survivors/constants";
import {
  resolveEquipmentLoadoutWithFallback,
  type EquipmentStance,
} from "../survivors/GltfSurvivorModel";
import {
  STUDIO_CAMERA_PRESETS,
  resolveStudioEquipmentAssetId,
  type StudioCameraPresetId,
  type StudioClipInfo,
  type StudioLightingPresetId,
  type StudioModelEntry,
  type StudioModelTelemetry,
} from "./studioCatalog";

interface StudioQaBridge {
  modelId: string;
  getInfo: () => {
    modelId: string;
    clip: string | null;
    time: number;
    duration: number;
    bones: string[];
  };
  seekFraction: (frac: number) => boolean;
  focusHand: (
    side: "Right" | "Left",
    angle: "front" | "back" | "left" | "right" | "top" | "iso",
    dist?: number,
  ) => { ok: boolean; target?: number[]; pos?: number[]; bone?: string };
}

declare global {
  interface Window {
    __STUDIO_QA__?: StudioQaBridge;
  }
}

export interface StudioViewport3DProps {
  readonly model: StudioModelEntry;
  readonly selectedClipName: string | null;
  readonly isPlaying: boolean;
  readonly forceLoop: boolean;
  readonly playbackSpeed: number;
  readonly seekTimeSec: number | null;
  readonly seekVersion: number;
  readonly clipReplayVersion?: number;
  readonly equippedItemIds: readonly string[];
  readonly activeStance?: EquipmentStance;
  readonly hidePresentationNodes: boolean;
  readonly showBase: boolean;
  readonly showGrid: boolean;
  readonly showSkeleton: boolean;
  readonly showWireframe: boolean;
  readonly showBounds: boolean;
  readonly autoRotate: boolean;
  readonly lightingPreset: StudioLightingPresetId;
  readonly cameraPreset: StudioCameraPresetId;
  readonly cameraResetVersion: number;
  readonly onTelemetryChange: (telemetry: StudioModelTelemetry) => void;
  readonly onPlaybackProgress: (currentTimeSec: number, durationSec: number) => void;
  readonly onClipEnded?: () => void;
}

function hasWireframe(mat: unknown): mat is THREE.Material & { wireframe: boolean } {
  return mat instanceof THREE.Material && "wireframe" in mat && typeof mat.wireframe === "boolean";
}

function applyWireframeToScene(root: THREE.Object3D, wireframe: boolean) {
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

function collectModelMetrics(scene: THREE.Object3D): {
  readonly meshCount: number;
  readonly triangleCount: number;
  readonly boneCount: number;
  readonly foundBones: readonly string[];
} {
  let meshCount = 0;
  let triangleCount = 0;
  const boneNames = new Set<string>();
  const interestingBones = new Set<string>();
  const trackedBones = ["righthand", "lefthand", "spine", "spine1", "spine2", "head", "hips"];

  scene.traverse((node) => {
    if (node instanceof THREE.Bone) {
      boneNames.add(node.name);
      const lower = node.name.toLowerCase();
      if (trackedBones.some((token) => lower.includes(token))) {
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

function StudioLights({ preset }: { readonly preset: StudioLightingPresetId }) {
  if (preset === "tabletop") {
    return (
      <>
        <hemisphereLight args={["#e8d5b8", "#2a2e3d", 1.4]} />
        <directionalLight
          args={["#ffcf8f", 2.8]}
          position={[4, 6, 4]}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight args={["#76a5e0", 1.25]} position={[-4, 3, -3]} />
        <pointLight args={["#ff9f4a", 1.4, 8]} position={[1.8, 1.4, 1.6]} />
      </>
    );
  }

  if (preset === "contrast") {
    return (
      <>
        <ambientLight intensity={0.35} />
        <directionalLight
          args={["#ffffff", 3.4]}
          position={[3.5, 5, 3]}
          castShadow
          shadow-mapSize={[1024, 1024]}
        />
        <directionalLight args={["#6ea6ff", 1.8]} position={[-3.5, 2.2, -3.5]} />
      </>
    );
  }

  return (
    <>
      <hemisphereLight args={["#f5ede0", "#404554", 2.2]} />
      <directionalLight
        args={["#fff1dc", 2.6]}
        position={[3.2, 5.2, 3.6]}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight args={["#b8d4f4", 1.5]} position={[-3.5, 2.5, -2.5]} />
      <directionalLight args={["#ffe3ba", 0.9]} position={[0, 3.5, -4]} />
    </>
  );
}

function CameraRig({
  presetId,
  resetVersion,
  autoRotate,
  externalControlsRef,
}: {
  readonly presetId: StudioCameraPresetId;
  readonly resetVersion: number;
  readonly autoRotate: boolean;
  readonly externalControlsRef?: RefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  useEffect(() => {
    if (externalControlsRef) {
      externalControlsRef.current = controlsRef.current;
    }
    return () => {
      if (externalControlsRef) {
        externalControlsRef.current = null;
      }
    };
  }, [externalControlsRef]);

  useEffect(() => {
    if (resetVersion < 0) return;
    const preset = STUDIO_CAMERA_PRESETS.find((p) => p.id === presetId) ?? STUDIO_CAMERA_PRESETS[0];
    camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
    const controls = controlsRef.current;
    if (controls) {
      controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
      controls.update();
    } else {
      camera.lookAt(preset.target[0], preset.target[1], preset.target[2]);
    }
  }, [camera, presetId, resetVersion]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={0.12}
      maxDistance={9}
      maxPolarAngle={Math.PI * 0.65}
      autoRotate={autoRotate}
      autoRotateSpeed={2.2}
    />
  );
}

function StudioCharacterStage({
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
}: Omit<
  StudioViewport3DProps,
  "showGrid" | "autoRotate" | "lightingPreset" | "cameraPreset" | "cameraResetVersion"
> & {
  readonly externalControlsRef?: RefObject<ComponentRef<typeof OrbitControls> | null>;
}) {
  const { camera } = useThree();
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(null);
  const [skeletonHelper, setSkeletonHelper] = useState<THREE.SkeletonHelper | null>(null);
  const [boxHelper, setBoxHelper] = useState<THREE.BoxHelper | null>(null);

  const sceneRef = useRef<THREE.Object3D | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<readonly THREE.AnimationClip[]>([]);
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

  const baseModelUrl = resolveAssetUrl(model.manifest.path);
  const baseAnimationUrl =
    model.manifest.animationPath !== undefined && model.manifest.animationPath.length > 0
      ? resolveAssetUrl(model.manifest.animationPath)
      : undefined;

  const baseHeightOffset = showBase ? DEFAULT_MINIATURE_BASE_HEIGHT : 0;

  // 1. Carrega GLB + animações e extrai telemetria (independente dos equipamentos/postura)
  useEffect(() => {
    let cancelled = false;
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
        if (cancelled) return;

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
          scene.position.x -= center.x;
          scene.position.z -= center.z;
          scene.position.y -= box.min.y;
          boundingBox = {
            width: Number(size.x.toFixed(2)),
            height: Number(size.y.toFixed(2)),
            depth: Number(size.z.toFixed(2)),
            minY: Number(box.min.y.toFixed(3)),
          };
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
        mixer.addEventListener("finished", finishedHandler);

        sceneRef.current = scene;
        mixerRef.current = mixer;
        clipsRef.current = animations;
        activeActionRef.current = null;

        const skel = new THREE.SkeletonHelper(scene);
        setSkeletonHelper(skel);
        const bHelper = new THREE.BoxHelper(root, 0xf5c869);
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
        mixerRef.current.stopAllAction();
        if (sceneRef.current) {
          mixerRef.current.uncacheRoot(sceneRef.current);
        }
        mixerRef.current = null;
      }
      if (sceneRef.current) {
        clearAttachedEquipment(sceneRef.current);
        sceneRef.current = null;
      }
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
  ]);

  // 2. Wireframe toggle sem recarregar o GLB
  useEffect(() => {
    if (loadedRoot === null || sceneRef.current === null) return;
    applyWireframeToScene(sceneRef.current, showWireframe);
  }, [showWireframe, loadedRoot]);

  // 3. Equipamentos encaixados nos ossos (RightHand / LeftHand) sem colisão e sem recarregar o GLB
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
  }, [loadedRoot, model.id, model.kind, equippedItemIds, effectiveStance, showWireframe]);

  // 4. Troca de clipe / postura / loop com cross-fade suave sem recarregar o GLB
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
  }, [loadedRoot, selectedClipName, effectiveStance, model.kind, forceLoop, clipReplayVersion]);

  // 5. Play / Pause e Velocidade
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
  }, [playbackSpeed]);

  // 6. Seek manual (scrubber ou passo quadro a quadro)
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
  }, [seekTimeSec, seekVersion]);

  // 7. Loop de atualização de frame + BoxHelper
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

  // 8. Ponte de QA multi-ângulo (somente leitura + câmera de close-up) para validação automatizada
  useEffect(() => {
    window.__STUDIO_QA__ = {
      modelId: model.id,
      getInfo: () => {
        const scene = sceneRef.current;
        const action = activeActionRef.current;
        const bones: string[] = [];
        scene?.traverse((n) => {
          if (n.name && /Hand|Finger|Thumb|Socket/.test(n.name)) bones.push(n.name);
        });
        return {
          modelId: model.id,
          clip: action?.getClip().name ?? null,
          time: action ? Number(action.time.toFixed(3)) : 0,
          duration: action ? Number(action.getClip().duration.toFixed(3)) : 0,
          bones: [...new Set(bones)].toSorted((a, b) => a.localeCompare(b)),
        };
      },
      seekFraction: (frac: number) => {
        const mixer = mixerRef.current;
        const action = activeActionRef.current;
        if (!mixer || !action) return false;
        const dur = action.getClip().duration;
        const clamped = Math.max(0, Math.min(frac * dur, dur));
        const wasPaused = action.paused;
        action.paused = false;
        action.time = clamped;
        mixer.update(0);
        action.paused = wasPaused;
        onProgressRef.current(clamped, dur);
        return true;
      },
      focusHand: (side, angle, dist = 0.42) => {
        const scene = sceneRef.current;
        if (!scene) return { ok: false };
        scene.updateMatrixWorld(true);
        const bone =
          scene.getObjectByName(`${side}HandSocket`) ?? scene.getObjectByName(`${side}Hand`);
        if (!bone) return { ok: false };
        const target = new THREE.Vector3();
        bone.getWorldPosition(target);
        const dirs: Record<string, [number, number, number]> = {
          front: [0, 0.04, 1],
          back: [0, 0.04, -1],
          left: [-1, 0.03, 0],
          right: [1, 0.03, 0],
          top: [0, 1, 0.15],
          iso: [side === "Left" ? 0.72 : -0.72, 0.45, 0.72],
        };
        const d = dirs[angle] ?? dirs.front;
        const offset = new THREE.Vector3(d[0], d[1], d[2]).normalize().multiplyScalar(dist);
        const camPos = target.clone().add(offset);
        camera.position.copy(camPos);
        const controls = externalControlsRef?.current;
        if (controls) {
          controls.target.copy(target);
          controls.update();
        } else {
          camera.lookAt(target);
        }
        return {
          ok: true,
          bone: bone.name,
          target: target.toArray().map((v) => Number(v.toFixed(3))),
          pos: camPos.toArray().map((v) => Number(v.toFixed(3))),
        };
      },
    };

    return () => {
      if (window.__STUDIO_QA__?.modelId === model.id) {
        delete window.__STUDIO_QA__;
      }
    };
  }, [model.id, camera, externalControlsRef]);

  return (
    <group position={[0, 0, 0]}>
      {showBase ? (
        <mesh position={[0, DEFAULT_MINIATURE_BASE_HEIGHT / 2, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[0.42, 0.46, DEFAULT_MINIATURE_BASE_HEIGHT, 32]} />
          <meshStandardMaterial
            color={model.kind === "hero" ? "#2c3c52" : "#4a2323"}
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

class StudioCanvasErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: "grid",
            placeItems: "center",
            height: "100%",
            color: "#f3d79b",
            fontSize: 13,
          }}
        >
          Não foi possível inicializar o contexto WebGL para o Debug Studio 3D.
        </div>
      );
    }
    return this.props.children;
  }
}

export function StudioViewport3D(props: StudioViewport3DProps) {
  const externalControlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  return (
    <StudioCanvasErrorBoundary>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 1.35, 3.1], fov: 38, near: 0.05, far: 60 }}
        gl={{ antialias: true, alpha: true }}
      >
        <StudioLights preset={props.lightingPreset} />

        {props.showGrid ? (
          <>
            <Grid
              args={[10, 10]}
              cellSize={0.5}
              cellThickness={0.5}
              cellColor="#473c2d"
              sectionSize={2}
              sectionThickness={1}
              sectionColor="#8e7448"
              fadeDistance={14}
              position={[0, -0.002, 0]}
            />
            <axesHelper args={[1.2]} />
          </>
        ) : null}

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <shadowMaterial transparent opacity={0.35} />
        </mesh>

        <StudioCharacterStage
          model={props.model}
          selectedClipName={props.selectedClipName}
          isPlaying={props.isPlaying}
          forceLoop={props.forceLoop}
          playbackSpeed={props.playbackSpeed}
          seekTimeSec={props.seekTimeSec}
          seekVersion={props.seekVersion}
          clipReplayVersion={props.clipReplayVersion}
          equippedItemIds={props.equippedItemIds}
          activeStance={props.activeStance}
          hidePresentationNodes={props.hidePresentationNodes}
          showBase={props.showBase}
          showSkeleton={props.showSkeleton}
          showWireframe={props.showWireframe}
          showBounds={props.showBounds}
          onTelemetryChange={props.onTelemetryChange}
          onPlaybackProgress={props.onPlaybackProgress}
          onClipEnded={props.onClipEnded}
          externalControlsRef={externalControlsRef}
        />

        <CameraRig
          presetId={props.cameraPreset}
          resetVersion={props.cameraResetVersion}
          autoRotate={props.autoRotate}
          externalControlsRef={externalControlsRef}
        />
      </Canvas>
    </StudioCanvasErrorBoundary>
  );
}
