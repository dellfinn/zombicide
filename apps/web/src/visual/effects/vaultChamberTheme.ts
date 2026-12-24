import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import {
  clamp,
  color,
  dot,
  float,
  length,
  max,
  normalize,
  positionLocal,
  normalLocal,
  texture,
  vec3,
} from "three/tsl";
import type { ZoneWorldBounds } from "../board/types.ts";
import type { OutskirtsExclusionZone } from "./outskirtsCollision.ts";
import {
  getOutskirtsPbrTextures,
  type OutskirtsMaterialTheme,
  type OutskirtsSurfacePattern,
} from "./outskirtsMaterials.ts";

export type VaultChamberColor = "yellow" | "violet";

export interface VaultChamberTheme {
  readonly title: string;
  readonly accent: string;
  readonly rim: string;
  readonly floor: string;
  readonly trimColor: string;
  readonly lanternColor: string;
  readonly lanternEmissive: string;
  readonly lightmapTint: string;
  readonly floorGlowColor: string;
  readonly stoneEmissive: string;
}

export const VAULT_CHAMBER_MODEL_PATH = "pecas/camara-cripta.glb";
export const VAULT_CHAMBER_BASE_SIZE = 3.1;
export const VAULT_CHAMBER_ROTATION_Y = -Math.PI / 2;

/**
 * Extensão adicional (em metros no espaço base de 3.10m) dos alçapões abertos
 * ao longo do eixo X (após rotationY = -PI/2) + margem lateral para manter os
 * props de outskirts totalmente livres de colisão com a cripta.
 */
export const VAULT_CHAMBER_HATCH_EXTENT_X = 1.65;
export const VAULT_CHAMBER_CLEARANCE_Z = 0.35;

export const VAULT_CHAMBER_THEMES: Readonly<Record<VaultChamberColor, VaultChamberTheme>> = {
  yellow: {
    title: "Cripta Amarela",
    accent: "#e5b93b",
    rim: "#7c5f1e",
    floor: "#231e19",
    trimColor: "#c29238",
    lanternColor: "#ffbe45",
    lanternEmissive: "#ff9a1f",
    lightmapTint: "#ffae34",
    floorGlowColor: "#ff9e2c",
    stoneEmissive: "#4a2c0a",
  },
  violet: {
    title: "Cripta Violeta",
    accent: "#b576ec",
    rim: "#563274",
    floor: "#1e1a24",
    trimColor: "#634385",
    lanternColor: "#e28cff",
    lanternEmissive: "#be47ff",
    lightmapTint: "#c654ff",
    floorGlowColor: "#b44cff",
    stoneEmissive: "#351159",
  },
};

export interface VaultChamberMaterialState {
  readonly color: VaultChamberColor;
  readonly isAccessible: boolean;
  readonly isOccupiedByActiveHero: boolean;
}

interface VaultSurfacePreset {
  readonly key: string;
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly normalScale: number;
  readonly surfacePattern: OutskirtsSurfacePattern;
  readonly uvRepeat: readonly [number, number];
  readonly lanternBounce: number;
}

