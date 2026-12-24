import * as THREE from "three";

export type VaultChamberColor = "yellow" | "violet";

export interface VaultChamberTheme {
  readonly title: string;
  readonly accent: string;
  readonly rim: string;
  readonly floor: string;
  readonly trimColor: string;
  readonly lanternColor: string;
  readonly lanternEmissive: string;
  readonly floorGlowColor: string;
  readonly stoneEmissive: string;
}

export const VAULT_CHAMBER_MODEL_PATH = "pecas/camara-cripta.glb";
export const VAULT_CHAMBER_BASE_SIZE = 3.1;
export const VAULT_CHAMBER_ROTATION_Y = -Math.PI / 2;

export const VAULT_CHAMBER_THEMES: Readonly<Record<VaultChamberColor, VaultChamberTheme>> = {
  yellow: {
    title: "Cripta Amarela",
    accent: "#e5b93b",
    rim: "#7c5f1e",
    floor: "#231e19",
    trimColor: "#b88a36",
    lanternColor: "#ffbe45",
    lanternEmissive: "#ff9a1f",
    floorGlowColor: "#ff9e2c",
    stoneEmissive: "#4a2c0a",
  },
  violet: {
    title: "Cripta Violeta",
    accent: "#b576ec",
    rim: "#563274",
    floor: "#1e1a24",
    trimColor: "#5e3d7a",
    lanternColor: "#dc82ff",
    lanternEmissive: "#b942ff",
    floorGlowColor: "#b44cff",
    stoneEmissive: "#351159",
  },
};

export interface VaultChamberMaterialState {
  readonly color: VaultChamberColor;
  readonly isAccessible: boolean;
  readonly isOccupiedByActiveHero: boolean;
}

function getIntensityMultiplier(state: VaultChamberMaterialState): number {
  if (state.isOccupiedByActiveHero) return 1.35;
  if (state.isAccessible) return 1.12;
  return 0.85;
}

function ensureClonedMaterial(
  mat: THREE.Material,
  clonedMap: Map<THREE.Material, THREE.Material>,
): THREE.Material {
  if (mat.userData.vaultChamberCloned === true) return mat;
  const existing = clonedMap.get(mat);
  if (existing) return existing;
  const copy = mat.clone();
  copy.userData = { ...mat.userData, vaultChamberCloned: true };
  clonedMap.set(mat, copy);
  return copy;
}

function styleVaultMaterial(
  mat: THREE.Material,
  theme: VaultChamberTheme,
  intensity: number,
  state: VaultChamberMaterialState,
): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  const name = mat.name;

  if (name.startsWith("Mat_Vault_LanternGlass")) {
    mat.color.set(theme.lanternColor);
    mat.emissive.set(theme.lanternEmissive);
    mat.emissiveIntensity = 3.0 * intensity;
    mat.roughness = 0.24;
    mat.metalness = 0;
    mat.needsUpdate = true;
    return;
  }

  if (name.startsWith("Mat_Vault_AccentTrim")) {
    mat.color.set(theme.trimColor);
    mat.emissive.set(theme.lanternEmissive);
    mat.emissiveIntensity = state.isOccupiedByActiveHero ? 0.22 : state.isAccessible ? 0.12 : 0.04;
    mat.needsUpdate = true;
    return;
  }

  if (name.startsWith("Mat_Vault_StoneMid") || name.startsWith("Mat_Vault_StoneAlt")) {
    mat.emissive.set(theme.stoneEmissive);
    mat.emissiveIntensity = 0.34 * intensity;
    mat.needsUpdate = true;
  }
}

/**
 * Aplica a paleta da Cripta Amarela ou Violeta sobre uma instância clonada de
 * `camara-cripta.glb`, clonando materiais por instância para preservar isolamento
 * entre as duas câmaras sem adicionar PointLights extras na cena.
 */
export function applyVaultChamberMaterials(
  root: THREE.Object3D,
  state: VaultChamberMaterialState,
): void {
  const theme = VAULT_CHAMBER_THEMES[state.color];
  const intensity = getIntensityMultiplier(state);
  const clonedMap = new Map<THREE.Material, THREE.Material>();

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.material) return;
    if (Array.isArray(node.material)) {
      const next = node.material.map((entry) => {
        const cloned = ensureClonedMaterial(entry, clonedMap);
        styleVaultMaterial(cloned, theme, intensity, state);
        return cloned;
      });
      node.material = next;
    } else {
      const cloned = ensureClonedMaterial(node.material, clonedMap);
      styleVaultMaterial(cloned, theme, intensity, state);
      node.material = cloned;
    }
  });
}

export function disposeVaultChamberMaterials(root: THREE.Object3D): void {
  const disposed = new Set<THREE.Material>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.material) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of list) {
      if (mat.userData.vaultChamberCloned === true && !disposed.has(mat)) {
        disposed.add(mat);
        mat.dispose();
      }
    }
  });
}

export function computeVaultChamberScale(boundsWidth: number): number {
  if (!Number.isFinite(boundsWidth) || boundsWidth <= 0) return 1;
  return Number((boundsWidth / VAULT_CHAMBER_BASE_SIZE).toFixed(4));
}
