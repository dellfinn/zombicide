import * as THREE from "three";
import { CharacterAnimationController, type VisualAnimationState } from "../animations";
import { ENEMY_BOARD_SCALE, getLoadedModelWithAnimationsSync } from "../assets";
import { resolveEntryUrls } from "../assets/assetRegistry";
import { ENEMY_MANIFEST } from "../assets/manifestCharacters";
import { attachNecromancerSignatureProps, prepareCharacterGltfHierarchy } from "../equipment";
import { getEnemyVisualSpec } from "./archetypes";
import type { EnemyArchetype } from "./types";

interface CachedEnemyScale {
  readonly scale: number;
  readonly centerX: number;
  readonly centerZ: number;
  readonly minY: number;
}

export interface PooledEnemyInstance {
  readonly poolKey: string;
  readonly wrapper: THREE.Group;
  readonly controller: CharacterAnimationController | null;
}

export interface EnemyInstanceBuildParams {
  readonly scene: THREE.Object3D;
  readonly animations: readonly THREE.AnimationClip[];
  readonly archetype: EnemyArchetype;
  readonly modelUrl: string;
  readonly animationUrl?: string;
  readonly targetHeight: number;
  readonly baseHeight: number;
  readonly targetDiameter: number;
  readonly phaseOffsetSec: number;
  readonly initialState: VisualAnimationState;
}

const MAX_POOLED_PER_KEY = 16;
const enemyScaleCache = new Map<string, CachedEnemyScale>();
const enemyInstancePool = new Map<string, PooledEnemyInstance[]>();

const PREWARM_COUNTS_BY_ARCHETYPE: Readonly<Record<EnemyArchetype, number>> = {
  walker: 8,
  runner: 4,
  fatty: 3,
  necromancer: 2,
  abomination: 2,
  generic: 2,
};

export function buildEnemyPoolKey(params: {
  readonly archetype: EnemyArchetype;
  readonly modelUrl: string;
  readonly animationUrl?: string;
  readonly targetHeight: number;
  readonly baseHeight: number;
  readonly targetDiameter: number;
}): string {
  return [
    params.archetype,
    params.modelUrl,
    params.animationUrl ?? "",
    params.targetHeight.toFixed(3),
    params.baseHeight.toFixed(3),
    params.targetDiameter.toFixed(3),
  ].join("|");
}

function getCachedOrComputeEnemyScale(
  scene: THREE.Object3D,
  modelUrl: string,
  targetHeight: number,
  targetDiameter: number,
): CachedEnemyScale {
  const scaleKey = `${modelUrl}|${targetHeight.toFixed(3)}|${targetDiameter.toFixed(3)}`;
  const existing = enemyScaleCache.get(scaleKey);
  if (existing) return existing;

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

  const computed: CachedEnemyScale = {
    scale,
    centerX: center.x,
    centerZ: center.z,
    minY: box.min.y,
  };
  enemyScaleCache.set(scaleKey, computed);
  return computed;
}

export function buildEnemyGltfInstance(params: EnemyInstanceBuildParams): PooledEnemyInstance {
  const { scene, animations, archetype, modelUrl, targetHeight, baseHeight, targetDiameter } =
    params;
  if (archetype === "necromancer") {
    prepareCharacterGltfHierarchy(scene, {
      presentationNodes: ["Cajado", "Caveira"],
      hideBaseNode: false,
    });
  }
  const { scale, centerX, centerZ, minY } = getCachedOrComputeEnemyScale(
    scene,
    modelUrl,
    targetHeight,
    targetDiameter,
  );
  const wrapper = new THREE.Group();
  scene.position.set(-centerX, -minY, -centerZ);
  wrapper.scale.setScalar(scale);
  wrapper.position.set(0, baseHeight, 0);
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

  return {
    poolKey: buildEnemyPoolKey(params),
    wrapper,
    controller,
  };
}

