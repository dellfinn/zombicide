import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { CharacterAnimationController, type VisualAnimationState } from "../animations";
import { loadGltfAsset, loadModelWithAnimations } from "../assets";
import { resolveEquipmentLoadoutWithFallback } from "../equipment/handModels";
export {
  resolveEquipmentLoadoutWithFallback,
  type EquipmentLoadoutEntry,
} from "../equipment/handModels";
import { ProceduralSurvivorMesh } from "./ProceduralSurvivorMesh";
import {
  attachLoadoutToScene,
  buildNormalizedSurvivorScene,
  clearAttachedEquipment,
  EQUIPMENT_STANCE_LABELS,
  isValidModelUrl,
  resolveEquipmentStanceWithFallback,
  type AnimationControllerWithStance,
  type EquipmentStance,
  type GltfSurvivorModelProps,
} from "./survivorGltfHelpers";
import { useState } from "react";

export {
  EQUIPMENT_STANCE_LABELS,
  resolveEquipmentStanceWithFallback,
  type EquipmentStance,
  type GltfSurvivorModelProps,
};

interface SurvivorMutableRefs {
  characterScene: THREE.Object3D | null;
  controller: AnimationControllerWithStance | null;
  lastAnimState: VisualAnimationState | null;
  lastStance: EquipmentStance | null;
  latestAnimState: VisualAnimationState;
  latestStance: EquipmentStance;
}

function applyControllerStance(
  controller: AnimationControllerWithStance,
  stance: EquipmentStance,
  animationState: VisualAnimationState,
): void {
  if ("setStance" in controller && typeof controller.setStance === "function") {
    controller.setStance(stance);
  } else if (animationState === "IDLE" || animationState === "ATTACKING") {
    controller.transitionTo(animationState, { fadeInSec: 0.16 });
  }
}

function initSurvivorController(
  controller: AnimationControllerWithStance | null,
  state: SurvivorMutableRefs,
): void {
  if (!controller) return;
  if ("setStance" in controller && typeof controller.setStance === "function") {
    controller.setStance(state.latestStance);
  }
  controller.transitionTo(state.latestAnimState, { fadeInSec: 0 });
  controller.update(0);
  state.lastAnimState = state.latestAnimState;
  state.lastStance = state.latestStance;
}

function disposeSurvivorState(state: SurvivorMutableRefs): void {
  state.controller?.dispose();
  state.controller = null;
  if (state.characterScene) {
    clearAttachedEquipment(state.characterScene);
    state.characterScene = null;
  }
  state.lastAnimState = null;
  state.lastStance = null;
}

function finalizeLoadedSurvivor(
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  model: GltfSurvivorModelProps["model"],
  state: SurvivorMutableRefs,
): THREE.Group {
  const { root, controller } = buildNormalizedSurvivorScene({
    scene,
    animations: [...animations],
    presentationNodes: model.presentationNodes,
    baseNodeName: model.baseNodeName,
    modelScale: model.modelScale,
    modelYOffset: model.modelYOffset,
    facingOffsetRad: model.facingOffsetRad,
  });
  initSurvivorController(controller, state);
  state.characterScene = scene;
  state.controller = controller;
  return root;
}

function useGltfSurvivorLoader(
  model: GltfSurvivorModelProps["model"],
  validUrl: string | null,
  deferModelLoad: boolean,
  stateRef: React.RefObject<SurvivorMutableRefs>,
  invalidate: () => void,
  onStatusChange?: GltfSurvivorModelProps["onStatusChange"],
): THREE.Group | null {
  const [loadedEntry, setLoadedEntry] = useState<{ url: string; root: THREE.Group } | null>(null);

  useEffect(() => {
    if (deferModelLoad) return () => {};
    let cancelled = false;
    const state = stateRef.current;
    if (validUrl === null) {
      state.characterScene = null;
      const hasUrl =
        model.modelUrl !== undefined && model.modelUrl !== null && model.modelUrl.length > 0;
      onStatusChange?.(hasUrl ? "fallback" : "procedural");
    } else {
      onStatusChange?.("loading");
      loadModelWithAnimations(validUrl)
        .then(({ scene, animations }) => {
          if (cancelled) return null;
          const root = finalizeLoadedSurvivor(scene, animations, model, state);
          setLoadedEntry({ url: validUrl, root });
          onStatusChange?.("loaded");
          invalidate();
          return root;
        })
        .catch(() => {
          if (cancelled) return;
          setLoadedEntry(null);
          disposeSurvivorState(state);
          onStatusChange?.("fallback");
          invalidate();
        });
    }
    return () => {
      cancelled = true;
      disposeSurvivorState(state);
    };
  }, [validUrl, deferModelLoad, model, invalidate, onStatusChange, stateRef]);

  return validUrl !== null && loadedEntry?.url === validUrl ? loadedEntry.root : null;
}

function useSurvivorDeferredAnimations(
  stateRef: React.RefObject<SurvivorMutableRefs>,
  loadedRoot: THREE.Group | null,
  validAnimUrl: string | undefined,
  deferSecondaryAssets: boolean,
  invalidate: () => void,
): void {
  useEffect(() => {
    if (deferSecondaryAssets || !loadedRoot || validAnimUrl === undefined) return () => {};
    let cancelled = false;
    void loadGltfAsset(validAnimUrl)
      .then((animGltf) => {
        if (cancelled || animGltf.animations.length === 0) return false;
        const state = stateRef.current;
        const scene = state.characterScene;
        if (!scene) return false;
        state.controller?.dispose();
        const controller: AnimationControllerWithStance = new CharacterAnimationController(
          scene,
          animGltf.animations,
          { defaultFadeSec: 0.14 },
        );
        initSurvivorController(controller, state);
        state.controller = controller;
        invalidate();
        return true;
      })
      .catch(() => {
        /* ignora falha de animação externa mantendo a malha base */
      });
    return () => {
      cancelled = true;
    };
  }, [loadedRoot, validAnimUrl, deferSecondaryAssets, invalidate, stateRef]);
}

