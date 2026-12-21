import * as THREE from "three";
import {
  BatchedRenderer,
  Bezier,
  ColorOverLife,
  ColorRange,
  ConeEmitter,
  ConstantValue,
  Gradient,
  IntervalValue,
  Noise,
  ParticleSystem,
  PiecewiseBezier,
  RandomColor,
  RenderMode,
  RotationOverLife,
  SizeOverLife,
  Vector3 as QuarksVector3,
  Vector4 as QuarksVector4,
} from "three.quarks";
import type { OutskirtsTorchLight } from "./outskirtsLayout";
import { OUTSKIRTS_GROUND_Y } from "./outskirtsMaterials";

export interface QuarksVfxBundle {
  readonly batchRenderer: BatchedRenderer;
  readonly emittersGroup: THREE.Group;
  readonly systems: ParticleSystem[];
  readonly smokeMaterial: THREE.MeshBasicMaterial;
  readonly emberMaterial: THREE.MeshBasicMaterial;
  readonly smokeTexture: THREE.CanvasTexture;
  readonly emberTexture: THREE.CanvasTexture;
}

function createSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.5, 0.5, 0.44, 0.65],
      [0.39, 0.45, 0.3, 0.45],
      [0.62, 0.47, 0.29, 0.42],
      [0.5, 0.38, 0.28, 0.38],
      [0.48, 0.61, 0.27, 0.36],
    ];
    for (const [cx, cy, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(
        cx * size,
        cy * size,
        0,
        cx * size,
        cy * size,
        r * size,
      );
      grad.addColorStop(0.0, `rgba(210, 218, 228, ${alpha})`);
      grad.addColorStop(0.45, `rgba(170, 180, 195, ${alpha * 0.55})`);
      grad.addColorStop(1.0, "rgba(120, 130, 145, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createEmberTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, "rgba(255, 250, 225, 1.0)");
    grad.addColorStop(0.28, "rgba(255, 185, 78, 0.92)");
    grad.addColorStop(0.62, "rgba(235, 92, 22, 0.38)");
    grad.addColorStop(1.0, "rgba(180, 40, 8, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createSmokeBehaviors() {
  return [
    new SizeOverLife(new PiecewiseBezier([[new Bezier(0.65, 1.35, 2.05, 2.55), 0]])),
    new ColorOverLife(
      new Gradient(
        [
          [new QuarksVector3(0.15, 0.17, 0.2), 0],
          [new QuarksVector3(0.08, 0.1, 0.13), 1],
        ],
        [
          [0.0, 0.0],
          [0.85, 0.18],
          [0.52, 0.65],
          [0.0, 1.0],
        ],
      ),
    ),
    new Noise(
      new ConstantValue(0.36),
      new ConstantValue(0.28),
      new ConstantValue(0.42),
      new ConstantValue(0.18),
    ),
    new RotationOverLife(new IntervalValue(-0.35, 0.35)),
  ];
}

function createSmokeSystem(
  light: OutskirtsTorchLight,
  isBrazier: boolean,
  smokeMaterial: THREE.MeshBasicMaterial,
): ParticleSystem {
  const sys = new ParticleSystem({
    duration: 4.0,
    looping: true,
    prewarm: true,
    worldSpace: true,
    startLife: new IntervalValue(2.4, 3.8),
    startSpeed: new IntervalValue(0.42, 0.72),
    startSize: new IntervalValue(isBrazier ? 0.3 : 0.2, isBrazier ? 0.48 : 0.34),
    startRotation: new IntervalValue(0, Math.PI * 2),
    startColor: new RandomColor(
      new QuarksVector4(0.1, 0.12, 0.15, 0.3),
      new QuarksVector4(0.17, 0.19, 0.23, 0.42),
    ),
    emissionOverTime: new ConstantValue(isBrazier ? 6.5 : 4.5),
    shape: new ConeEmitter({ radius: isBrazier ? 0.16 : 0.08, angle: 0.28, thickness: 1 }),
    material: smokeMaterial,
    renderMode: RenderMode.BillBoard,
    renderOrder: 14,
    behaviors: createSmokeBehaviors(),
  });
  sys.emitter.name = `smoke-${light.id}`;
  sys.emitter.position.set(
    light.position[0],
    light.position[1] + OUTSKIRTS_GROUND_Y + 0.08,
    light.position[2],
  );
  sys.emitter.rotation.x = -Math.PI / 2;
  return sys;
}

function createEmberBehaviors() {
  return [
    new SizeOverLife(new PiecewiseBezier([[new Bezier(1.0, 0.88, 0.52, 0.0), 0]])),
    new ColorOverLife(
      new Gradient(
        [
          [new QuarksVector3(2.25, 1.25, 0.35), 0.0],
          [new QuarksVector3(1.65, 0.44, 0.09), 0.68],
          [new QuarksVector3(0.48, 0.12, 0.04), 1.0],
        ],
        [
          [0.0, 0.0],
          [1.0, 0.12],
          [0.85, 0.72],
          [0.0, 1.0],
        ],
      ),
    ),
    new Noise(
      new ConstantValue(0.75),
      new ConstantValue(0.45),
      new ConstantValue(0.62),
      new ConstantValue(0.0),
    ),
  ];
}

function createEmberSystem(
  light: OutskirtsTorchLight,
  isBrazier: boolean,
  emberMaterial: THREE.MeshBasicMaterial,
): ParticleSystem {
  const sys = new ParticleSystem({
    duration: 3.0,
    looping: true,
    prewarm: true,
    worldSpace: true,
    startLife: new IntervalValue(1.4, 2.7),
    startSpeed: new IntervalValue(0.62, 1.32),
    startSize: new IntervalValue(0.045, 0.095),
    startColor: new ColorRange(
      new QuarksVector4(1.85, 0.7, 0.18, 1.0),
      new QuarksVector4(2.45, 1.35, 0.38, 1.0),
    ),
    emissionOverTime: new ConstantValue(isBrazier ? 8.5 : 5.5),
    shape: new ConeEmitter({ radius: isBrazier ? 0.14 : 0.06, angle: 0.42, thickness: 1 }),
    material: emberMaterial,
    renderMode: RenderMode.BillBoard,
    renderOrder: 15,
    behaviors: createEmberBehaviors(),
  });
  sys.emitter.name = `embers-${light.id}`;
  sys.emitter.position.set(
    light.position[0],
    light.position[1] + OUTSKIRTS_GROUND_Y + 0.04,
    light.position[2],
  );
  sys.emitter.rotation.x = -Math.PI / 2;
  return sys;
}

export function buildOutskirtsQuarksBundle(
  lights: readonly OutskirtsTorchLight[],
): QuarksVfxBundle {
  const batchRenderer = new BatchedRenderer();
  batchRenderer.name = "outskirts-quarks-batch";
  const emittersGroup = new THREE.Group();
  emittersGroup.name = "outskirts-quarks-emitters";

  const smokeTexture = createSmokeTexture();
  const emberTexture = createEmberTexture();
  const smokeMaterial = new THREE.MeshBasicMaterial({
    map: smokeTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const emberMaterial = new THREE.MeshBasicMaterial({
    map: emberTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const systems: ParticleSystem[] = [];
  for (const light of lights) {
    const isBrazier = light.id.includes("brazier");
    const smokeSystem = createSmokeSystem(light, isBrazier, smokeMaterial);
    const emberSystem = createEmberSystem(light, isBrazier, emberMaterial);
    emittersGroup.add(smokeSystem.emitter, emberSystem.emitter);
    batchRenderer.addSystem(smokeSystem);
    batchRenderer.addSystem(emberSystem);
    systems.push(smokeSystem, emberSystem);
  }
  return {
    batchRenderer,
    emittersGroup,
    systems,
    smokeMaterial,
    emberMaterial,
    smokeTexture,
    emberTexture,
  };
}