// Pedra cinza-masmorra neutra/fria + carvalho envelhecido + ferro forjado
const VAULT_SURFACE_PRESETS: Readonly<Record<string, VaultSurfacePreset>> = {
  Mat_Vault_StoneMid: {
    key: "Vault_StoneMid",
    color: "#6a707a",
    roughness: 0.88,
    metalness: 0.03,
    normalScale: 0.65,
    surfacePattern: "stone_slab",
    uvRepeat: [1.15, 1.15],
    lanternBounce: 0.92,
  },
  Mat_Vault_StoneAlt: {
    key: "Vault_StoneAlt",
    color: "#575d66",
    roughness: 0.91,
    metalness: 0.03,
    normalScale: 0.65,
    surfacePattern: "stone_slab",
    uvRepeat: [1.15, 1.15],
    lanternBounce: 0.88,
  },
  Mat_Vault_StoneDark: {
    key: "Vault_StoneDark",
    color: "#393e47",
    roughness: 0.93,
    metalness: 0.02,
    normalScale: 0.58,
    surfacePattern: "stone_slab",
    uvRepeat: [1.15, 1.15],
    lanternBounce: 0.62,
  },
  Mat_Vault_WoodWarm: {
    key: "Vault_WoodWarm",
    color: "#5e3f27",
    roughness: 0.84,
    metalness: 0.0,
    normalScale: 0.65,
    surfacePattern: "wood",
    uvRepeat: [1.4, 1.4],
    lanternBounce: 0.72,
  },
  Mat_Vault_WoodDark: {
    key: "Vault_WoodDark",
    color: "#3f2a19",
    roughness: 0.87,
    metalness: 0.0,
    normalScale: 0.62,
    surfacePattern: "wood",
    uvRepeat: [1.4, 1.4],
    lanternBounce: 0.58,
  },
  Mat_Vault_WoodHatch: {
    key: "Vault_WoodHatch",
    color: "#523e2e",
    roughness: 0.86,
    metalness: 0.0,
    normalScale: 0.65,
    surfacePattern: "wood",
    uvRepeat: [1.35, 1.35],
    lanternBounce: 0.45,
  },
  Mat_Vault_IronForged: {
    key: "Vault_IronForged",
    color: "#555d6b",
    roughness: 0.58,
    metalness: 0.66,
    normalScale: 0.22,
    surfacePattern: "metal",
    uvRepeat: [1.0, 1.0],
    lanternBounce: 0.52,
  },
  Mat_Vault_IronDark: {
    key: "Vault_IronDark",
    color: "#333842",
    roughness: 0.64,
    metalness: 0.62,
    normalScale: 0.2,
    surfacePattern: "metal",
    uvRepeat: [1.0, 1.0],
    lanternBounce: 0.4,
  },
  Mat_Vault_IronRivet: {
    key: "Vault_IronRivet",
    color: "#7a8496",
    roughness: 0.5,
    metalness: 0.72,
    normalScale: 0.18,
    surfacePattern: "metal",
    uvRepeat: [1.0, 1.0],
    lanternBounce: 0.62,
  },
};

// Posições locais dos 4 lampiões no espaço do modelo glTF (Y-up, antes de rotationY/scale)
const LOCAL_LANTERN_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-1.13, 1.24, -1.13],
  [1.13, 1.24, -1.13],
  [-1.13, 1.24, 1.13],
  [1.13, 1.24, 1.13],
];

function getIntensityMultiplier(state: VaultChamberMaterialState): number {
  if (state.isOccupiedByActiveHero) return 1.22;
  if (state.isAccessible) return 1.08;
  return 0.92;
}

function presetToOutskirtsTheme(preset: VaultSurfacePreset): OutskirtsMaterialTheme {
  return {
    color: preset.color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    bumpScale: 0.03,
    normalScale: preset.normalScale,
    grainPattern:
      preset.surfacePattern === "wood"
        ? "wood"
        : preset.surfacePattern === "metal"
          ? "metal"
          : "stone",
    surfacePattern: preset.surfacePattern,
    uvRepeat: preset.uvRepeat,
  };
}

function buildSingleLanternTerm(lx: number, ly: number, lz: number) {
  const toLight = vec3(lx, ly, lz).sub(positionLocal);
  const dist = length(toLight);
  const dir = normalize(toLight);
  const ndotl = max(dot(normalLocal, dir).mul(0.78).add(0.28), 0.14);
  const atten = float(1.0).div(float(1.0).add(dist.mul(dist).mul(0.62)));
  return ndotl.mul(atten);
}

function buildFourLanternEmissiveNode(
  albedoMap: THREE.DataTexture | null,
  baseColorHex: string,
  lanternTintHex: string,
  strength: number,
) {
  const [p0, p1, p2, p3] = LOCAL_LANTERN_POSITIONS;
  const lightSum = buildSingleLanternTerm(p0[0], p0[1], p0[2])
    .add(buildSingleLanternTerm(p1[0], p1[1], p1[2]))
    .add(buildSingleLanternTerm(p2[0], p2[1], p2[2]))
    .add(buildSingleLanternTerm(p3[0], p3[1], p3[2]));
  const clamped = clamp(lightSum.mul(strength), 0.0, 0.95);
  const surfaceAlbedo = albedoMap ? texture(albedoMap).rgb : color(baseColorHex);
  return surfaceAlbedo.mul(color(lanternTintHex)).mul(clamped);
}

function normalizeMaterialBaseName(name: string): string {
  const clean = name.replace(/\.\d+$/, "");
  if (clean.startsWith("Mat_Shared_StoneDark")) return "Mat_Vault_StoneDark";
  if (clean.startsWith("Mat_Shared_IronDark")) return "Mat_Vault_IronDark";
  return clean;
}

