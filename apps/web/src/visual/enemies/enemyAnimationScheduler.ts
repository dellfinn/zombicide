import * as THREE from "three";
import type { VisualAnimationState } from "../animations";

/** Cadência de atualização (30 Hz) para inimigos em IDLE dentro do frustum da câmera. */
export const IDLE_IN_FRUSTUM_STEP_SEC = 1 / 30;

/** Raio generoso ao redor da base do inimigo para evitar congelamento na borda do frustum. */
const ENEMY_FRUSTUM_BOUNDING_RADIUS = 1.5;

/** Número de faixas de fase usadas para distribuir atualizações de IDLE entre frames consecutivos. */
const PHASE_SLOT_COUNT = 4;

export interface SchedulableEnemyController {
  getState(): VisualAnimationState;
  isAnimating(): boolean;
  update(deltaSec: number): void;
}

export interface SchedulableEnemyRoot {
  getWorldPosition(target: THREE.Vector3): THREE.Vector3;
}

export interface EnemyAnimationEntry {
  readonly id: string;
  readonly rootObject: SchedulableEnemyRoot;
  readonly controller: SchedulableEnemyController;
  accumDelta: number;
  readonly phaseSlot: number;
  hasSteppedOnce: boolean;
}

export interface RegisterEnemyAnimationParams {
  readonly id: string;
  readonly rootObject: SchedulableEnemyRoot;
  readonly controller: SchedulableEnemyController;
  readonly phaseSlot?: number;
}

/**
 * Decide o intervalo de atualização (em segundos) para um inimigo conforme seu estado e visibilidade:
 * - Estados ativos (`WALKING`, `RUNNING`, `ATTACKING`, `TAKING_DAMAGE`, `DYING`, `OPENING`, `CASTING`): `0` (todo frame, 120 Hz).
 * - `IDLE` dentro do frustum da câmera: `1 / 30` s (30 Hz suave com acumulação exata de `delta`).
 * - `IDLE` fora do frustum ou `DEAD`: `Infinity` (pula atualização).
 */
export function resolveEnemyAnimationStepInterval(
  state: VisualAnimationState,
  inFrustum: boolean,
): number {
  if (state === "DEAD") {
    return Number.POSITIVE_INFINITY;
  }
  if (state === "IDLE") {
    return inFrustum ? IDLE_IN_FRUSTUM_STEP_SEC : Number.POSITIVE_INFINITY;
  }
  return 0;
}

/**
 * Scheduler central de animações da horda com frustum culling e throttle em IDLE.
 * Pré-aloca `Frustum`, `Matrix4`, `Vector3` e `Sphere` para garantir zero alocações no loop de render.
 */
export class EnemyAnimationScheduler {
  private readonly entries = new Map<string, EnemyAnimationEntry>();
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly worldPosition = new THREE.Vector3();
  private readonly boundingSphere = new THREE.Sphere();
  private lastFrameTimestamp = Number.NaN;

  get size(): number {
    return this.entries.size;
  }

  register(params: RegisterEnemyAnimationParams): void {
    const normalizedPhaseSlot = Math.abs(Math.trunc(params.phaseSlot ?? 0)) % PHASE_SLOT_COUNT;
    this.entries.set(params.id, {
      id: params.id,
      rootObject: params.rootObject,
      controller: params.controller,
      accumDelta: 0,
      phaseSlot: normalizedPhaseSlot,
      hasSteppedOnce: false,
    });
  }

  unregister(id: string): void {
    this.entries.delete(id);
  }

  clear(): void {
    this.entries.clear();
    this.lastFrameTimestamp = Number.NaN;
  }

  /**
   * Executa um passo do scheduler para todos os inimigos registrados.
   * Chamadas repetidas com o mesmo `frameTimestamp` no mesmo frame são ignoradas,
   * garantindo execução única por frame mesmo com dezenas de componentes `GltfEnemyModel` montados.
   */
  step(frameTimestamp: number, delta: number, camera?: THREE.Camera | null): number {
    if (Object.is(frameTimestamp, this.lastFrameTimestamp)) {
      return 0;
    }
    this.lastFrameTimestamp = frameTimestamp;

    if (this.entries.size === 0) {
      return 0;
    }

    const safeDelta = Number.isFinite(delta) && delta > 0 ? delta : 0;
    let hasFrustum = false;
    if (camera) {
      camera.updateMatrixWorld();
      this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.projScreenMatrix);
      hasFrustum = true;
    }

    let updatedCount = 0;
    for (const entry of this.entries.values()) {
      if (!entry.controller.isAnimating()) {
        continue;
      }

      const state = entry.controller.getState();
      let inFrustum = true;
      if (state === "IDLE" && hasFrustum) {
        entry.rootObject.getWorldPosition(this.worldPosition);
        this.boundingSphere.center.copy(this.worldPosition);
        this.boundingSphere.radius = ENEMY_FRUSTUM_BOUNDING_RADIUS;
        inFrustum = this.frustum.intersectsSphere(this.boundingSphere);
      }

      const stepInterval = resolveEnemyAnimationStepInterval(state, inFrustum);
      if (!Number.isFinite(stepInterval)) {
        entry.accumDelta = 0;
        continue;
      }

      if (stepInterval <= 0) {
        const totalDelta = entry.accumDelta + safeDelta;
        entry.accumDelta = 0;
        entry.hasSteppedOnce = true;
        entry.controller.update(totalDelta);
        updatedCount += 1;
        continue;
      }

      entry.accumDelta += safeDelta;
      const threshold = entry.hasSteppedOnce
        ? stepInterval
        : entry.phaseSlot === 0
          ? stepInterval
          : (stepInterval * (entry.phaseSlot + 1)) / PHASE_SLOT_COUNT;

      if (entry.accumDelta >= threshold) {
        const stepDelta = entry.accumDelta;
        entry.accumDelta = 0;
        entry.hasSteppedOnce = true;
        entry.controller.update(stepDelta);
        updatedCount += 1;
      }
    }

    return updatedCount;
  }
}

export const sharedEnemyAnimationScheduler = new EnemyAnimationScheduler();
