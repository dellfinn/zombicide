import {
  AdditiveBlending,
  CanvasTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  NormalBlending,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
} from "three";
import { SpriteNodeMaterial } from "three/webgpu";
import { attribute, float, length, max, texture, uv } from "three/tsl";
import type { WorldVec3 } from "../board";
import type { CombatVfxLayerSpec } from "./boardEvents";

export function createProceduralSparkTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 64, 64);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.22, "rgba(255, 232, 185, 0.92)");
  grad.addColorStop(0.55, "rgba(255, 130, 60, 0.35)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralCloudTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 64, 64);
  const lobes: readonly [number, number, number, number][] = [
    [32, 32, 28, 0.85],
    [24, 28, 18, 0.55],
    [40, 30, 17, 0.5],
    [31, 39, 19, 0.5],
  ];
  for (const [cx, cy, r, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(215, 210, 205, ${alpha * 0.42})`);
    grad.addColorStop(1, "rgba(180, 175, 170, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CombatParticleMaterialOptions {
  readonly map: Texture | null;
  readonly additive: boolean;
}

/**
 * Creates a WebGPU/WebGL2-compatible TSL SpriteNodeMaterial for instanced combat particle bursts.
 */
export function createCombatParticleMaterial(
  options: CombatParticleMaterialOptions,
): SpriteNodeMaterial {
  const aOffset = attribute("aOffset", "vec3");
  const aScale = attribute("aScale", "float");
  const aColor = attribute("aColor", "vec3");
  const aAlpha = attribute("aAlpha", "float");

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: options.additive ? AdditiveBlending : NormalBlending,
    toneMapped: !options.additive,
    fog: false,
  });

  material.positionNode = aOffset;
  material.scaleNode = aScale;
  material.maskNode = aAlpha.greaterThan(float(0.004));

  if (options.map) {
    const sampled = texture(options.map, uv());
    material.colorNode = sampled.rgb.mul(aColor);
    material.opacityNode = sampled.a.mul(aAlpha);
  } else {
    const dist = length(uv().sub(0.5)).mul(2.0);
    const radial = max(float(0.0), float(1.0).sub(dist));
    material.colorNode = aColor;
    material.opacityNode = radial.mul(aAlpha);
  }

  return material;
}

interface ParticleStateArrays {
  readonly count: number;
  readonly originX: Float32Array;
  readonly originY: Float32Array;
  readonly originZ: Float32Array;
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly posZ: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly velZ: Float32Array;
  readonly life: Float32Array;
  readonly baseSize: Float32Array;
  readonly colorJitter: Float32Array;
}

export interface CombatBurstLayerHandle {
  readonly mesh: InstancedMesh;
  readonly update: (dt: number) => void;
  readonly dispose: () => void;
}

function nextSeededUnit(state: { seed: number }): number {
  state.seed = (state.seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function evalCubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function sampleParticleDirection(
  layer: CombatVfxLayerSpec,
  rng: { seed: number },
): readonly [number, number, number] {
  const theta = nextSeededUnit(rng) * Math.PI * 2;
  if (layer.emitterShape === "cone") {
    const maxAngle = layer.coneAngle ?? 0.7;
    const phi = nextSeededUnit(rng) * maxAngle;
    const sinPhi = Math.sin(phi);
    return [Math.cos(theta) * sinPhi, Math.cos(phi), Math.sin(theta) * sinPhi];
  }
  const cosPhi = nextSeededUnit(rng) * 2 - 1;
  const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
  return [Math.cos(theta) * sinPhi, cosPhi, Math.sin(theta) * sinPhi];
}

function buildInitialParticleStates(
  layer: CombatVfxLayerSpec,
  origins: readonly WorldVec3[],
  elevationY: number,
): ParticleStateArrays {
  const perOrigin = Math.max(1, layer.count);
  const totalCount = origins.length * perOrigin;
  const state: ParticleStateArrays = {
    count: totalCount,
    originX: new Float32Array(totalCount),
    originY: new Float32Array(totalCount),
    originZ: new Float32Array(totalCount),
    posX: new Float32Array(totalCount),
    posY: new Float32Array(totalCount),
    posZ: new Float32Array(totalCount),
    velX: new Float32Array(totalCount),
    velY: new Float32Array(totalCount),
    velZ: new Float32Array(totalCount),
    life: new Float32Array(totalCount),
    baseSize: new Float32Array(totalCount),
    colorJitter: new Float32Array(totalCount),
  };

  const rng = {
    seed:
      (layer.count * 73856093) ^
      (Math.round(layer.emitterRadius * 1000) * 19349663) ^
      (layer.additive ? 0x517cc1b7 : 0x2f6e2b1),
  };

  let idx = 0;
  for (const origin of origins) {
    const ox = origin[0];
    const oy = origin[1] + elevationY;
    const oz = origin[2];

    for (let j = 0; j < perOrigin; j += 1) {
      const [dx, dy, dz] = sampleParticleDirection(layer, rng);
      const radialFraction = 0.2 + 0.8 * nextSeededUnit(rng);
      const offsetRadius = layer.emitterRadius * radialFraction;
      const speed = layer.speedMin + (layer.speedMax - layer.speedMin) * nextSeededUnit(rng);

      state.originX[idx] = ox;
      state.originY[idx] = oy;
      state.originZ[idx] = oz;
      state.posX[idx] = ox + dx * offsetRadius;
      state.posY[idx] = oy + (layer.emitterShape === "cone" ? 0 : dy * offsetRadius);
      state.posZ[idx] = oz + dz * offsetRadius;
      state.velX[idx] = dx * speed;
      state.velY[idx] = dy * speed;
      state.velZ[idx] = dz * speed;
      state.life[idx] = Math.max(
        0.05,
        layer.lifeMin + (layer.lifeMax - layer.lifeMin) * nextSeededUnit(rng),
      );
      state.baseSize[idx] = layer.sizeMin + (layer.sizeMax - layer.sizeMin) * nextSeededUnit(rng);
      state.colorJitter[idx] = nextSeededUnit(rng) * 0.1;
      idx += 1;
    }
  }

  return state;
}

/**
 * Builds a single GPU-instanced SpriteNodeMaterial burst layer covering all active burst origins.
 */
export function buildCombatBurstLayer(params: {
  readonly layer: CombatVfxLayerSpec;
  readonly origins: readonly WorldVec3[];
  readonly elevationY: number;
  readonly material: SpriteNodeMaterial;
  readonly name: string;
}): CombatBurstLayerHandle {
  const { layer, origins, elevationY, material, name } = params;
  const particles = buildInitialParticleStates(layer, origins, elevationY);
  const count = particles.count;

  const offsets = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const alphas = new Float32Array(count);

  const geometry = new PlaneGeometry(1, 1);
  const offsetAttr = new InstancedBufferAttribute(offsets, 3);
  const scaleAttr = new InstancedBufferAttribute(scales, 1);
  const colorAttr = new InstancedBufferAttribute(colors, 3);
  const alphaAttr = new InstancedBufferAttribute(alphas, 1);

  offsetAttr.setUsage(DynamicDrawUsage);
  scaleAttr.setUsage(DynamicDrawUsage);
  colorAttr.setUsage(DynamicDrawUsage);
  alphaAttr.setUsage(DynamicDrawUsage);

  geometry.setAttribute("aOffset", offsetAttr);
  geometry.setAttribute("aScale", scaleAttr);
  geometry.setAttribute("aColor", colorAttr);
  geometry.setAttribute("aAlpha", alphaAttr);

  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = layer.additive ? 24 : 20;
  mesh.raycast = () => {};

  const [sr, sg, sb] = layer.colorStart;
  const [er, eg, eb] = layer.colorEnd;
  const orbitSpeed = layer.orbitSpeed ?? 0;
  const gravityY = layer.gravityY;
  let elapsed = 0;

  const writeFrame = (dt: number) => {
    elapsed += dt;
    for (let i = 0; i < count; i += 1) {
      const life = particles.life[i];
      const norm = elapsed / life;
      const i3 = i * 3;

      if (norm >= 1) {
        scales[i] = 0;
        alphas[i] = 0;
        continue;
      }

      if (dt > 0) {
        const speedFactor = evalCubicBezier(1.0, 0.65, 0.3, 0.08, norm);
        particles.velY[i] += gravityY * dt;
        particles.posX[i] += particles.velX[i] * speedFactor * dt;
        particles.posY[i] += particles.velY[i] * speedFactor * dt;
        particles.posZ[i] += particles.velZ[i] * speedFactor * dt;

        if (orbitSpeed !== 0) {
          const rx = particles.posX[i] - particles.originX[i];
          const rz = particles.posZ[i] - particles.originZ[i];
          const angle = orbitSpeed * dt;
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          particles.posX[i] = particles.originX[i] + rx * c - rz * s;
          particles.posZ[i] = particles.originZ[i] + rx * s + rz * c;
        }
      }

      offsets[i3] = particles.posX[i];
      offsets[i3 + 1] = particles.posY[i];
      offsets[i3 + 2] = particles.posZ[i];

      const sizeScale = layer.additive
        ? evalCubicBezier(1.0, 0.72, 0.32, 0.05, norm)
        : evalCubicBezier(0.55, 1.05, 1.28, 1.45, norm);
      scales[i] = particles.baseSize[i] * sizeScale;

      const mixT = Math.min(1, norm + particles.colorJitter[i] * (1 - norm));
      colors[i3] = sr + (er - sr) * mixT;
      colors[i3 + 1] = sg + (eg - sg) * mixT;
      colors[i3 + 2] = sb + (eb - sb) * mixT;

      const alphaFactor =
        norm <= 0.35 ? 1.0 - (norm / 0.35) * 0.15 : 0.85 * (1.0 - (norm - 0.35) / 0.65);
      alphas[i] = Math.max(0, layer.alphaStart * alphaFactor);
    }

    offsetAttr.needsUpdate = true;
    scaleAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  };

  writeFrame(0);

  return {
    mesh,
    update: writeFrame,
    dispose: () => {
      geometry.dispose();
      mesh.dispose();
    },
  };
}
