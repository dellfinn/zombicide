import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { clamp, color, float, mix, positionWorld, pow, vec3 } from "three/tsl";

export const OUTSKIRTS_GROUND_Y = -0.165;

export interface OutskirtsMaterialTheme {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly bumpScale: number;
  readonly grainPattern: "stone" | "wood" | "plaster" | "metal" | "none";
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
}

export const OUTSKIRTS_MATERIAL_PALETTE: Readonly<Record<string, OutskirtsMaterialTheme>> = {
  Mat_Outskirts_StoneDark: {
    color: "#2f353c",
    roughness: 0.92,
    metalness: 0.02,
    bumpScale: 0.045,
    grainPattern: "stone",
  },
  Mat_Outskirts_StoneMid: {
    color: "#464e57",
    roughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.04,
    grainPattern: "stone",
  },
  Mat_Outskirts_StoneMoss: {
    color: "#314233",
    roughness: 0.95,
    metalness: 0.0,
    bumpScale: 0.05,
    grainPattern: "stone",
  },
  Mat_Outskirts_PlasterAged: {
    color: "#635b50",
    roughness: 0.91,
    metalness: 0.0,
    bumpScale: 0.024,
    grainPattern: "plaster",
  },
  Mat_Outskirts_WoodDark: {
    color: "#422e1f",
    roughness: 0.86,
    metalness: 0.0,
    bumpScale: 0.032,
    grainPattern: "wood",
  },
  Mat_Outskirts_WoodCharred: {
    color: "#231d19",
    roughness: 0.94,
    metalness: 0.0,
    bumpScale: 0.038,
    grainPattern: "wood",
  },
  Mat_Outskirts_RoofSlate: {
    color: "#2b323d",
    roughness: 0.8,
    metalness: 0.05,
    bumpScale: 0.035,
    grainPattern: "stone",
  },
  Mat_Outskirts_IronDark: {
    color: "#31353c",
    roughness: 0.5,
    metalness: 0.82,
    bumpScale: 0.018,
    grainPattern: "metal",
  },
  Mat_Outskirts_BarkDead: {
    color: "#382e26",
    roughness: 0.96,
    metalness: 0.0,
    bumpScale: 0.055,
    grainPattern: "wood",
  },
  Mat_Outskirts_Ember: {
    color: "#c94e18",
    roughness: 0.38,
    metalness: 0.0,
    bumpScale: 0.0,
    grainPattern: "none",
    emissive: "#ff842e",
    emissiveIntensity: 3.2,
  },
};

const bumpTextureCache = new Map<string, THREE.DataTexture>();
const roughnessTextureCache = new Map<string, THREE.DataTexture>();

function hash2D(x: number, y: number, seed: number): number {
  let h = Math.trunc(
    Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041),
  );
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise2D(x: number, y: number, scale: number, seed: number): number {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);

  const period = Math.max(1, Math.round(64 / scale));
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

