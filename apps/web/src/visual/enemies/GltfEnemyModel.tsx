import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CharacterAnimationController, type VisualAnimationState } from "../animations";
import { ENEMY_BOARD_SCALE, loadModelWithAnimations, stableHash32 } from "../assets";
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

interface EnemyLoaderRefs {
  readonly controllerRef: React.RefObject<CharacterAnimationController | null>;
  readonly lastStateRef: React.RefObject<VisualAnimationState | null>;
  readonly initialStateRef: React.RefObject<VisualAnimationState>;
}

function startEnemyModelLoad(
  props: Omit<GltfEnemyModelProps, "fallback">,
  phaseOffsetSec: number,
  refs: EnemyLoaderRefs,
  setLoadedRoot: React.Dispatch<React.SetStateAction<THREE.Group | null>>,
  invalidate: () => void,
): () => void {
  let cancelled = false;
  loadModelWithAnimations(props.modelUrl, props.animationUrl)
    .then(({ scene, animations }) => {
      if (cancelled) return null;
      const initialState = refs.initialStateRef.current;
      const { wrapper, controller } = buildEnemyGltfInstance({
        scene,
        animations,
        archetype: props.archetype,
        modelUrl: props.modelUrl,
        targetHeight: props.targetHeight,
        baseHeight: props.baseHeight,
        targetDiameter: props.targetDiameter,
        phaseOffsetSec,
        initialState,
      });
      if (controller) refs.lastStateRef.current = initialState;
      refs.controllerRef.current = controller;
      setLoadedRoot(wrapper);
      invalidate();
      return wrapper;
    })
    .catch(() => {
      if (cancelled) return;
      refs.controllerRef.current = null;
      setLoadedRoot(null);
      invalidate();
    });
  return () => {
    cancelled = true;
    refs.controllerRef.current?.dispose();
    refs.controllerRef.current = null;
    refs.lastStateRef.current = null;
    setLoadedRoot(null);
  };
}

function useGltfEnemyLoader(props: Omit<GltfEnemyModelProps, "fallback">, invalidate: () => void) {
  const { enemyId, archetype, modelUrl, animationUrl, targetHeight, baseHeight, targetDiameter } =
    props;
  const [loadedRoot, setLoadedRoot] = useState<THREE.Group | null>(null);
  const controllerRef = useRef<CharacterAnimationController | null>(null);
  const lastStateRef = useRef<VisualAnimationState | null>(null);
  const initialStateRef = useRef<VisualAnimationState>(props.animationState);
  const phaseOffsetSec = useMemo(() => ((stableHash32(enemyId) % 1000) / 1000) * 2.4, [enemyId]);

  useEffect(
    () =>
      startEnemyModelLoad(
        {
          enemyId,
          archetype,
          modelUrl,
          animationUrl,
          targetHeight,
          baseHeight,
          targetDiameter,
          animationState: initialStateRef.current,
        },
        phaseOffsetSec,
        { controllerRef, lastStateRef, initialStateRef },
        setLoadedRoot,
        invalidate,
      ),
    [
      enemyId,
      modelUrl,
      animationUrl,
      archetype,
      targetHeight,
      baseHeight,
      targetDiameter,
      phaseOffsetSec,
      invalidate,
    ],
  );

  return { loadedRoot, controllerRef, lastStateRef, initialStateRef };
}

export function GltfEnemyModel(props: GltfEnemyModelProps) {
  const { enemyId, animationState, fallback } = props;
  const invalidate = useThree((state) => state.invalidate);
  const { loadedRoot, controllerRef, lastStateRef, initialStateRef } = useGltfEnemyLoader(
    props,
    invalidate,
  );
  const phaseSlot = useMemo(() => stableHash32(enemyId) % 4, [enemyId]);

  useEffect(() => {
    initialStateRef.current = animationState;
    const controller = controllerRef.current;
    if (!controller || lastStateRef.current === animationState) return;
    lastStateRef.current = animationState;
    controller.transitionTo(animationState);
    invalidate();
  }, [animationState, invalidate, controllerRef, lastStateRef, initialStateRef]);

  useEffect(() => {
    const controller = controllerRef.current;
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
  }, [enemyId, loadedRoot, controllerRef, phaseSlot]);

  useFrame((state, delta) => {
    sharedEnemyAnimationScheduler.step(state.clock.elapsedTime, delta, state.camera);
  });

  return loadedRoot ? <primitive object={loadedRoot} /> : fallback;
}
