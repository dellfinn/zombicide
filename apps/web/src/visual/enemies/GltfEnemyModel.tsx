import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { VisualAnimationState } from "../animations";
import { loadModelWithAnimations, stableHash32 } from "../assets";
import { sharedEnemyAnimationScheduler } from "./enemyAnimationScheduler";
import {
  acquirePooledEnemyInstanceSync,
  buildEnemyGltfInstance,
  releasePooledEnemyInstance,
  type PooledEnemyInstance,
} from "./enemyModelPool";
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
  readonly pooled: PooledEnemyInstance;
}

function buildEnemyCacheKey(
  enemyId: string,
  modelUrl: string,
  animationUrl: string | undefined,
): string {
  return `${enemyId}|${modelUrl}|${animationUrl ?? ""}`;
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

function useGltfEnemyLoader(props: Omit<GltfEnemyModelProps, "fallback">, invalidate: () => void) {
  const { enemyId, archetype, modelUrl, animationUrl, targetHeight, baseHeight, targetDiameter } =
    props;
  const phaseOffsetSec = useMemo(() => ((stableHash32(enemyId) % 1000) / 1000) * 2.4, [enemyId]);
  const cacheKey = buildEnemyCacheKey(enemyId, modelUrl, animationUrl);

  const initialEntry = useMemo<EnemyLoadedEntry | null>(() => {
    const pooled = acquirePooledEnemyInstanceSync({
      archetype,
      modelUrl,
      animationUrl,
      targetHeight,
      baseHeight,
      targetDiameter,
      phaseOffsetSec,
      initialState: "IDLE",
    });
    return pooled ? { key: cacheKey, pooled } : null;
  }, [
    archetype,
    modelUrl,
    animationUrl,
    targetHeight,
    baseHeight,
    targetDiameter,
    phaseOffsetSec,
    cacheKey,
  ]);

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
        releasePooledEnemyInstance(initialEntry.pooled);
      };
    }

    let cancelled = false;
    let acquiredAsync: PooledEnemyInstance | null = null;

    loadModelWithAnimations(modelUrl, animationUrl)
      .then(({ scene, animations }) => {
        if (cancelled) return null;
        const built = buildEnemyGltfInstance({
          scene,
          animations,
          archetype,
          modelUrl,
          animationUrl,
          targetHeight,
          baseHeight,
          targetDiameter,
          phaseOffsetSec,
          initialState: initialStateRef.current,
        });
        acquiredAsync = built;
        setAsyncEntry({ key: cacheKey, pooled: built });
        invalidate();
        return built.wrapper;
      })
      .catch(() => {
        if (cancelled) return;
        setFailedKey(cacheKey);
        invalidate();
      });

    return () => {
      cancelled = true;
      if (acquiredAsync) {
        releasePooledEnemyInstance(acquiredAsync);
      }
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
    loadedRoot: activeEntry?.pooled.wrapper ?? null,
    controller: activeEntry?.pooled.controller ?? null,
    status,
    initialStateRef,
  };
}

export const GltfEnemyModel = memo(function GltfEnemyModel(props: GltfEnemyModelProps) {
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
});
