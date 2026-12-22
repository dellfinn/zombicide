import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CharacterAnimationController, type VisualAnimationState } from "../animations";
import {
  ENEMY_BOARD_SCALE,
  getLoadedModelWithAnimationsSync,
  loadModelWithAnimations,
  stableHash32,
} from "../assets";
import { attachNecromancerSignatureProps, prepareCharacterGltfHierarchy } from "../equipment";
import { sharedEnemyAnimationScheduler } from "./enemyAnimationScheduler";
import type { EnemyArchetype } from "./types";

export interface GltfEnemyModelProps {
  readonly enemyId: string;
  readonly archetype: EnemyArchetype;
  readonly modelUrl: string;
  readonly animationUrl?: string;
  readonly targetHeight: number;
  readonly baseHeight: number;
  readonly targetDiameter: number;
  readonly animationState: VisualAnimationState;
  readonly fallback: ReactNode;
}

type EnemyModelLoadStatus = "loading" | "loaded" | "error";

interface EnemyLoadedEntry {
  readonly key: string;
  readonly wrapper: THREE.Group;
  readonly controller: CharacterAnimationController | null;
}

function buildEnemyCacheKey(
  enemyId: string,
  modelUrl: string,
  animationUrl: string | undefined,
): string {
  return `${enemyId}|${modelUrl}|${animationUrl ?? ""}`;
}

function computeEnemyScale(
  scene: THREE.Object3D,
  modelUrl: string,
  targetHeight: number,
  targetDiameter: number,
): { scale: number; center: THREE.Vector3; minY: number } {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh && node.visible) box.expandByObject(node);
  });
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const diameter = Math.hypot(size.x, size.z);
  const scale =
    modelUrl.includes("/previews/") || box.isEmpty() || !Number.isFinite(size.y) || size.y <= 1e-4
      ? ENEMY_BOARD_SCALE
      : Math.min(targetHeight / size.y, targetDiameter / Math.max(diameter, 1e-4));
  return { scale, center, minY: box.min.y };
}

function buildEnemyGltfInstance(params: {
  scene: THREE.Object3D;
  animations: readonly THREE.AnimationClip[];
  archetype: EnemyArchetype;
  modelUrl: string;
  targetHeight: number;
  baseHeight: number;
  targetDiameter: number;
  phaseOffsetSec: number;
  initialState: VisualAnimationState;
}): { wrapper: THREE.Group; controller: CharacterAnimationController | null } {
  const { scene, animations, archetype, modelUrl, targetHeight, baseHeight, targetDiameter } =
    params;
  if (archetype === "necromancer") {
    prepareCharacterGltfHierarchy(scene, {
      presentationNodes: ["Cajado", "Caveira"],
      hideBaseNode: false,
    });
  }
  const { scale, center, minY } = computeEnemyScale(scene, modelUrl, targetHeight, targetDiameter);
  const wrapper = new THREE.Group();
  scene.position.set(-center.x, -minY, -center.z);
  wrapper.scale.setScalar(scale);
  wrapper.position.y = baseHeight;
  wrapper.add(scene);

  if (archetype === "necromancer") attachNecromancerSignatureProps(scene);
  const controller =
    animations.length > 0
      ? new CharacterAnimationController(scene, animations, {
          defaultFadeSec: 0.14,
          idlePhaseOffsetSec: params.phaseOffsetSec,
        })
      : null;
  if (controller) {
    controller.transitionTo(params.initialState, { fadeInSec: 0 });
    controller.update(0);
  }
  return { wrapper, controller };
}

/**
 * Decide o conteúdo a renderizar para um inimigo com `modelUrl`:
 * - `"loaded"`: modelo GLB pronto;
 * - `"loading"`: retorna `null` (nunca exibe o boneco procedural bizarro durante download);
 * - `"error"`: exibe o fallback procedural apenas se o GLB realmente falhou.
 */
export function resolveEnemyModelRenderMode(
  hasLoadedRoot: boolean,
  status: EnemyModelLoadStatus,
): "gltf" | "none" | "fallback" {
  if (hasLoadedRoot) return "gltf";
  return status === "error" ? "fallback" : "none";
}

function tryBuildSyncEnemyEntry(
  props: Omit<GltfEnemyModelProps, "fallback" | "animationState">,
  phaseOffsetSec: number,
  cacheKey: string,
): EnemyLoadedEntry | null {
  const cached = getLoadedModelWithAnimationsSync(props.modelUrl, props.animationUrl);
  if (!cached) return null;
  const { wrapper, controller } = buildEnemyGltfInstance({
    scene: cached.scene,
    animations: cached.animations,
    archetype: props.archetype,
    modelUrl: props.modelUrl,
    targetHeight: props.targetHeight,
    baseHeight: props.baseHeight,
    targetDiameter: props.targetDiameter,
    phaseOffsetSec,
    initialState: "IDLE",
  });
  return { key: cacheKey, wrapper, controller };
}

