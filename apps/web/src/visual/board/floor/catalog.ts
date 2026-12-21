import { FLOOR_CATEGORIES, MATERIAL_FAMILIES, parseFloorManifest } from "./manifestParser.ts";
import type {
  FloorCategory,
  FloorTextureManifest,
  FloorVariantMetrics,
  FloorVariantSpec,
  MaterialFamily,
} from "./types.ts";

export { FLOOR_CATEGORIES, MATERIAL_FAMILIES, parseFloorManifest };

export const FLOOR_MANIFEST_PUBLIC_PATH = "/textures/floor/manifest.json" as const;

export const RESERVED_FLOOR_VARIANT_IDS = [
  "street_cobble_dry",
  "street_cobble_moss",
  "street_cobble_cracked",
  "street_cobble_damp",
  "street_earth_gravel",
  "building_wood_dark",
  "building_wood_worn",
  "building_stone_flagstone",
  "building_stone_straw",
  "vault_carved_slate",
  "corridor_worn_brick",
  "exit_sanctum_stone",
] as const;

export const RESERVED_FLOOR_DECAL_IDS = [
  "decal_puddle",
  "decal_moss_patch",
  "decal_cracks",
  "decal_soot",
  "decal_leaves",
  "decal_cart_tracks",
] as const;

function makeVariant(
  id: (typeof RESERVED_FLOOR_VARIANT_IDS)[number],
  category: FloorCategory,
  materialFamily: MaterialFamily,
  weight: number,
  allowMirror: boolean,
  metrics: FloorVariantMetrics,
): FloorVariantSpec {
  return {
    id,
    category,
    materialFamily,
    weight,
    allowMirror,
    albedo: `/textures/floor/${id}_albedo.webp`,
    normal: `/textures/floor/${id}_normal.webp`,
    roughness: `/textures/floor/${id}_roughness.webp`,
    metrics,
  };
}

/**
 * Manifesto padrão canônico com exatamente as 12 variantes de piso e 6 decalques
 * do Contrato Compartilhado.
 */
export const DEFAULT_FLOOR_MANIFEST: FloorTextureManifest = {
  version: 1,
  resolution: 1024,
  decalResolution: 512,
  texelScaleMeters: 2.5,
  variants: [
    makeVariant("street_cobble_dry", "street", "cobblestone", 1.0, true, {
      meanLuminance: 0.28,
      meanSaturation: 0.14,
      maxEdgeSeamDelta: 4.0,
    }),
    makeVariant("street_cobble_moss", "street", "cobblestone", 0.9, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.18,
      maxEdgeSeamDelta: 4.4,
    }),
    makeVariant("street_cobble_cracked", "street", "cobblestone", 0.9, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.13,
      maxEdgeSeamDelta: 4.2,
    }),
    makeVariant("street_cobble_damp", "street", "cobblestone", 0.85, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.15,
      maxEdgeSeamDelta: 4.1,
    }),
    makeVariant("street_earth_gravel", "street", "packed-earth", 0.75, true, {
      meanLuminance: 0.29,
      meanSaturation: 0.17,
      maxEdgeSeamDelta: 3.8,
    }),
    makeVariant("building_wood_dark", "building", "wood-planks", 1.0, true, {
      meanLuminance: 0.23,
      meanSaturation: 0.2,
      maxEdgeSeamDelta: 3.9,
    }),
    makeVariant("building_wood_worn", "building", "wood-planks", 0.9, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.19,
      maxEdgeSeamDelta: 4.3,
    }),
    makeVariant("building_stone_flagstone", "building", "interior-stone", 1.0, true, {
      meanLuminance: 0.26,
      meanSaturation: 0.12,
      maxEdgeSeamDelta: 3.7,
    }),
    makeVariant("building_stone_straw", "building", "interior-stone", 0.85, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.18,
      maxEdgeSeamDelta: 4.5,
    }),
    makeVariant("vault_carved_slate", "vault", "carved-stone", 1.0, true, {
      meanLuminance: 0.21,
      meanSaturation: 0.11,
      maxEdgeSeamDelta: 3.5,
    }),
    makeVariant("corridor_worn_brick", "corridor", "carved-stone", 1.0, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.16,
      maxEdgeSeamDelta: 4.1,
    }),
    makeVariant("exit_sanctum_stone", "exit", "carved-stone", 1.0, false, {
      meanLuminance: 0.27,
      meanSaturation: 0.14,
      maxEdgeSeamDelta: 3.6,
    }),
  ],
  decals: [
    {
      id: "decal_puddle",
      allowedCategories: ["street", "corridor", "spawn"],
      albedo: "/textures/floor/decals/decal_puddle.webp",
      minScale: 0.25,
      maxScale: 0.55,
      opacity: 0.65,
    },
    {
      id: "decal_moss_patch",
      allowedCategories: ["street", "corridor", "vault", "spawn", "exit"],
      albedo: "/textures/floor/decals/decal_moss_patch.webp",
      minScale: 0.25,
      maxScale: 0.55,
      opacity: 0.6,
    },
    {
      id: "decal_cracks",
      allowedCategories: ["street", "building", "corridor", "vault", "spawn", "exit"],
      albedo: "/textures/floor/decals/decal_cracks.webp",
      minScale: 0.25,
      maxScale: 0.5,
      opacity: 0.55,
    },
    {
      id: "decal_soot",
      allowedCategories: ["street", "building", "corridor", "vault", "spawn"],
      albedo: "/textures/floor/decals/decal_soot.webp",
      minScale: 0.25,
      maxScale: 0.5,
      opacity: 0.55,
    },
    {
      id: "decal_leaves",
      allowedCategories: ["street", "spawn", "exit"],
      albedo: "/textures/floor/decals/decal_leaves.webp",
      minScale: 0.28,
      maxScale: 0.55,
      opacity: 0.65,
    },
    {
      id: "decal_cart_tracks",
      allowedCategories: ["street", "spawn"],
      albedo: "/textures/floor/decals/decal_cart_tracks.webp",
      minScale: 0.35,
      maxScale: 0.6,
      opacity: 0.5,
    },
  ],
};

/**
 * Retorna o pool de variantes elegíveis para uma categoria (e família opcional de cômodo).
 * Zonas `spawn` herdam o pool de `street` caso não existam variantes dedicadas de `spawn`.
 */
export function getEligibleVariantsForCategory(
  category: FloorCategory,
  manifest: FloorTextureManifest = DEFAULT_FLOOR_MANIFEST,
  materialFamily?: MaterialFamily,
): readonly FloorVariantSpec[] {
  if (category === "building" && materialFamily) {
    const exactFamily = manifest.variants.filter(
      (v) => v.category === "building" && v.materialFamily === materialFamily,
    );
    if (exactFamily.length > 0) {
      return exactFamily;
    }
  }

  const direct = manifest.variants.filter((v) => v.category === category);
  if (direct.length > 0) {
    return direct;
  }

  if (category === "spawn") {
    const streetPool = manifest.variants.filter((v) => v.category === "street");
    if (streetPool.length > 0) {
      return streetPool;
    }
  }

  if (category === "vault" || category === "corridor" || category === "exit") {
    const carvedPool = manifest.variants.filter((v) => v.materialFamily === "carved-stone");
    if (carvedPool.length > 0) {
      return carvedPool;
    }
  }

  return manifest.variants;
}