function buildVaultInstanceMaterial(
  source: THREE.MeshStandardMaterial,
  theme: VaultChamberTheme,
  intensity: number,
  state: VaultChamberMaterialState,
): MeshStandardNodeMaterial {
  const baseName = normalizeMaterialBaseName(source.name);

  if (baseName === "Mat_Vault_LanternGlass") {
    const glass = new MeshStandardNodeMaterial({
      name: source.name,
      color: theme.lanternColor,
      emissive: theme.lanternEmissive,
      emissiveIntensity: 3.4 * intensity,
      roughness: 0.2,
      metalness: 0,
      toneMapped: false,
    });
    glass.userData = { ...source.userData, vaultChamberCloned: true };
    return glass;
  }

  if (baseName === "Mat_Vault_AccentTrim") {
    const trimTheme: OutskirtsMaterialTheme = {
      color: theme.trimColor,
      roughness: 0.5,
      metalness: 0.68,
      bumpScale: 0.012,
      normalScale: 0.2,
      grainPattern: "metal",
      surfacePattern: "metal",
      uvRepeat: [1.0, 1.0],
    };
    const pbr = getOutskirtsPbrTextures(`Vault_AccentTrim_${state.color}`, trimTheme);
    const trimMat = new MeshStandardNodeMaterial({
      name: source.name,
      color: pbr ? "#ffffff" : theme.trimColor,
      map: pbr ? pbr.map : source.map,
      normalMap: pbr ? pbr.normalMap : source.normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
      roughness: 0.5,
      roughnessMap: pbr ? pbr.roughnessMap : source.roughnessMap,
      metalness: 0.68,
      aoMap: source.aoMap,
      aoMapIntensity: source.aoMap ? 0.92 : source.aoMapIntensity,
      emissive: theme.lanternEmissive,
      emissiveIntensity: state.isOccupiedByActiveHero ? 0.24 : state.isAccessible ? 0.14 : 0.08,
    });
    trimMat.emissiveNode = buildFourLanternEmissiveNode(
      pbr ? pbr.map : null,
      theme.trimColor,
      theme.lightmapTint,
      0.52 * intensity,
    );
    trimMat.userData = { ...source.userData, vaultChamberCloned: true };
    return trimMat;
  }

  const preset = VAULT_SURFACE_PRESETS[baseName] ?? VAULT_SURFACE_PRESETS.Mat_Vault_StoneMid;
  const pbr = getOutskirtsPbrTextures(preset.key, presetToOutskirtsTheme(preset));

  const nodeMat = new MeshStandardNodeMaterial({
    name: source.name,
    color: pbr ? "#ffffff" : preset.color,
    map: pbr ? pbr.map : source.map,
    normalMap: pbr ? pbr.normalMap : source.normalMap,
    normalScale: new THREE.Vector2(preset.normalScale, preset.normalScale),
    roughness: preset.roughness,
    roughnessMap: pbr ? pbr.roughnessMap : source.roughnessMap,
    metalness: preset.metalness,
    aoMap: source.aoMap,
    aoMapIntensity: source.aoMap ? 0.95 : source.aoMapIntensity,
    emissive: theme.lightmapTint,
    emissiveIntensity: preset.lanternBounce * intensity,
  });
  nodeMat.emissiveNode = buildFourLanternEmissiveNode(
    pbr ? pbr.map : null,
    preset.color,
    theme.lightmapTint,
    preset.lanternBounce * 0.62 * intensity,
  );
  nodeMat.userData = { ...source.userData, vaultChamberCloned: true };
  return nodeMat;
}

function updateExistingVaultMaterial(
  mat: THREE.MeshStandardMaterial | MeshStandardNodeMaterial,
  theme: VaultChamberTheme,
  intensity: number,
  state: VaultChamberMaterialState,
): void {
  const baseName = normalizeMaterialBaseName(mat.name);

  if (baseName === "Mat_Vault_LanternGlass") {
    mat.color.set(theme.lanternColor);
    mat.emissive.set(theme.lanternEmissive);
    mat.emissiveIntensity = 3.4 * intensity;
    mat.needsUpdate = true;
    return;
  }

  if (baseName === "Mat_Vault_AccentTrim") {
    mat.emissive.set(theme.lanternEmissive);
    mat.emissiveIntensity = state.isOccupiedByActiveHero ? 0.24 : state.isAccessible ? 0.14 : 0.08;
    if (mat instanceof MeshStandardNodeMaterial) {
      const trimTheme: OutskirtsMaterialTheme = {
        color: theme.trimColor,
        roughness: 0.5,
        metalness: 0.68,
        bumpScale: 0.012,
        normalScale: 0.2,
        grainPattern: "metal",
        surfacePattern: "metal",
        uvRepeat: [1.0, 1.0],
      };
      const pbr = getOutskirtsPbrTextures(`Vault_AccentTrim_${state.color}`, trimTheme);
      if (pbr) mat.map = pbr.map;
      mat.emissiveNode = buildFourLanternEmissiveNode(
        pbr ? pbr.map : null,
        theme.trimColor,
        theme.lightmapTint,
        0.52 * intensity,
      );
    }
    mat.needsUpdate = true;
    return;
  }

  const preset = VAULT_SURFACE_PRESETS[baseName] ?? VAULT_SURFACE_PRESETS.Mat_Vault_StoneMid;
  mat.emissive.set(theme.lightmapTint);
  mat.emissiveIntensity = preset.lanternBounce * intensity;
  if (mat instanceof MeshStandardNodeMaterial) {
    const pbr = getOutskirtsPbrTextures(preset.key, presetToOutskirtsTheme(preset));
    mat.emissiveNode = buildFourLanternEmissiveNode(
      pbr ? pbr.map : null,
      preset.color,
      theme.lightmapTint,
      preset.lanternBounce * 0.62 * intensity,
    );
  }
  mat.needsUpdate = true;
}