export function acquirePooledEnemyInstanceSync(params: {
  readonly archetype: EnemyArchetype;
  readonly modelUrl: string;
  readonly animationUrl?: string;
  readonly targetHeight: number;
  readonly baseHeight: number;
  readonly targetDiameter: number;
  readonly phaseOffsetSec: number;
  readonly initialState: VisualAnimationState;
}): PooledEnemyInstance | null {
  const poolKey = buildEnemyPoolKey(params);
  const bucket = enemyInstancePool.get(poolKey);
  if (bucket && bucket.length > 0) {
    const reused = bucket.pop();
    if (reused) {
      reused.wrapper.removeFromParent();
      reused.wrapper.visible = true;
      reused.wrapper.position.set(0, params.baseHeight, 0);
      if (reused.controller) {
        reused.controller.transitionTo(params.initialState, { fadeInSec: 0 });
        reused.controller.update(params.phaseOffsetSec * 0.1);
      }
      return reused;
    }
  }

  const cached = getLoadedModelWithAnimationsSync(params.modelUrl, params.animationUrl);
  if (!cached) return null;
  return buildEnemyGltfInstance({
    scene: cached.scene,
    animations: cached.animations,
    archetype: params.archetype,
    modelUrl: params.modelUrl,
    animationUrl: params.animationUrl,
    targetHeight: params.targetHeight,
    baseHeight: params.baseHeight,
    targetDiameter: params.targetDiameter,
    phaseOffsetSec: params.phaseOffsetSec,
    initialState: params.initialState,
  });
}

export function releasePooledEnemyInstance(entry: PooledEnemyInstance): void {
  entry.wrapper.removeFromParent();
  const bucket = enemyInstancePool.get(entry.poolKey) ?? [];
  if (bucket.length >= MAX_POOLED_PER_KEY) {
    entry.controller?.dispose();
    return;
  }
  bucket.push(entry);
  enemyInstancePool.set(entry.poolKey, bucket);
}

/**
 * Pré-aquece o pool de clones GLTF de zumbis de forma síncrona (útil em testes ou warmups manuais).
 */
export function prewarmEnemyModelPool(baseUrl?: string): number {
  let warmedCount = 0;
  for (const [id, entry] of Object.entries(ENEMY_MANIFEST)) {
    if (entry.category !== "enemy") continue;
    const spec = getEnemyVisualSpec(id);
    const urls = resolveEntryUrls(entry, baseUrl);
    const targetHeight = spec.bodyHeight;
    const baseHeight = spec.baseHeight;
    const targetDiameter = spec.baseRadius * 1.95;
    const poolKey = buildEnemyPoolKey({
      archetype: spec.archetype,
      modelUrl: urls.modelUrl,
      animationUrl: urls.animationUrl,
      targetHeight,
      baseHeight,
      targetDiameter,
    });
    const desired = PREWARM_COUNTS_BY_ARCHETYPE[spec.archetype] ?? 2;
    const bucket = enemyInstancePool.get(poolKey) ?? [];
    while (bucket.length < desired) {
      const cached = getLoadedModelWithAnimationsSync(urls.modelUrl, urls.animationUrl);
      if (!cached) break;
      const built = buildEnemyGltfInstance({
        scene: cached.scene,
        animations: cached.animations,
        archetype: spec.archetype,
        modelUrl: urls.modelUrl,
        animationUrl: urls.animationUrl,
        targetHeight,
        baseHeight,
        targetDiameter,
        phaseOffsetSec: (bucket.length / Math.max(1, desired)) * 2.4,
        initialState: "IDLE",
      });
      bucket.push(built);
      warmedCount += 1;
    }
    if (bucket.length > 0) {
      enemyInstancePool.set(poolKey, bucket);
    }
  }
  return warmedCount;
}

interface PendingEnemyWarmupTask {
  readonly archetype: EnemyArchetype;
  readonly modelUrl: string;
  readonly animationUrl?: string;
  readonly targetHeight: number;
  readonly baseHeight: number;
  readonly targetDiameter: number;
  readonly poolKey: string;
  readonly desired: number;
}