function createTiledGrayscaleTexture(data: Uint8Array, size: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

export function getProceduralRoughnessMap(kind: "stone" | "roof"): THREE.DataTexture {
  const existing = roughnessTextureCache.get(kind);
  if (existing) return existing;

  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const seed = kind === "roof" ? 193 : 137;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let roughnessFactor: number;
      if (kind === "roof") {
        const dampMask =
          smoothNoise2D(x, y * 0.35, 8, seed) * 0.55 +
          smoothNoise2D(x, y, 16, seed + 11) * 0.35 +
          hash2D(x, y, seed + 23) * 0.1;
        roughnessFactor =
          dampMask < 0.44
            ? 0.36 + (dampMask / 0.44) * 0.24
            : 0.6 + ((dampMask - 0.44) / 0.56) * 0.38;
      } else {
        const dampMask =
          smoothNoise2D(x, y, 16, seed) * 0.55 +
          smoothNoise2D(x, y, 8, seed + 7) * 0.33 +
          hash2D(x, y, seed + 19) * 0.12;
        roughnessFactor =
          dampMask < 0.42
            ? 0.4 + (dampMask / 0.42) * 0.25
            : 0.65 + ((dampMask - 0.42) / 0.58) * 0.35;
      }
      const byte = Math.max(0, Math.min(255, Math.round(roughnessFactor * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const tex = createTiledGrayscaleTexture(data, size);
  roughnessTextureCache.set(kind, tex);
  return tex;
}

function getProceduralBumpMap(
  pattern: OutskirtsMaterialTheme["grainPattern"],
): THREE.DataTexture | null {
  if (pattern === "none") return null;
  const existing = bumpTextureCache.get(pattern);
  if (existing) return existing;

  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const seed = pattern === "stone" ? 11 : pattern === "wood" ? 29 : pattern === "plaster" ? 47 : 73;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0.42 + hash2D(x, y, seed) * 0.25;
      if (pattern === "wood") {
        v =
          0.35 + (hash2D(Math.floor(x / 6), y, seed) * 0.65 + hash2D(x, y, seed + 5) * 0.35) * 0.65;
      } else if (pattern === "stone") {
        v = hash2D(Math.floor(x / 4), Math.floor(y / 4), seed) * 0.6 + hash2D(x, y, seed + 3) * 0.4;
      } else if (pattern === "plaster") {
        v =
          0.45 +
          (hash2D(Math.floor(x / 8), Math.floor(y / 8), seed) * 0.5 +
            hash2D(x, y, seed + 7) * 0.5) *
            0.35;
      }
      const byte = Math.max(0, Math.min(255, Math.round(v * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
      data[idx + 3] = 255;
    }
  }

  const tex = createTiledGrayscaleTexture(data, size);
  bumpTextureCache.set(pattern, tex);
  return tex;
}

function applyHeightFogNodes(nodeMat: MeshStandardNodeMaterial, baseColorHex: string): void {
  const heightNorm = clamp(positionWorld.y.sub(OUTSKIRTS_GROUND_Y).div(2.2), 0.0, 1.0);
  const groundMist = pow(float(1.0).sub(heightNorm), 1.8).mul(0.3);
  const mistTint = vec3(0.018, 0.028, 0.04);

  nodeMat.colorNode = mix(color(baseColorHex), mistTint, groundMist);
  nodeMat.emissiveNode = mistTint.mul(groundMist);
}

function convertToThemedNodeMaterial(std: THREE.MeshStandardMaterial): MeshStandardNodeMaterial {
  const baseName = std.name.replace(/\.\d+$/, "").replace(/^Mat_Shared_/, "Mat_Outskirts_");
  const theme =
    OUTSKIRTS_MATERIAL_PALETTE[baseName] ?? OUTSKIRTS_MATERIAL_PALETTE.Mat_Outskirts_StoneDark;

  const bump = getProceduralBumpMap(theme.grainPattern);
  const roughnessMap =
    baseName === "Mat_Outskirts_RoofSlate"
      ? getProceduralRoughnessMap("roof")
      : theme.grainPattern === "stone"
        ? getProceduralRoughnessMap("stone")
        : null;
  const aoMapIntensity = std.aoMap ? 0.9 : std.aoMapIntensity;
  const hasEmissive = theme.emissive !== undefined && theme.emissive !== "";

  // Keep source material properties synchronized for callers inspecting the original reference
  std.color.set(theme.color);
  std.roughness = theme.roughness;
  std.metalness = theme.metalness;
  if (bump && theme.bumpScale > 0) {
    std.bumpMap = bump;
    std.bumpScale = theme.bumpScale;
  }
  if (roughnessMap) {
    std.roughnessMap = roughnessMap;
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

  const nodeMat = new MeshStandardNodeMaterial({
    name: std.name,
    color: theme.color,
    roughness: theme.roughness,
    metalness: theme.metalness,
    bumpMap: bump && theme.bumpScale > 0 ? bump : std.bumpMap,
    bumpScale: bump && theme.bumpScale > 0 ? theme.bumpScale : std.bumpScale,
    roughnessMap: roughnessMap ?? std.roughnessMap,
    aoMap: std.aoMap,
    aoMapIntensity,
    emissive: hasEmissive && theme.emissive !== undefined ? theme.emissive : "#000000",
    emissiveIntensity: hasEmissive ? (theme.emissiveIntensity ?? 1.8) : 0,
    toneMapped: hasEmissive ? false : std.toneMapped,
  });

  if (!hasEmissive) {
    applyHeightFogNodes(nodeMat, theme.color);
  }
  nodeMat.needsUpdate = true;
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
