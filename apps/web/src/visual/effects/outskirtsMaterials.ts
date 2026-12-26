import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { clamp, color, float, mix, positionWorld, pow, texture, vec3 } from "three/tsl";

export const OUTSKIRTS_GROUND_Y = -0.165;

export type OutskirtsSurfacePattern =
  | "stone"
  | "stone_moss"
  | "stone_slab"
  | "stone_slab_moss"
  | "wood"
  | "bark"
  | "plaster"
  | "roof"
  | "metal"
  | "none";

export interface OutskirtsMaterialTheme {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly bumpScale: number;
  readonly normalScale: number;
  readonly grainPattern: "stone" | "wood" | "plaster" | "metal" | "none";
  readonly surfacePattern: OutskirtsSurfacePattern;
  readonly uvRepeat: readonly [number, number];
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
}

export const OUTSKIRTS_MATERIAL_PALETTE: Readonly<Record<string, OutskirtsMaterialTheme>> = {
  Mat_Outskirts_StoneDark: {
    color: "#383f48",
    roughness: 0.9,
    metalness: 0.03,
    bumpScale: 0.045,
    normalScale: 0.65,
    grainPattern: "stone",
    surfacePattern: "stone_slab",
    uvRepeat: [1.2, 1.2],
  },
  Mat_Outskirts_StoneMid: {
    color: "#525a64",
    roughness: 0.86,
    metalness: 0.03,
    bumpScale: 0.04,
    normalScale: 0.62,
    grainPattern: "stone",
    surfacePattern: "stone_slab",
    uvRepeat: [1.2, 1.2],
  },
  Mat_Outskirts_StoneMoss: {
    color: "#3d4d3e",
    roughness: 0.93,
    metalness: 0.0,
    bumpScale: 0.05,
    normalScale: 0.68,
    grainPattern: "stone",
    surfacePattern: "stone_slab_moss",
    uvRepeat: [1.2, 1.2],
  },
  Mat_Outskirts_PlasterAged: {
    color: "#6f675b",
    roughness: 0.9,
    metalness: 0.0,
    bumpScale: 0.024,
    normalScale: 0.55,
    grainPattern: "plaster",
    surfacePattern: "plaster",
    uvRepeat: [1.25, 1.25],
  },
  Mat_Outskirts_WoodDark: {
    color: "#4d3523",
    roughness: 0.84,
    metalness: 0.0,
    bumpScale: 0.032,
    normalScale: 0.65,
    grainPattern: "wood",
    surfacePattern: "wood",
    uvRepeat: [1.35, 1.35],
  },
  Mat_Outskirts_WoodCharred: {
    color: "#2b231e",
    roughness: 0.92,
    metalness: 0.0,
    bumpScale: 0.038,
    normalScale: 0.68,
    grainPattern: "wood",
    surfacePattern: "wood",
    uvRepeat: [1.35, 1.35],
  },
  Mat_Outskirts_RoofSlate: {
    color: "#333c4a",
    roughness: 0.78,
    metalness: 0.06,
    bumpScale: 0.035,
    normalScale: 0.9,
    grainPattern: "stone",
    surfacePattern: "roof",
    uvRepeat: [2.0, 2.0],
  },
  Mat_Outskirts_IronDark: {
    color: "#3f4550",
    roughness: 0.58,
    metalness: 0.68,
    bumpScale: 0.012,
    normalScale: 0.24,
    grainPattern: "metal",
    surfacePattern: "metal",
    uvRepeat: [1.0, 1.0],
  },
  Mat_Outskirts_BarkDead: {
    color: "#3f342b",
    roughness: 0.95,
    metalness: 0.0,
    bumpScale: 0.055,
    normalScale: 1.25,
    grainPattern: "wood",
    surfacePattern: "bark",
    uvRepeat: [2.0, 2.0],
  },
  Mat_Outskirts_Ember: {
    color: "#c94e18",
    roughness: 0.38,
    metalness: 0.0,
    bumpScale: 0.0,
    normalScale: 0.0,
    grainPattern: "none",
    surfacePattern: "none",
    uvRepeat: [1, 1],
    emissive: "#ff842e",
    emissiveIntensity: 3.2,
  },
};