function collectPendingEnemyWarmupTasks(baseUrl?: string): PendingEnemyWarmupTask[] {
  const tasks: PendingEnemyWarmupTask[] = [];
  for (const [id, entry] of Object.entries(ENEMY_MANIFEST)) {
    if (entry.category !== "enemy") continue;
    const spec = getEnemyVisualSpec(id);
    const urls = resolveEntryUrls(entry, baseUrl);
    const targetHeight = spec.bodyHeight;
    const baseHeight = spec.baseHeight;
    const targetDiameter = spec.baseRadius * 1.95;
    const poolKey = buildEnemyPoolKey({
      archetype: spec.archetype,
      modelUrl: urls.modelUrl,
      animationUrl: urls.animationUrl,
      targetHeight,
      baseHeight,
      targetDiameter,
    });
    const desired = PREWARM_COUNTS_BY_ARCHETYPE[spec.archetype] ?? 2;
    const existingCount = enemyInstancePool.get(poolKey)?.length ?? 0;
    for (let i = existingCount; i < desired; i += 1) {
      tasks.push({
        archetype: spec.archetype,
        modelUrl: urls.modelUrl,
        animationUrl: urls.animationUrl,
        targetHeight,
        baseHeight,
        targetDiameter,
        poolKey,
        desired,
      });
    }
  }
  return tasks;
}

/**
 * Pré-aquece o pool de clones GLTF de zumbis progressivamente em fatias ociosas
 * após a cena 3D já estar visível e interativa, evitando long tasks no loading inicial
 * e mantendo os clones prontos antes dos primeiros spawns de zumbis.
 */
export function scheduleProgressiveEnemyPoolPrewarm(baseUrl?: string): () => void {
  const queue = collectPendingEnemyWarmupTasks(baseUrl);
  if (queue.length === 0) {
    return () => {
      /* no-op */
    };
  }

  let cancelled = false;
  let cursor = 0;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let idleId: number | null = null;

  const scheduleNext = () => {
    if (cancelled || cursor >= queue.length) return;
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(runSlice, { timeout: 1500 });
    } else {
      timerId = setTimeout(runSlice, 48);
    }
  };

  const runSlice = (deadline?: IdleDeadline) => {
    idleId = null;
    timerId = null;
    if (cancelled || cursor >= queue.length) return;

    // Evita disputar a main thread durante rajadas ativas de gameplay (animações/cliques).
    if (
      deadline !== undefined &&
      !deadline.didTimeout &&
      typeof deadline.timeRemaining === "function" &&
      deadline.timeRemaining() < 6
    ) {
      scheduleNext();
      return;
    }

    const task = queue[cursor];
    cursor += 1;
    const bucket = enemyInstancePool.get(task.poolKey) ?? [];
    if (bucket.length < task.desired) {
      const cached = getLoadedModelWithAnimationsSync(task.modelUrl, task.animationUrl);
      if (cached) {
        const built = buildEnemyGltfInstance({
          scene: cached.scene,
          animations: cached.animations,
          archetype: task.archetype,
          modelUrl: task.modelUrl,
          animationUrl: task.animationUrl,
          targetHeight: task.targetHeight,
          baseHeight: task.baseHeight,
          targetDiameter: task.targetDiameter,
          phaseOffsetSec: (bucket.length / Math.max(1, task.desired)) * 2.4,
          initialState: "IDLE",
        });
        bucket.push(built);
        enemyInstancePool.set(task.poolKey, bucket);
      }
    }

    scheduleNext();
  };

  scheduleNext();

  return () => {
    cancelled = true;
    if (
      idleId !== null &&
      typeof window !== "undefined" &&
      typeof window.cancelIdleCallback === "function"
    ) {
      window.cancelIdleCallback(idleId);
    }
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  };
}

export function clearEnemyModelPoolForTests(): void {
  for (const bucket of enemyInstancePool.values()) {
    for (const item of bucket) {
      item.controller?.dispose();
    }
  }
  enemyInstancePool.clear();
  enemyScaleCache.clear();
}
