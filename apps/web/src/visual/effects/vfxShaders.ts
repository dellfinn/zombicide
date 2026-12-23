import {
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  NormalBlending,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from "three";
import { MeshBasicNodeMaterial, SpriteNodeMaterial } from "three/webgpu";
import {
  abs,
  attribute,
  clamp,
  float,
  length,
  max,
  mix,
  pow,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
} from "three/tsl";
import type { VfxPoolChannel } from "./vfxCatalog.ts";

export type VfxTextureKind = "spark" | "blood" | "smoke" | "slash" | "ring";

const textureCache = new Map<VfxTextureKind, CanvasTexture | null>();

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  return { canvas, ctx };
}

function finishTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSparkTexture(): CanvasTexture | null {
  const made = makeCanvas(64);
  if (!made) return null;
  const { canvas, ctx } = made;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.2, "rgba(255, 240, 200, 0.96)");
  grad.addColorStop(0.5, "rgba(255, 160, 80, 0.42)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  return finishTexture(canvas);
}

function buildBloodTexture(): CanvasTexture | null {
  const made = makeCanvas(64);
  if (!made) return null;
  const { canvas, ctx } = made;
  const blobs: readonly [number, number, number, number][] = [
    [32, 32, 17, 0.96],
    [22, 26, 9, 0.88],
    [43, 35, 8, 0.82],
    [35, 20, 6, 0.78],
    [25, 42, 7, 0.74],
    [45, 23, 4.5, 0.68],
    [16, 36, 4, 0.65],
  ];
  for (const [cx, cy, r, alpha] of blobs) {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.7, `rgba(215, 190, 190, ${alpha * 0.82})`);
    grad.addColorStop(1, "rgba(140, 110, 110, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTexture(canvas);
}

function buildSmokeTexture(): CanvasTexture | null {
  const made = makeCanvas(64);
  if (!made) return null;
  const { canvas, ctx } = made;
  const lobes: readonly [number, number, number, number][] = [
    [32, 32, 26, 0.78],
    [23, 28, 18, 0.55],
    [41, 30, 17, 0.52],
    [31, 40, 18, 0.48],
    [29, 22, 15, 0.44],
  ];
  for (const [cx, cy, r, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(215, 210, 205, ${alpha * 0.42})`);
    grad.addColorStop(1, "rgba(180, 175, 170, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  return finishTexture(canvas);
}

function buildSlashTexture(): CanvasTexture | null {
  const made = makeCanvas(128);
  if (!made) return null;
  const { canvas, ctx } = made;
  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 4; i += 1) {
    const alpha = 0.25 + i * 0.22;
    const lw = 18 - i * 3.5;
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 8, 44 - i * 2, Math.PI * 1.12, Math.PI * 1.88, false);
    ctx.stroke();
  }
  ctx.restore();
  return finishTexture(canvas);
}

function buildRingTexture(): CanvasTexture | null {
  const made = makeCanvas(128);
  if (!made) return null;
  const { canvas, ctx } = made;
  const grad = ctx.createRadialGradient(64, 64, 34, 64, 64, 60);
  grad.addColorStop(0, "rgba(255, 255, 255, 0)");
  grad.addColorStop(0.58, "rgba(255, 255, 255, 0.25)");
  grad.addColorStop(0.78, "rgba(255, 255, 255, 0.96)");
  grad.addColorStop(0.9, "rgba(255, 240, 210, 0.5)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finishTexture(canvas);
}

export function getSharedVfxTexture(kind: VfxTextureKind): CanvasTexture | null {
  if (textureCache.has(kind)) {
    return textureCache.get(kind) ?? null;
  }
  let built: CanvasTexture | null;
  switch (kind) {
    case "spark":
      built = buildSparkTexture();
      break;
    case "blood":
      built = buildBloodTexture();
      break;
    case "smoke":
      built = buildSmokeTexture();
      break;
    case "slash":
      built = buildSlashTexture();
      break;
    case "ring":
      built = buildRingTexture();
      break;
  }
  textureCache.set(kind, built);
  return built;
}

export function createPoolSpriteMaterial(channel: VfxPoolChannel): SpriteNodeMaterial {
  const additive = channel === "spark_add" || channel === "arcane_add";
  const texKind: VfxTextureKind =
    channel === "blood_norm" ? "blood" : channel === "smoke_norm" ? "smoke" : "spark";
  const map: Texture | null = getSharedVfxTexture(texKind);

  const aOffset = attribute("aOffset", "vec3");
  const aScale = attribute("aScale", "float");
  const aColor = attribute("aColor", "vec3");
  const aAlpha = attribute("aAlpha", "float");

  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    toneMapped: !additive,
    fog: false,
  });

  material.positionNode = aOffset;
  material.scaleNode = aScale;
  material.maskNode = aAlpha.greaterThan(float(0.004));

  if (map) {
    const sampled = texture(map, uv());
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

export interface VfxSignatureMaterialHandles {
  readonly material: MeshBasicNodeMaterial;
  readonly uProgress: { value: number };
  readonly uOpacity: { value: number };
  readonly uPrimary: { value: Vector3 };
  readonly uSecondary: { value: Vector3 };
}

/**
 * TSL material for sweeping sword/axe/dagger crescent slashes with razor leading edge.
 */
export function createVfxSlashMaterial(): VfxSignatureMaterialHandles {
  const uProgress = uniform(0);
  const uOpacity = uniform(1);
  const uPrimary = uniform(new Vector3(2.2, 2.0, 1.7));
  const uSecondary = uniform(new Vector3(1.8, 0.3, 0.14));

  const p = uv();
  // Sweep along uv.x from 0 to 1, thickness centered at uv.y = 0.5
  const sweepDist = uProgress.mul(1.35).sub(p.x);
  const leadMask = smoothstep(-0.08, 0.04, sweepDist);
  const tailMask = float(1.0).sub(smoothstep(0.12, 0.68, sweepDist));
  const radialBand = float(1.0).sub(abs(p.y.sub(0.5)).mul(2.0));
  const edgeSharp = pow(clamp(radialBand, 0.0, 1.0), 1.8);
  const razorCore = pow(clamp(radialBand, 0.0, 1.0), 6.0);

  const shapeAlpha = leadMask.mul(tailMask).mul(edgeSharp).mul(uOpacity);
  const col = mix(uSecondary, uPrimary, razorCore);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = col.mul(shapeAlpha);
  material.opacityNode = clamp(shapeAlpha, 0.0, 1.0);

  return { material, uProgress, uOpacity, uPrimary, uSecondary };
}

/**
 * TSL material for expanding ground shockwave rings (hammer, abomination, repulse, explosion).
 */
export function createVfxShockwaveMaterial(): VfxSignatureMaterialHandles {
  const uProgress = uniform(0);
  const uOpacity = uniform(1);
  const uPrimary = uniform(new Vector3(2.3, 1.6, 0.7));
  const uSecondary = uniform(new Vector3(1.0, 0.5, 0.2));

  const dist = length(uv().sub(0.5)).mul(2.0);
  const radius = mix(float(0.14), float(0.95), uProgress);
  const width = mix(float(0.18), float(0.05), uProgress);
  const ringDelta = abs(dist.sub(radius));
  const ringMask = float(1.0).sub(smoothstep(float(0.0), width, ringDelta));
  const coreMask = pow(ringMask, 3.0);
  const outerClip = float(1.0).sub(smoothstep(0.92, 1.0, dist));

  const alpha = ringMask.mul(outerClip).mul(uOpacity);
  const col = mix(uSecondary, uPrimary, coreMask);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = col.mul(alpha);
  material.opacityNode = clamp(alpha, 0.0, 1.0);

  return { material, uProgress, uOpacity, uPrimary, uSecondary };
}

/**
 * TSL material for vertical rising energy/fire/healing/necrotic/level-up pillars.
 */
export function createVfxPillarMaterial(): VfxSignatureMaterialHandles {
  const uProgress = uniform(0);
  const uOpacity = uniform(1);
  const uPrimary = uniform(new Vector3(2.8, 1.8, 0.5));
  const uSecondary = uniform(new Vector3(1.5, 0.35, 0.12));

  const p = uv();
  const verticalFade = smoothstep(0.0, 0.16, p.y).mul(float(1.0).sub(smoothstep(0.58, 1.0, p.y)));
  const waveA = sin(p.x.mul(18.8495).add(p.y.mul(8.0)).sub(uProgress.mul(14.0))).mul(0.5).add(0.5);
  const waveB = sin(p.x.mul(31.4159).sub(p.y.mul(12.0)).add(uProgress.mul(10.0))).mul(0.5).add(0.5);
  const energy = clamp(waveA.mul(0.6).add(waveB.mul(0.4)), 0.0, 1.0);

  const alpha = verticalFade.mul(float(0.35).add(energy.mul(0.65))).mul(uOpacity);
  const col = mix(uSecondary, uPrimary, pow(energy, 2.0));

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = col.mul(alpha);
  material.opacityNode = clamp(alpha, 0.0, 1.0);

  return { material, uProgress, uOpacity, uPrimary, uSecondary };
}

/**
 * TSL material for HDR projectiles, lightning bolts, and shield domes.
 */
export function createVfxGlowMaterial(): VfxSignatureMaterialHandles {
  const uProgress = uniform(0);
  const uOpacity = uniform(1);
  const uPrimary = uniform(new Vector3(2.5, 2.2, 1.4));
  const uSecondary = uniform(new Vector3(1.5, 0.6, 0.2));

  const pulse = sin(uProgress.mul(24.0)).mul(0.15).add(0.85);
  const col = mix(uSecondary, uPrimary, pulse);

  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    fog: false,
  });
  material.colorNode = col.mul(uOpacity);
  material.opacityNode = clamp(uOpacity, 0.0, 1.0);

  return { material, uProgress, uOpacity, uPrimary, uSecondary };
}