export interface ProceduralPbrTextureSet {
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
}

const pbrTextureCache = new Map<string, ProceduralPbrTextureSet>();
const roughnessTextureCache = new Map<string, THREE.DataTexture>();
const themedNodeMaterialCache = new Map<string, MeshStandardNodeMaterial>();
const heightFogNodesCache = new Map<
  string,
  {
    readonly colorNode: MeshStandardNodeMaterial["colorNode"];
    readonly emissiveNode: MeshStandardNodeMaterial["emissiveNode"];
  }
>();

function createSharedHeightFogNodes() {
  const heightNorm = clamp(positionWorld.y.sub(OUTSKIRTS_GROUND_Y).div(2.2), 0.0, 1.0);
  const groundMist = pow(float(1.0).sub(heightNorm), 1.8).mul(0.28);
  const mistTint = vec3(0.018, 0.028, 0.04);
  const emissiveNode = mistTint.mul(groundMist);
  return { groundMist, mistTint, emissiveNode };
}

let sharedHeightFogNodes: ReturnType<typeof createSharedHeightFogNodes> | null = null;

function getSharedHeightFogNodes() {
  sharedHeightFogNodes ??= createSharedHeightFogNodes();
  return sharedHeightFogNodes;
}

const PBR_TEX_SIZE = 128;