/**
 * Aplica texturas PBR reais (pedra cinza medieval, carvalho envelhecido e ferro forjado)
 * e iluminação direcional analítica dos 4 lampiões (via TSL, zero PointLights extras)
 * sobre uma instância clonada de `camara-cripta.glb`.
 */
export function applyVaultChamberMaterials(
  root: THREE.Object3D,
  state: VaultChamberMaterialState,
): void {
  const theme = VAULT_CHAMBER_THEMES[state.color];
  const intensity = getIntensityMultiplier(state);
  const convertedMap = new Map<THREE.Material, THREE.Material>();

  const processMat = (entry: THREE.Material): THREE.Material => {
    if (entry instanceof MeshStandardNodeMaterial && entry.userData.vaultChamberCloned === true) {
      updateExistingVaultMaterial(entry, theme, intensity, state);
      return entry;
    }
    if (!(entry instanceof THREE.MeshStandardMaterial)) return entry;
    if (entry.userData.vaultChamberCloned === true) {
      updateExistingVaultMaterial(entry, theme, intensity, state);
      return entry;
    }
    const existing = convertedMap.get(entry);
    if (existing) return existing;
    const built = buildVaultInstanceMaterial(entry, theme, intensity, state);
    convertedMap.set(entry, built);
    return built;
  };

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const current: unknown = node.material;
    if (Array.isArray(current)) {
      const nextMaterials: THREE.Material[] = [];
      for (const item of current) {
        if (item instanceof THREE.Material) {
          nextMaterials.push(processMat(item));
        }
      }
      node.material = nextMaterials;
    } else if (current instanceof THREE.Material) {
      node.material = processMat(current);
    }
  });
}

export function disposeVaultChamberMaterials(root: THREE.Object3D): void {
  const disposed = new Set<THREE.Material>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const current: unknown = node.material;
    const list: unknown[] = Array.isArray(current) ? current : [current];
    for (const item of list) {
      if (
        item instanceof THREE.Material &&
        item.userData.vaultChamberCloned === true &&
        !disposed.has(item)
      ) {
        disposed.add(item);
        item.dispose();
      }
    }
  });
}

export function computeVaultChamberScale(boundsWidth: number): number {
  if (!Number.isFinite(boundsWidth) || boundsWidth <= 0) return 1;
  return Number((boundsWidth / VAULT_CHAMBER_BASE_SIZE).toFixed(4));
}

/**
 * Calcula a zona de exclusão para o layout de outskirts cobrindo o footprint
 * completo da câmara 3D + os dois alçapões monumentais abertos em -X/+X.
 */
export function computeVaultChamberExclusionZone(
  vaultId: string,
  bounds: Pick<ZoneWorldBounds, "center" | "width" | "depth">,
): OutskirtsExclusionZone {
  const scale = computeVaultChamberScale(bounds.width);
  const halfW = bounds.width / 2 + VAULT_CHAMBER_HATCH_EXTENT_X * scale;
  const halfD = bounds.depth / 2 + VAULT_CHAMBER_CLEARANCE_Z * scale;
  return {
    id: `vault:${vaultId}`,
    minX: Number((bounds.center[0] - halfW).toFixed(4)),
    maxX: Number((bounds.center[0] + halfW).toFixed(4)),
    minZ: Number((bounds.center[2] - halfD).toFixed(4)),
    maxZ: Number((bounds.center[2] + halfD).toFixed(4)),
  };
}