function useGltfEnemyLoader(props: Omit<GltfEnemyModelProps, "fallback">, invalidate: () => void) {
  const { enemyId, archetype, modelUrl, animationUrl, targetHeight, baseHeight, targetDiameter } =
    props;
  const phaseOffsetSec = useMemo(() => ((stableHash32(enemyId) % 1000) / 1000) * 2.4, [enemyId]);
  const cacheKey = buildEnemyCacheKey(enemyId, modelUrl, animationUrl);

  const initialEntry = useMemo(
    () =>
      tryBuildSyncEnemyEntry(
        {
          enemyId,
          archetype,
          modelUrl,
          animationUrl,
          targetHeight,
          baseHeight,
          targetDiameter,
        },
        phaseOffsetSec,
        cacheKey,
      ),
    [
      enemyId,
      archetype,
      modelUrl,
      animationUrl,
      targetHeight,
      baseHeight,
      targetDiameter,
      phaseOffsetSec,
      cacheKey,
    ],
  );

  const [asyncEntry, setAsyncEntry] = useState<EnemyLoadedEntry | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const initialStateRef = useRef<VisualAnimationState>(props.animationState);

  const activeEntry = initialEntry ?? (asyncEntry?.key === cacheKey ? asyncEntry : null);
  const status: EnemyModelLoadStatus = activeEntry
    ? "loaded"
    : failedKey === cacheKey
      ? "error"
      : "loading";

  useEffect(() => {
    if (initialEntry) {
      return () => {
        initialEntry.controller?.dispose();
      };
    }

    let cancelled = false;
    let mountedController: CharacterAnimationController | null = null;

    loadModelWithAnimations(modelUrl, animationUrl)
      .then(({ scene, animations }) => {
        if (cancelled) return null;
        const { wrapper, controller } = buildEnemyGltfInstance({
          scene,
          animations,
          archetype,
          modelUrl,
          targetHeight,
          baseHeight,
          targetDiameter,
          phaseOffsetSec,
          initialState: initialStateRef.current,
        });
        mountedController = controller;
        setAsyncEntry({ key: cacheKey, wrapper, controller });
        invalidate();
        return wrapper;
      })
      .catch(() => {
        if (cancelled) return;
        setFailedKey(cacheKey);
        invalidate();
      });

    return () => {
      cancelled = true;
      mountedController?.dispose();
    };
  }, [
    initialEntry,
    cacheKey,
    modelUrl,
    animationUrl,
    archetype,
    targetHeight,
    baseHeight,
    targetDiameter,
    phaseOffsetSec,
    invalidate,
  ]);

  return {
    loadedRoot: activeEntry?.wrapper ?? null,
    controller: activeEntry?.controller ?? null,
    status,
    initialStateRef,
  };
}

export function GltfEnemyModel(props: GltfEnemyModelProps) {
  const { enemyId, animationState, fallback } = props;
  const invalidate = useThree((state) => state.invalidate);
  const { loadedRoot, controller, status, initialStateRef } = useGltfEnemyLoader(props, invalidate);
  const lastStateRef = useRef<VisualAnimationState | null>(null);
  const phaseSlot = useMemo(() => stableHash32(enemyId) % 4, [enemyId]);

  useEffect(() => {
    initialStateRef.current = animationState;
    if (!controller || lastStateRef.current === animationState) return;
    lastStateRef.current = animationState;
    controller.transitionTo(animationState);
    invalidate();
  }, [animationState, controller, invalidate, initialStateRef]);

  useEffect(() => {
    if (loadedRoot && controller) {
      sharedEnemyAnimationScheduler.register({
        id: enemyId,
        rootObject: loadedRoot,
        controller,
        phaseSlot,
      });
    }
    return () => {
      sharedEnemyAnimationScheduler.unregister(enemyId);
    };
  }, [enemyId, loadedRoot, controller, phaseSlot]);

  useFrame((state, delta) => {
    sharedEnemyAnimationScheduler.step(state.clock.elapsedTime, delta, state.camera);
  });

  const mode = resolveEnemyModelRenderMode(loadedRoot !== null, status);
  if (mode === "gltf" && loadedRoot) {
    return <primitive object={loadedRoot} />;
  }
  if (mode === "fallback") {
    return fallback;
  }
  return null;
}