function hash2D(x: number, y: number, seed: number): number {
  let h = Math.trunc(
    Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041),
  );
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(
  x: number,
  y: number,
  scale: number,
  seed: number,
  texSize = PBR_TEX_SIZE,
): number {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const period = Math.max(1, Math.round(texSize / scale));
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;

  const n00 = hash2D(ix0, iy0, seed);
  const n10 = hash2D(ix1, iy0, seed);
  const n01 = hash2D(ix0, iy1, seed);
  const n11 = hash2D(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function fbm2D(x: number, y: number, seed: number, texSize = PBR_TEX_SIZE): number {
  return (
    smoothNoise2D(x, y, 32, seed, texSize) * 0.5 +
    smoothNoise2D(x, y, 16, seed + 17, texSize) * 0.28 +
    smoothNoise2D(x, y, 8, seed + 37, texSize) * 0.14 +
    smoothNoise2D(x, y, 4, seed + 61, texSize) * 0.08
  );
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/**
 * Converte um canal em espaço linear [0..1] para byte sRGB [0..255].
 * Evita dupla aplicação de gama ao gravar cores derivadas de THREE.Color
 * (armazenadas em linear) em DataTexture marcada com THREE.SRGBColorSpace.
 */
function linearToSrgbByte(linear: number): number {
  const c = Math.max(0, Math.min(1, linear));
  const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return clampByte(srgb);
}

function createTiledTexture(
  data: Uint8Array,
  size: number,
  repeat: readonly [number, number],
  srgb: boolean,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalMapFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  repeat: readonly [number, number],
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = clampByte(-dx * invLen * 0.5 + 0.5);
      data[idx + 1] = clampByte(-dy * invLen * 0.5 + 0.5);
      data[idx + 2] = clampByte(dz * invLen * 0.5 + 0.5);
      data[idx + 3] = 255;
    }
  }
  return createTiledTexture(data, size, repeat, false);
}

interface SurfaceSample {
  readonly shade: number;
  readonly height: number;
  readonly roughness: number;
  readonly tintR: number;
  readonly tintG: number;
  readonly tintB: number;
}

function sampleStoneSurface(
  x: number,
  y: number,
  size: number,
  seed: number,
  withMoss: boolean,
): SurfaceSample {
  const rows = 6;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const row = Math.floor(y / rowH);
  const stagger = (row % 2) * (colW * 0.5);
  const sx = (x + stagger) % size;
  const col = Math.floor(sx / colW);

  const ly = (y % rowH) / rowH;
  const lx = (sx % colW) / colW;
  const edgeNoise = (fbm2D(x, y, seed + 5, size) - 0.5) * 0.08;
  const mortarY = Math.min(ly, 1 - ly) + edgeNoise;
  const mortarX = Math.min(lx, 1 - lx) + edgeNoise;
  const mortarDist = Math.min(mortarX * 1.4, mortarY);
  const isMortar = mortarDist < 0.085;
  const bevel = Math.min(1, Math.max(0, (mortarDist - 0.05) / 0.14));

  const blockVar = hash2D(col, row, seed + 13);
  const grain = fbm2D(x * 1.5, y * 1.5, seed + 29, size);
  const crack = Math.abs(smoothNoise2D(x, y, 16, seed + 71, size) - 0.5) < 0.022 ? 0.25 : 0;

  let shade = isMortar
    ? 0.36 + grain * 0.16
    : (0.72 + blockVar * 0.36) * (0.82 + grain * 0.34) - crack * 0.3;
  const height = isMortar
    ? 0.12 + grain * 0.1
    : 0.45 + bevel * 0.38 + (grain - 0.5) * 0.22 - crack * 0.35;
  let roughness = isMortar ? 0.97 : 0.72 + (1 - grain) * 0.24;
  let tintR = 1;
  let tintG = 1;
  let tintB = 1;

  if (withMoss) {
    const mossField = fbm2D(x, y, seed + 97, size);
    const mossMask =
      mossField > 0.54 || (isMortar && mossField > 0.42) ? (mossField - 0.4) * 1.4 : 0;
    const m = Math.max(0, Math.min(0.85, mossMask));
    tintR = 1 - m * 0.32;
    tintG = 1 + m * 0.26;
    tintB = 1 - m * 0.36;
    shade = shade * (1 - m * 0.15);
    roughness = Math.min(0.98, roughness + m * 0.12);
  }

  return { shade, height, roughness, tintR, tintG, tintB };
}

function sampleWoodSurface(
  x: number,
  y: number,
  size: number,
  seed: number,
  isBark: boolean,
): SurfaceSample {
  const planks = isBark ? 8 : 4;
  const plankW = size / planks;
  const plankIdx = Math.floor(x / plankW);
  const lx = (x % plankW) / plankW;
  const seamDist = Math.min(lx, 1 - lx);
  const isSeam = !isBark && seamDist < 0.032;

  const plankTone = 0.78 + hash2D(plankIdx, 3, seed) * 0.34;
  const warp = fbm2D(x * 0.5, y * 0.15, seed + 19, size) * (isBark ? 16 : 9);
  const ringFreq = isBark ? 0.32 : 0.22;
  const grainWave = Math.sin((x + warp * 4) * ringFreq + plankIdx * 1.9) * 0.5 + 0.5;
  const fineFibers = smoothNoise2D(x * 3, y * 0.25, 4, seed + 41, size);

  const shade = isSeam ? 0.28 : plankTone * (0.68 + grainWave * 0.26 + fineFibers * 0.22);
  const height = isSeam
    ? 0.08
    : (isBark ? 0.25 : 0.45) + grainWave * (isBark ? 0.48 : 0.26) + fineFibers * 0.18;
  const roughness = isSeam ? 0.96 : 0.72 + (1 - grainWave) * 0.22;
  return { shade, height, roughness, tintR: 1, tintG: 0.98, tintB: 0.95 };
}

function sampleRoofSurface(x: number, y: number, size: number, seed: number): SurfaceSample {
  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;
  const row = Math.floor(y / rowH);
  const stagger = (row % 2) * (colW * 0.5);
  const sx = (x + stagger) % size;
  const col = Math.floor(sx / colW);

  const ly = (y % rowH) / rowH;
  const lx = (sx % colW) / colW;
  const tileVar = hash2D(col, row, seed + 23);
  const grain = fbm2D(x, y, seed + 53, size);
  const isGap = ly < 0.08 || lx < 0.04 || lx > 0.96;

  const shade = isGap ? 0.32 : (0.72 + tileVar * 0.38) * (0.85 + ly * 0.22) * (0.88 + grain * 0.24);
  const height = isGap ? 0.12 : 0.35 + ly * 0.48 + grain * 0.14;
  const roughness = isGap ? 0.95 : 0.52 + (1 - tileVar) * 0.32;
  return { shade, height, roughness, tintR: 0.96, tintG: 0.99, tintB: 1.06 };
}

function samplePlasterSurface(x: number, y: number, size: number, seed: number): SurfaceSample {
  const blotch = fbm2D(x, y, seed + 11, size);
  const fine = smoothNoise2D(x, y, 4, seed + 31, size);
  const damp = smoothNoise2D(x, y, 32, seed + 79, size);
  const crack = Math.abs(smoothNoise2D(x, y, 16, seed + 89, size) - 0.5) < 0.015 ? 0.28 : 0;

  const shade = (0.72 + blotch * 0.34 + (fine - 0.5) * 0.16) * (0.82 + damp * 0.24) - crack * 0.35;
  const height = 0.45 + blotch * 0.24 + fine * 0.14 - crack * 0.32;
  const roughness = 0.78 + (1 - damp) * 0.2;
  return { shade, height, roughness, tintR: 1.02, tintG: 1.0, tintB: 0.95 };
}

/**
 * Pedra talhada/granulada sem grade falsa de tijolos — ideal para malhas
 * que já possuem blocos ou lajes modelados fisicamente em 3D (piso da cripta,
 * paredes modulares do tabuleiro e arcos/ruínas do outskirts).
 */
function sampleStoneSlabSurface(
  x: number,
  y: number,
  size: number,
  seed: number,
  withMoss: boolean,
): SurfaceSample {
  const macro = smoothNoise2D(x, y, 32, seed + 7, size);
  const mineral = fbm2D(x, y, seed + 29, size);
  const fineGrain = smoothNoise2D(x, y, 8, seed + 59, size);
  const microPit = smoothNoise2D(x, y, 4, seed + 83, size) < 0.14 ? 0.12 : 0;
  const hairlineCrack = Math.abs(smoothNoise2D(x, y, 24, seed + 71, size) - 0.5) < 0.012 ? 0.16 : 0;

  let shade =
    (0.84 + macro * 0.24) * (0.86 + mineral * 0.26) +
    (fineGrain - 0.5) * 0.1 -
    microPit * 0.45 -
    hairlineCrack * 0.4;
  const height =
    0.5 + (macro - 0.5) * 0.18 + (mineral - 0.5) * 0.22 - microPit * 0.3 - hairlineCrack * 0.25;
  let roughness = Math.min(0.97, 0.78 + (1 - mineral) * 0.18 + microPit * 0.1);
  let tintR = 1;
  let tintG = 1;
  let tintB = 1;

  if (withMoss) {
    const mossField = fbm2D(x, y, seed + 97, size);
    const m = mossField > 0.52 ? Math.min(0.82, (mossField - 0.52) * 2.2) : 0;
    tintR = 1 - m * 0.3;
    tintG = 1 + m * 0.25;
    tintB = 1 - m * 0.34;
    shade = shade * (1 - m * 0.12);
    roughness = Math.min(0.98, roughness + m * 0.1);
  }

  return { shade, height, roughness, tintR, tintG, tintB };
}

/**
 * Ferro forjado fosco/acetinado com variação suave de pátina.
 * Evita ruído de alta frequência e roughness baixa demais para eliminar
 * aliasing especular ("chuvisco branco") em bordas metálicas finas.
 */
function sampleMetalSurface(x: number, y: number, size: number, seed: number): SurfaceSample {
  const patina = smoothNoise2D(x, y, 32, seed + 13, size);
  const forged = smoothNoise2D(x, y, 16, seed + 47, size);
  const rustField = fbm2D(x, y, seed + 83, size);
  const rustMask = rustField > 0.66 ? Math.min(0.45, (rustField - 0.66) * 1.4) : 0;

  const shade = 0.84 + patina * 0.22 + (forged - 0.5) * 0.1;
  const height = 0.48 + patina * 0.14 + (forged - 0.5) * 0.1;
  const roughness = Math.min(0.92, 0.56 + (1 - patina) * 0.18 + rustMask * 0.26);
  return {
    shade,
    height,
    roughness,
    tintR: 1 + rustMask * 0.24,
    tintG: 1 - rustMask * 0.04,
    tintB: 1 - rustMask * 0.18,
  };
}

export function getOutskirtsPbrTextures(
  materialName: string,
  theme: OutskirtsMaterialTheme,
): ProceduralPbrTextureSet | null {
  if (theme.surfacePattern === "none") return null;
  const existing = pbrTextureCache.get(materialName);
  if (existing) return existing;

  const size = PBR_TEX_SIZE;
  const albedoData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  const baseColor = new THREE.Color(theme.color);
  let seed = 101;
  for (let i = 0; i < materialName.length; i++) {
    seed = (seed * 31 + (materialName.codePointAt(i) ?? 0)) & 0x7fffffff;
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let s: SurfaceSample;
      switch (theme.surfacePattern) {
        case "stone":
          s = sampleStoneSurface(x, y, size, seed, false);
          break;
        case "stone_moss":
          s = sampleStoneSurface(x, y, size, seed, true);
          break;
        case "stone_slab":
          s = sampleStoneSlabSurface(x, y, size, seed, false);
          break;
        case "stone_slab_moss":
          s = sampleStoneSlabSurface(x, y, size, seed, true);
          break;
        case "wood":
          s = sampleWoodSurface(x, y, size, seed, false);
          break;
        case "bark":
          s = sampleWoodSurface(x, y, size, seed, true);
          break;
        case "roof":
          s = sampleRoofSurface(x, y, size, seed);
          break;
        case "plaster":
          s = samplePlasterSurface(x, y, size, seed);
          break;
        case "metal":
          s = sampleMetalSurface(x, y, size, seed);
          break;
        default:
          s = { shade: 1, height: 0.5, roughness: theme.roughness, tintR: 1, tintG: 1, tintB: 1 };
      }

      const pIdx = y * size + x;
      heights[pIdx] = s.height;

      const idx = pIdx * 4;
      albedoData[idx] = linearToSrgbByte(baseColor.r * s.shade * s.tintR);
      albedoData[idx + 1] = linearToSrgbByte(baseColor.g * s.shade * s.tintG);
      albedoData[idx + 2] = linearToSrgbByte(baseColor.b * s.shade * s.tintB);
      albedoData[idx + 3] = 255;

      const rByte = clampByte(s.roughness);
      roughData[idx] = rByte;
      roughData[idx + 1] = rByte;
      roughData[idx + 2] = rByte;
      roughData[idx + 3] = 255;
    }
  }

  const normalStrength =
    theme.surfacePattern === "metal"
      ? 0.45
      : theme.surfacePattern === "stone_slab" || theme.surfacePattern === "stone_slab_moss"
        ? 1.15
        : theme.surfacePattern === "plaster"
          ? 1.1
          : theme.surfacePattern === "wood"
            ? 1.35
            : theme.surfacePattern === "bark" || theme.surfacePattern === "roof"
              ? 2.1
              : 1.8;

  const set: ProceduralPbrTextureSet = {
    map: createTiledTexture(albedoData, size, theme.uvRepeat, true),
    normalMap: buildNormalMapFromHeight(heights, size, normalStrength, theme.uvRepeat),
    roughnessMap: createTiledTexture(roughData, size, theme.uvRepeat, false),
  };
  pbrTextureCache.set(materialName, set);
  return set;
}

