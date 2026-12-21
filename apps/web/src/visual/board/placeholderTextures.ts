import * as THREE from "three";

export type PlaceholderTextureKind = "loading" | "missing" | "error" | "partial-gap";

export interface PlaceholderTextureStore {
  getTexture(kind: PlaceholderTextureKind, faceLabel: string): THREE.CanvasTexture | null;
  disposeAll(): void;
}

interface PaletteSpec {
  readonly bg: string;
  readonly stripe: string;
  readonly border: string;
  readonly title: string;
  readonly subtitle: string;
  readonly tag: string;
}

const PALETTES: Readonly<Record<PlaceholderTextureKind, PaletteSpec>> = {
  loading: {
    bg: "#1e1b18",
    stripe: "#29241f",
    border: "#7c6544",
    title: "#e6d4b3",
    subtitle: "#b89f78",
    tag: "CARREGANDO TEXTURA...",
  },
  missing: {
    bg: "#1c1816",
    stripe: "#2a221d",
    border: "#9e7438",
    title: "#f0d8a8",
    subtitle: "#c7a46b",
    tag: "SEM REFERENCIA",
  },
  error: {
    bg: "#241414",
    stripe: "#361b1b",
    border: "#b5453d",
    title: "#f4c6c0",
    subtitle: "#e08b82",
    tag: "ERRO DE TEXTURA",
  },
  "partial-gap": {
    bg: "#181513",
    stripe: "#231e1a",
    border: "#6b563a",
    title: "#cbb38a",
    subtitle: "#9e8865",
    tag: "AREA SEM REFERENCIA",
  },
};

function drawPlaceholderBackdrop(
  ctx: CanvasRenderingContext2D,
  size: number,
  palette: PaletteSpec,
): void {
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.strokeStyle = palette.stripe;
  ctx.lineWidth = 18;
  for (let i = -size; i < size * 2; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, size - 40, size - 40);
}

function drawPlaceholderLabel(
  ctx: CanvasRenderingContext2D,
  size: number,
  kind: PlaceholderTextureKind,
  faceLabel: string,
  palette: PaletteSpec,
): void {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (kind !== "partial-gap") {
    ctx.fillStyle = "rgba(14, 11, 9, 0.72)";
    ctx.fillRect(68, size / 2 - 74, size - 136, 148);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(68, size / 2 - 74, size - 136, 148);

    ctx.fillStyle = palette.title;
    ctx.font = "700 54px Georgia, serif";
    ctx.fillText(faceLabel, size / 2, size / 2 - 18);

    ctx.fillStyle = palette.subtitle;
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(palette.tag, size / 2, size / 2 + 34);
    return;
  }

  ctx.fillStyle = palette.subtitle;
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${faceLabel} · ${palette.tag}`, size / 2, size - 48);
}

function buildCanvasTexture(
  kind: PlaceholderTextureKind,
  faceLabel: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const palette = PALETTES[kind];
  drawPlaceholderBackdrop(ctx, size, palette);
  drawPlaceholderLabel(ctx, size, kind, faceLabel, palette);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Cria um armazenamento local de texturas procedurais de estado com `disposeAll()` controlado.
 */
export function createPlaceholderTextureStore(): PlaceholderTextureStore {
  const cache = new Map<string, THREE.CanvasTexture>();

  function getTexture(kind: PlaceholderTextureKind, faceLabel: string): THREE.CanvasTexture | null {
    const key = `${kind}:${faceLabel}`;
    const existing = cache.get(key);
    if (existing) return existing;

    const created = buildCanvasTexture(kind, faceLabel);
    if (created) {
      cache.set(key, created);
    }
    return created;
  }

  function disposeAll(): void {
    for (const texture of cache.values()) {
      texture.dispose();
    }
    cache.clear();
  }

  return {
    getTexture,
    disposeAll,
  };
}
