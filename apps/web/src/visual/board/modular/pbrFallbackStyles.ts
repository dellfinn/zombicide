import type { FloorCategory, MaterialFamily } from "./contractTypes.ts";

export interface FallbackMaterialStyle {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
}

const FALLBACK_BY_FAMILY: Readonly<Record<MaterialFamily, FallbackMaterialStyle>> = {
  cobblestone: { color: "#58534b", roughness: 0.86, metalness: 0.04 },
  "packed-earth": { color: "#5c4e3f", roughness: 0.91, metalness: 0.02 },
  "wood-planks": { color: "#4c3828", roughness: 0.78, metalness: 0.04 },
  "interior-stone": { color: "#52504c", roughness: 0.84, metalness: 0.05 },
  "carved-stone": { color: "#45484f", roughness: 0.8, metalness: 0.08 },
};

const FALLBACK_BY_CATEGORY: Readonly<Record<FloorCategory, FallbackMaterialStyle>> = {
  street: { color: "#58534b", roughness: 0.86, metalness: 0.04 },
  building: { color: "#4f3d2d", roughness: 0.8, metalness: 0.04 },
  corridor: { color: "#534a44", roughness: 0.85, metalness: 0.05 },
  vault: { color: "#43464e", roughness: 0.79, metalness: 0.08 },
  spawn: { color: "#564d44", roughness: 0.88, metalness: 0.04 },
  exit: { color: "#4c4e4a", roughness: 0.76, metalness: 0.08 },
};

const FALLBACK_BY_VARIANT_ID: Readonly<Record<string, FallbackMaterialStyle>> = {
  street_cobble_dry: { color: "#5b554c", roughness: 0.88, metalness: 0.04 },
  street_cobble_moss: { color: "#4c5244", roughness: 0.86, metalness: 0.03 },
  street_cobble_cracked: { color: "#534e47", roughness: 0.89, metalness: 0.04 },
  street_cobble_damp: { color: "#474540", roughness: 0.62, metalness: 0.07 },
  street_earth_gravel: { color: "#5c4e3f", roughness: 0.92, metalness: 0.02 },
  building_wood_dark: { color: "#463324", roughness: 0.78, metalness: 0.04 },
  building_wood_worn: { color: "#56412f", roughness: 0.82, metalness: 0.03 },
  building_stone_flagstone: { color: "#53514d", roughness: 0.84, metalness: 0.05 },
  building_stone_straw: { color: "#5e5543", roughness: 0.88, metalness: 0.03 },
  vault_carved_slate: { color: "#3f444c", roughness: 0.78, metalness: 0.09 },
  corridor_worn_brick: { color: "#5a4740", roughness: 0.86, metalness: 0.04 },
  exit_sanctum_stone: { color: "#51524c", roughness: 0.76, metalness: 0.08 },
};

export function resolveFallbackMaterialStyle(
  variantId: string,
  category?: FloorCategory,
  family?: MaterialFamily,
): FallbackMaterialStyle {
  if (variantId in FALLBACK_BY_VARIANT_ID) {
    return FALLBACK_BY_VARIANT_ID[variantId];
  }
  if (family && family in FALLBACK_BY_FAMILY) {
    return FALLBACK_BY_FAMILY[family];
  }
  if (category && category in FALLBACK_BY_CATEGORY) {
    return FALLBACK_BY_CATEGORY[category];
  }
  return FALLBACK_BY_CATEGORY.street;
}
