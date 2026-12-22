import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import type { VisualAnimationState } from "../../animations/types.ts";
import {
  EnemyAnimationScheduler,
  IDLE_IN_FRUSTUM_STEP_SEC,
  resolveEnemyAnimationStepInterval,
  type SchedulableEnemyController,
} from "../enemyAnimationScheduler.ts";

class StubEnemyController implements SchedulableEnemyController {
  public state: VisualAnimationState;
  public animating = true;
  public readonly updateDeltas: number[] = [];

  constructor(initialState: VisualAnimationState = "IDLE") {
    this.state = initialState;
  }

  getState(): VisualAnimationState {
    return this.state;
  }

  isAnimating(): boolean {
    return this.animating;
  }

  update(deltaSec: number): void {
    this.updateDeltas.push(deltaSec);
  }
}

function createTestCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100);
  camera.position.set(0, 10, 15);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}

describe("visual/enemies/enemyAnimationScheduler", () => {
  it("resolveEnemyAnimationStepInterval retorna 0 para estados ativos, 1/30 para IDLE visível e Infinity para IDLE oculto ou DEAD", () => {
    const activeStates: readonly VisualAnimationState[] = [
      "WALKING",
      "RUNNING",
      "ATTACKING",
      "TAKING_DAMAGE",
      "DYING",
      "OPENING",
      "CASTING",
    ];

    for (const state of activeStates) {
      assert.equal(resolveEnemyAnimationStepInterval(state, true), 0);
      assert.equal(resolveEnemyAnimationStepInterval(state, false), 0);
    }

    assert.equal(resolveEnemyAnimationStepInterval("IDLE", true), IDLE_IN_FRUSTUM_STEP_SEC);
    assert.equal(resolveEnemyAnimationStepInterval("IDLE", false), Number.POSITIVE_INFINITY);
    assert.equal(resolveEnemyAnimationStepInterval("DEAD", true), Number.POSITIVE_INFINITY);
    assert.equal(resolveEnemyAnimationStepInterval("DEAD", false), Number.POSITIVE_INFINITY);
  });

  it("faz frustum culling em inimigos IDLE fora da câmera e retoma ao voltar para o frustum", () => {
    const scheduler = new EnemyAnimationScheduler();
    const camera = createTestCamera();

    const visibleRoot = new THREE.Object3D();
    visibleRoot.position.set(0, 0, 0);
    visibleRoot.updateMatrixWorld(true);
    const visibleController = new StubEnemyController("IDLE");

    const hiddenRoot = new THREE.Object3D();
    hiddenRoot.position.set(0, 0, 200); // Atrás da câmera, fora do frustum
    hiddenRoot.updateMatrixWorld(true);
    const hiddenController = new StubEnemyController("IDLE");

    scheduler.register({
      id: "z-visible",
      rootObject: visibleRoot,
      controller: visibleController,
      phaseSlot: 0,
    });
    scheduler.register({
      id: "z-hidden",
      rootObject: hiddenRoot,
      controller: hiddenController,
      phaseSlot: 0,
    });

    // 4 frames a 120 FPS = 1/30 s total
    const dt = 1 / 120;
    for (let i = 1; i <= 4; i += 1) {
      scheduler.step(i * dt, dt, camera);
    }

    assert.equal(visibleController.updateDeltas.length, 1);
    assert.equal(hiddenController.updateDeltas.length, 0);

    // Move o inimigo oculto de volta para dentro do frustum
    hiddenRoot.position.set(1, 0, 0);
    hiddenRoot.updateMatrixWorld(true);

    for (let i = 5; i <= 8; i += 1) {
      scheduler.step(i * dt, dt, camera);
    }

    assert.equal(hiddenController.updateDeltas.length, 1);
    assert.ok(Math.abs(hiddenController.updateDeltas[0] - 4 * dt) < 1e-9);
  });

  it("aplica throttle de 30 Hz em IDLE dentro do frustum preservando acumulação exata de delta", () => {
    const scheduler = new EnemyAnimationScheduler();
    const camera = createTestCamera();
    const root = new THREE.Object3D();
    root.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const controller = new StubEnemyController("IDLE");

    scheduler.register({
      id: "z-idle",
      rootObject: root,
      controller,
      phaseSlot: 0,
    });

    // 12 frames a 120 FPS = 0.1 s total -> deve disparar exatamente 3 atualizações (a cada 4 frames)
    const dt = 1 / 120;
    for (let i = 1; i <= 12; i += 1) {
      scheduler.step(i * dt, dt, camera);
    }

    assert.equal(controller.updateDeltas.length, 3);
    const totalAccumulated = controller.updateDeltas.reduce((acc, v) => acc + v, 0);
    assert.ok(Math.abs(totalAccumulated - 12 * dt) < 1e-9);
  });

  it("atualiza estados ativos (ATTACKING, WALKING) imediatamente todo frame mesmo a 120 Hz", () => {
    const scheduler = new EnemyAnimationScheduler();
    const camera = createTestCamera();

    const attackerRoot = new THREE.Object3D();
    attackerRoot.position.set(0, 0, 0);
    attackerRoot.updateMatrixWorld(true);
    const attacker = new StubEnemyController("ATTACKING");

    const walkerRoot = new THREE.Object3D();
    walkerRoot.position.set(0, 0, 200); // Mesmo fora do frustum, WALKING continua fluido
    walkerRoot.updateMatrixWorld(true);
    const walker = new StubEnemyController("WALKING");

    const deadRoot = new THREE.Object3D();
    deadRoot.position.set(0, 0, 0);
    deadRoot.updateMatrixWorld(true);
    const dead = new StubEnemyController("DEAD");

    scheduler.register({ id: "z-atk", rootObject: attackerRoot, controller: attacker });
    scheduler.register({ id: "z-walk", rootObject: walkerRoot, controller: walker });
    scheduler.register({ id: "z-dead", rootObject: deadRoot, controller: dead });

    const dt = 1 / 120;
    for (let i = 1; i <= 5; i += 1) {
      scheduler.step(i * dt, dt, camera);
    }

    assert.equal(attacker.updateDeltas.length, 5);
    assert.equal(walker.updateDeltas.length, 5);
    assert.equal(dead.updateDeltas.length, 0);
  });

  it("executa exatamente uma vez por frame mesmo quando chamado por múltiplos inimigos com mesmo timestamp", () => {
    const scheduler = new EnemyAnimationScheduler();
    const camera = createTestCamera();
    const controllers: StubEnemyController[] = [];

    for (let idx = 0; idx < 10; idx += 1) {
      const root = new THREE.Object3D();
      root.position.set(idx * 0.2, 0, 0);
      root.updateMatrixWorld(true);
      const ctrl = new StubEnemyController("WALKING");
      controllers.push(ctrl);
      scheduler.register({
        id: `z-${idx}`,
        rootObject: root,
        controller: ctrl,
        phaseSlot: idx,
      });
    }

    assert.equal(scheduler.size, 10);

    // Simula 10 componentes GltfEnemyModel chamando scheduler.step no mesmo frame (elapsedTime = 1.5)
    const dt = 1 / 120;
    let totalUpdated = 0;
    for (let call = 0; call < 10; call += 1) {
      totalUpdated += scheduler.step(1.5, dt, camera);
    }

    assert.equal(totalUpdated, 10);
    for (const ctrl of controllers) {
      assert.equal(ctrl.updateDeltas.length, 1);
    }

    scheduler.unregister("z-0");
    assert.equal(scheduler.size, 9);
  });
});