export function getProceduralRoughnessMap(kind: "stone" | "roof"): THREE.DataTexture {
  const existing = roughnessTextureCache.get(kind);
  if (existing) return existing;

  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const seed = kind === "roof" ? 193 : 137;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dampMask =
        smoothNoise2D(x, y * (kind === "roof" ? 0.35 : 1), 8, seed, size) * 0.55 +
        smoothNoise2D(x, y, 16, seed + 11, size) * 0.35 +
        hash2D(x, y, seed + 23) * 0.1;
      const roughnessFactor =
        dampMask < 0.43
          ? 0.38 + (dampMask / 0.43) * 0.24
          : 0.62 + ((dampMask - 0.43) / 0.57) * 0.36;
      const byte = clampByte(roughnessFactor);
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const tex = createTiledTexture(data, size, [2, 2], false);
  roughnessTextureCache.set(kind, tex);
  return tex;
}

function applyHeightFogNodes(
  nodeMat: MeshStandardNodeMaterial,
  cacheKey: string,
  baseColorHex: string,
  albedoMap: THREE.DataTexture | null,
): void {
  const existing = heightFogNodesCache.get(cacheKey);
  if (existing) {
    nodeMat.colorNode = existing.colorNode;
    nodeMat.emissiveNode = existing.emissiveNode;
    return;
  }
  const { groundMist, mistTint, emissiveNode } = getSharedHeightFogNodes();
  const surfaceColor = albedoMap ? texture(albedoMap).rgb : color(baseColorHex);
  const created = {
    colorNode: mix(surfaceColor, mistTint, groundMist),
    emissiveNode,
  };
  heightFogNodesCache.set(cacheKey, created);
  nodeMat.colorNode = created.colorNode;
  nodeMat.emissiveNode = created.emissiveNode;
}