function useSurvivorSyncEffects(
  stateRef: React.RefObject<SurvivorMutableRefs>,
  activeStance: EquipmentStance,
  animationState: VisualAnimationState,
  reducedMotion: boolean,
  invalidate: () => void,
): void {
  useEffect(() => {
    const state = stateRef.current;
    state.latestStance = activeStance;
    if (!state.controller || state.lastStance === activeStance) return;
    state.lastStance = activeStance;
    applyControllerStance(state.controller, activeStance, animationState);
    if (reducedMotion) state.controller.update(0);
    invalidate();
  }, [activeStance, animationState, reducedMotion, invalidate, stateRef]);

  useEffect(() => {
    const state = stateRef.current;
    state.latestAnimState = animationState;
    if (!state.controller || state.lastAnimState === animationState) return;
    state.lastAnimState = animationState;
    state.controller.transitionTo(animationState);
    if (reducedMotion) state.controller.update(0);
    invalidate();
  }, [animationState, reducedMotion, invalidate, stateRef]);
}

function useSurvivorEquipmentAttachment(
  stateRef: React.RefObject<SurvivorMutableRefs>,
  loadedRoot: THREE.Group | null,
  equippedIds: readonly string[],
  activeStance: EquipmentStance,
  heroId: string,
  deferSecondaryAssets: boolean,
  invalidate: () => void,
): void {
  useEffect(() => {
    if (deferSecondaryAssets) return () => {};
    let cancelled = false;
    const scene = stateRef.current.characterScene;
    if (scene && loadedRoot) {
      clearAttachedEquipment(scene);
      const loadout = resolveEquipmentLoadoutWithFallback(heroId, equippedIds, activeStance);
      if (loadout.length === 0) {
        invalidate();
      } else {
        void attachLoadoutToScene(scene, loadout, () => cancelled).then(() => {
          if (!cancelled) invalidate();
          return true;
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [loadedRoot, equippedIds, activeStance, heroId, deferSecondaryAssets, invalidate, stateRef]);
}

function useGltfSurvivorRuntime(props: GltfSurvivorModelProps) {
  const {
    model,
    animationState = "IDLE",
    equippedHandItemIds,
    reducedMotion = false,
    deferSecondaryAssets = false,
    deferModelLoad = false,
  } = props;
  const invalidate = useThree((s) => s.invalidate);
  const stateRef = useRef<SurvivorMutableRefs>({
    characterScene: null,
    controller: null,
    lastAnimState: null,
    lastStance: null,
    latestAnimState: animationState,
    latestStance: "unarmed",
  });
  const validUrl = isValidModelUrl(model.modelUrl) ? model.modelUrl!.trim() : null;
  const validAnimUrl = isValidModelUrl(model.animationUrl) ? model.animationUrl!.trim() : undefined;
  const equippedKey = (equippedHandItemIds ?? []).join("|");
  const equippedIds = useMemo(
    () => (equippedKey.length > 0 ? equippedKey.split("|") : []),
    [equippedKey],
  );
  const activeStance = useMemo(
    () => resolveEquipmentStanceWithFallback(equippedIds),
    [equippedIds],
  );
  const heroId = model.heroId ?? model.modelId.replace(/^preset-/, "");
  const loadedRoot = useGltfSurvivorLoader(
    model,
    validUrl,
    deferModelLoad,
    stateRef,
    invalidate,
    props.onStatusChange,
  );
  useSurvivorDeferredAnimations(
    stateRef,
    loadedRoot,
    validAnimUrl,
    deferSecondaryAssets,
    invalidate,
  );
  useSurvivorSyncEffects(stateRef, activeStance, animationState, reducedMotion, invalidate);
  useSurvivorEquipmentAttachment(
    stateRef,
    loadedRoot,
    equippedIds,
    activeStance,
    heroId,
    deferSecondaryAssets,
    invalidate,
  );
  useFrame((_, delta) => {
    const controller = stateRef.current.controller;
    if (!controller || reducedMotion || !controller.isAnimating()) return;
    controller.update(delta);
    if (controller.getState() !== "DEAD") invalidate();
  });
  return { loadedRoot, activeStance, equippedKey };
}

export function GltfSurvivorModel(props: GltfSurvivorModelProps) {
  const { model, flags, pool, damageFlash } = props;
  const { loadedRoot, activeStance, equippedKey } = useGltfSurvivorRuntime(props);
  if (!loadedRoot) {
    return (
      <ProceduralSurvivorMesh model={model} flags={flags} pool={pool} damageFlash={damageFlash} />
    );
  }
  return (
    <group
      name={`survivor-gltf-${model.modelId}`}
      userData={{ equipmentStance: activeStance, equippedKey }}
    >
      <ProceduralSurvivorMesh
        model={model}
        flags={flags}
        pool={pool}
        damageFlash={damageFlash}
        baseOnly
      />
      <primitive object={loadedRoot} />
    </group>
  );
}
