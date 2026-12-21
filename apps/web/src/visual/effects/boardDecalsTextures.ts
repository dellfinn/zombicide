import * as THREE from "three";
import { drawCrackBranch } from "./boardDecalsCracks";
import { fnv1a32, type BoardDecalKind } from "./boardDecalsLayout";

const ALL_DECAL_KINDS: readonly BoardDecalKind[] = [
  "blood_stain",
  "soot_scorch",
  "moss_patch",
  "stone_crack",
];

interface CachedDecalTexture {
  readonly texture: THREE.CanvasTexture;
  refCount: number;
}

const decalTextureCache = new Map<BoardDecalKind, CachedDecalTexture>();

function unitHash(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000;
}

function drawOrganicRadialBlot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  innerColor: string,
  midColor: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.scale(1, ry / Math.max(rx, 0.001));
  const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.58, midColor);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBloodStain(ctx: CanvasRenderingContext2D, center: number): void {
  const seed = 701;
  for (let i = 0; i < 9; i++) {
    const ang = unitHash(`b:a:${i}`, seed) * Math.PI * 2;
    const dist = unitHash(`b:d:${i}`, seed) * 26;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      28 + unitHash(`b:rx:${i}`, seed) * 34,
      22 + unitHash(`b:ry:${i}`, seed) * 28,
      unitHash(`b:r:${i}`, seed) * Math.PI,
      "rgba(48, 8, 9, 0.88)",
      "rgba(78, 14, 15, 0.48)",
    );
  }
  drawOrganicRadialBlot(
    ctx,
    center - 5,
    center + 4,
    36,
    28,
    0.4,
    "rgba(28, 4, 5, 0.85)",
    "rgba(46, 7, 8, 0.35)",
  );
  for (let i = 0; i < 24; i++) {
    const ang = unitHash(`bd:a:${i}`, seed) * Math.PI * 2;
    const dist = 36 + unitHash(`bd:d:${i}`, seed) * 62;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      3.5 + unitHash(`bd:rx:${i}`, seed) * 11,
      2.5 + unitHash(`bd:ry:${i}`, seed) * 7,
      ang,
      "rgba(58, 10, 11, 0.78)",
      "rgba(82, 16, 16, 0.25)",
    );
  }
}

function drawSootScorch(ctx: CanvasRenderingContext2D, center: number): void {
  const seed = 809;
  drawOrganicRadialBlot(
    ctx,
    center,
    center,
    104,
    96,
    0.3,
    "rgba(22, 18, 16, 0.65)",
    "rgba(34, 28, 24, 0.24)",
  );
  for (let i = 0; i < 12; i++) {
    const ang = unitHash(`s:a:${i}`, seed) * Math.PI * 2;
    const dist = unitHash(`s:d:${i}`, seed) * 34;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      24 + unitHash(`s:rx:${i}`, seed) * 42,
      18 + unitHash(`s:ry:${i}`, seed) * 32,
      unitHash(`s:r:${i}`, seed) * Math.PI,
      "rgba(10, 9, 9, 0.78)",
      "rgba(24, 20, 18, 0.32)",
    );
  }
  for (let i = 0; i < 36; i++) {
    const ang = unitHash(`sp:a:${i}`, seed) * Math.PI * 2;
    const dist = 16 + unitHash(`sp:d:${i}`, seed) * 78;
    const r = 1.5 + unitHash(`sp:r:${i}`, seed) * 4.5;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      r,
      r * 0.85,
      0,
      "rgba(15, 13, 12, 0.6)",
      "rgba(28, 24, 21, 0.15)",
    );
  }
}

function drawMossPatch(ctx: CanvasRenderingContext2D, center: number): void {
  const seed = 919;
  for (let i = 0; i < 16; i++) {
    const ang = unitHash(`m:a:${i}`, seed) * Math.PI * 2;
    const dist = unitHash(`m:d:${i}`, seed) * 52;
    const darkTone = i % 2 === 0;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      18 + unitHash(`m:rx:${i}`, seed) * 34,
      14 + unitHash(`m:ry:${i}`, seed) * 28,
      unitHash(`m:r:${i}`, seed) * Math.PI,
      darkTone ? "rgba(26, 40, 24, 0.78)" : "rgba(38, 56, 32, 0.72)",
      darkTone ? "rgba(20, 30, 19, 0.28)" : "rgba(31, 45, 26, 0.24)",
    );
  }
  for (let i = 0; i < 48; i++) {
    const ang = unitHash(`mg:a:${i}`, seed) * Math.PI * 2;
    const dist = unitHash(`mg:d:${i}`, seed) * 80;
    const r = 2 + unitHash(`mg:r:${i}`, seed) * 6.5;
    drawOrganicRadialBlot(
      ctx,
      center + Math.cos(ang) * dist,
      center + Math.sin(ang) * dist,
      r,
      r * 0.8,
      ang,
      "rgba(46, 64, 38, 0.58)",
      "rgba(26, 38, 22, 0.14)",
    );
  }
}

function drawStoneCrack(ctx: CanvasRenderingContext2D, center: number, size: number): void {
  const seed = 1031;
  drawOrganicRadialBlot(
    ctx,
    center,
    center,
    68,
    58,
    0.5,
    "rgba(12, 13, 16, 0.34)",
    "rgba(18, 20, 24, 0.10)",
  );
  const primaryArms = 5;
  for (let i = 0; i < primaryArms; i++) {
    const baseAngle = (i / primaryArms) * Math.PI * 2 + (unitHash(`c:a:${i}`, seed) - 0.5) * 0.45;
    const armLen = 58 + unitHash(`c:len:${i}`, seed) * 38;
    drawCrackBranch({
      ctx,
      center,
      size,
      seed,
      startX: center,
      startY: center,
      angle: baseAngle,
      length: armLen,
      width: 2.8,
      depth: 1,
      branchKey: `arm:${i}`,
    });
  }
}

function buildDecalCanvasTexture(kind: BoardDecalKind): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  const center = size * 0.5;
  if (kind === "blood_stain") drawBloodStain(ctx, center);
  else if (kind === "soot_scorch") drawSootScorch(ctx, center);
  else if (kind === "moss_patch") drawMossPatch(ctx, center);
  else drawStoneCrack(ctx, center, size);

  ctx.globalCompositeOperation = "destination-in";
  const maskGrad = ctx.createRadialGradient(
    center,
    center,
    size * 0.24,
    center,
    center,
    size * 0.49,
  );
  maskGrad.addColorStop(0, "rgba(255, 255, 255, 1)");
  maskGrad.addColorStop(0.72, "rgba(255, 255, 255, 0.85)");
  maskGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function acquireDecalTextures(): Partial<Record<BoardDecalKind, THREE.CanvasTexture>> {
  const result: Partial<Record<BoardDecalKind, THREE.CanvasTexture>> = {};
  for (const kind of ALL_DECAL_KINDS) {
    const existing = decalTextureCache.get(kind);
    if (existing) {
      existing.refCount += 1;
      result[kind] = existing.texture;
      continue;
    }
    const created = buildDecalCanvasTexture(kind);
    if (created) {
      decalTextureCache.set(kind, { texture: created, refCount: 1 });
      result[kind] = created;
    }
  }
  return result;
}

export function releaseDecalTextures(): void {
  for (const kind of ALL_DECAL_KINDS) {
    const entry = decalTextureCache.get(kind);
    if (!entry) continue;
    entry.refCount -= 1;
    if (entry.refCount <= 0) {
      entry.texture.dispose();
      decalTextureCache.delete(kind);
    }
  }
}