function convertToThemedNodeMaterial(std: THREE.MeshStandardMaterial): MeshStandardNodeMaterial {
  const baseName = std.name.replace(/\.\d+$/, "").replace(/^Mat_Shared_/, "Mat_Outskirts_");
  const theme =
    OUTSKIRTS_MATERIAL_PALETTE[baseName] ?? OUTSKIRTS_MATERIAL_PALETTE.Mat_Outskirts_StoneDark;

  const pbr = getOutskirtsPbrTextures(baseName, theme);
  const aoMapIntensity = std.aoMap ? 0.9 : std.aoMapIntensity;
  const hasEmissive = theme.emissive !== undefined && theme.emissive !== "";

  // Keep source material properties synchronized for callers inspecting the original reference
  std.color.set(pbr ? "#ffffff" : theme.color);
  std.roughness = theme.roughness;
  std.metalness = theme.metalness;
  if (pbr) {
    std.map = pbr.map;
    std.normalMap = pbr.normalMap;
    std.normalScale.set(theme.normalScale, theme.normalScale);
    std.roughnessMap = pbr.roughnessMap;
  }
  if (std.aoMap) {
    std.aoMapIntensity = aoMapIntensity;
  }
  if (hasEmissive && theme.emissive !== undefined) {
    std.emissive.set(theme.emissive);
    std.emissiveIntensity = theme.emissiveIntensity ?? 1.8;
    std.toneMapped = false;
  } else {
    std.emissive.set("#000000");
    std.emissiveIntensity = 0;
  }

  const matCacheKey = `${baseName}|ao:${std.aoMap ? std.aoMap.uuid : "none"}|em:${hasEmissive ? "1" : "0"}`;
  const cachedMat = themedNodeMaterialCache.get(matCacheKey);
  if (cachedMat) {
    return cachedMat;
  }

  const nodeMat = new MeshStandardNodeMaterial({
    name: baseName,
    color: pbr ? "#ffffff" : theme.color,
    map: pbr ? pbr.map : std.map,
    roughness: theme.roughness,
    metalness: theme.metalness,
    normalMap: pbr ? pbr.normalMap : std.normalMap,
    normalScale: pbr ? new THREE.Vector2(theme.normalScale, theme.normalScale) : std.normalScale,
    roughnessMap: pbr ? pbr.roughnessMap : std.roughnessMap,
    aoMap: std.aoMap,
    aoMapIntensity,
    emissive: hasEmissive && theme.emissive !== undefined ? theme.emissive : "#000000",
    emissiveIntensity: hasEmissive ? (theme.emissiveIntensity ?? 1.8) : 0,
    toneMapped: hasEmissive ? false : std.toneMapped,
  });

  if (!hasEmissive) {
    applyHeightFogNodes(nodeMat, baseName, theme.color, pbr ? pbr.map : null);
  }
  nodeMat.needsUpdate = true;
  themedNodeMaterialCache.set(matCacheKey, nodeMat);
  return nodeMat;
}

export function applyOutskirtsThemeMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const material: unknown = obj.material;
    if (Array.isArray(material)) {
      const converted: THREE.Material[] = [];
      let changed = false;
      for (const mat of material) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          converted.push(convertToThemedNodeMaterial(mat));
          changed = true;
        } else if (mat instanceof THREE.Material) {
          converted.push(mat);
        }
      }
      if (changed) {
        obj.material = converted;
      }
      return;
    }
    if (material instanceof THREE.MeshStandardMaterial) {
      obj.material = convertToThemedNodeMaterial(material);
    }
  });
}
