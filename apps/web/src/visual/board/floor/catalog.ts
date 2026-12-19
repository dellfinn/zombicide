import type {
  FloorCategory,
  FloorDecalSpec,
  FloorTextureManifest,
  FloorVariantMetrics,
  FloorVariantSpec,
  MaterialFamily,
} from './types.ts'

export const FLOOR_MANIFEST_PUBLIC_PATH = '/textures/floor/manifest.json' as const

export const FLOOR_CATEGORIES: readonly FloorCategory[] = [
  'street',
  'building',
  'corridor',
  'vault',
  'spawn',
  'exit',
]

export const MATERIAL_FAMILIES: readonly MaterialFamily[] = [
  'cobblestone',
  'packed-earth',
  'wood-planks',
  'interior-stone',
  'carved-stone',
]

const FLOOR_CATEGORY_SET: ReadonlySet<string> = new Set(FLOOR_CATEGORIES)
const MATERIAL_FAMILY_SET: ReadonlySet<string> = new Set(MATERIAL_FAMILIES)

export const RESERVED_FLOOR_VARIANT_IDS = [
  'street_cobble_dry',
  'street_cobble_moss',
  'street_cobble_cracked',
  'street_cobble_damp',
  'street_earth_gravel',
  'building_wood_dark',
  'building_wood_worn',
  'building_stone_flagstone',
  'building_stone_straw',
  'vault_carved_slate',
  'corridor_worn_brick',
  'exit_sanctum_stone',
] as const

export const RESERVED_FLOOR_DECAL_IDS = [
  'decal_puddle',
  'decal_moss_patch',
  'decal_cracks',
  'decal_soot',
  'decal_leaves',
  'decal_cart_tracks',
] as const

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
  }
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
    // street (5 variantes)
    makeVariant('street_cobble_dry', 'street', 'cobblestone', 1.0, true, {
      meanLuminance: 0.28,
      meanSaturation: 0.14,
      maxEdgeSeamDelta: 4.0,
    }),
    makeVariant('street_cobble_moss', 'street', 'cobblestone', 0.9, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.18,
      maxEdgeSeamDelta: 4.4,
    }),
    makeVariant('street_cobble_cracked', 'street', 'cobblestone', 0.9, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.13,
      maxEdgeSeamDelta: 4.2,
    }),
    makeVariant('street_cobble_damp', 'street', 'cobblestone', 0.85, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.15,
      maxEdgeSeamDelta: 4.1,
    }),
    makeVariant('street_earth_gravel', 'street', 'packed-earth', 0.75, true, {
      meanLuminance: 0.29,
      meanSaturation: 0.17,
      maxEdgeSeamDelta: 3.8,
    }),

    // building (4 variantes — wood-planks & interior-stone)
    makeVariant('building_wood_dark', 'building', 'wood-planks', 1.0, true, {
      meanLuminance: 0.23,
      meanSaturation: 0.2,
      maxEdgeSeamDelta: 3.9,
    }),
    makeVariant('building_wood_worn', 'building', 'wood-planks', 0.9, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.19,
      maxEdgeSeamDelta: 4.3,
    }),
    makeVariant('building_stone_flagstone', 'building', 'interior-stone', 1.0, true, {
      meanLuminance: 0.26,
      meanSaturation: 0.12,
      maxEdgeSeamDelta: 3.7,
    }),
    makeVariant('building_stone_straw', 'building', 'interior-stone', 0.85, true, {
      meanLuminance: 0.27,
      meanSaturation: 0.18,
      maxEdgeSeamDelta: 4.5,
    }),

    // vault / corridor / exit (3 variantes — carved-stone)
    makeVariant('vault_carved_slate', 'vault', 'carved-stone', 1.0, true, {
      meanLuminance: 0.21,
      meanSaturation: 0.11,
      maxEdgeSeamDelta: 3.5,
    }),
    makeVariant('corridor_worn_brick', 'corridor', 'carved-stone', 1.0, true, {
      meanLuminance: 0.25,
      meanSaturation: 0.16,
      maxEdgeSeamDelta: 4.1,
    }),
    makeVariant('exit_sanctum_stone', 'exit', 'carved-stone', 1.0, false, {
      meanLuminance: 0.27,
      meanSaturation: 0.14,
      maxEdgeSeamDelta: 3.6,
    }),
  ],
  decals: [
    {
      id: 'decal_puddle',
      allowedCategories: ['street', 'corridor', 'spawn'],
      albedo: '/textures/floor/decals/decal_puddle.webp',
      minScale: 0.25,
      maxScale: 0.55,
      opacity: 0.65,
    },
    {
      id: 'decal_moss_patch',
      allowedCategories: ['street', 'corridor', 'vault', 'spawn', 'exit'],
      albedo: '/textures/floor/decals/decal_moss_patch.webp',
      minScale: 0.25,
      maxScale: 0.55,
      opacity: 0.6,
    },
    {
      id: 'decal_cracks',
      allowedCategories: ['street', 'building', 'corridor', 'vault', 'spawn', 'exit'],
      albedo: '/textures/floor/decals/decal_cracks.webp',
      minScale: 0.25,
      maxScale: 0.5,
      opacity: 0.55,
    },
    {
      id: 'decal_soot',
      allowedCategories: ['street', 'building', 'corridor', 'vault', 'spawn'],
      albedo: '/textures/floor/decals/decal_soot.webp',
      minScale: 0.25,
      maxScale: 0.5,
      opacity: 0.55,
    },
    {
      id: 'decal_leaves',
      allowedCategories: ['street', 'spawn', 'exit'],
      albedo: '/textures/floor/decals/decal_leaves.webp',
      minScale: 0.28,
      maxScale: 0.55,
      opacity: 0.65,
    },
    {
      id: 'decal_cart_tracks',
      allowedCategories: ['street', 'spawn'],
      albedo: '/textures/floor/decals/decal_cart_tracks.webp',
      minScale: 0.35,
      maxScale: 0.6,
      opacity: 0.5,
    },
  ],
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertNonEmptyString(value: unknown, fieldPath: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser uma string não vazia.`)
  }
  return value.trim()
}

function assertPositiveInteger(value: unknown, fieldPath: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um inteiro positivo.`)
  }
  return value
}

function assertPositiveFiniteNumber(value: unknown, fieldPath: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um número finito positivo.`)
  }
  return value
}

function assertFloorCategory(value: unknown, fieldPath: string): FloorCategory {
  if (typeof value !== 'string' || !FLOOR_CATEGORY_SET.has(value)) {
    throw new Error(
      `Manifesto inválido: "${fieldPath}" contém categoria desconhecida ("${String(value)}").`,
    )
  }
  return value as FloorCategory
}

function assertMaterialFamily(value: unknown, fieldPath: string): MaterialFamily {
  if (typeof value !== 'string' || !MATERIAL_FAMILY_SET.has(value)) {
    throw new Error(
      `Manifesto inválido: "${fieldPath}" contém família de material desconhecida ("${String(value)}").`,
    )
  }
  return value as MaterialFamily
}

function parseMetrics(raw: unknown, fieldPath: string): FloorVariantMetrics {
  if (!isPlainObject(raw)) {
    throw new Error(`Manifesto inválido: "${fieldPath}" deve ser um objeto.`)
  }
  const meanLuminance = raw.meanLuminance
  const meanSaturation = raw.meanSaturation
  const maxEdgeSeamDelta = raw.maxEdgeSeamDelta

  if (
    typeof meanLuminance !== 'number' ||
    !Number.isFinite(meanLuminance) ||
    meanLuminance < 0 ||
    meanLuminance > 1
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.meanLuminance" deve estar em [0, 1].`)
  }
  if (
    typeof meanSaturation !== 'number' ||
    !Number.isFinite(meanSaturation) ||
    meanSaturation < 0 ||
    meanSaturation > 1
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.meanSaturation" deve estar em [0, 1].`)
  }
  if (
    typeof maxEdgeSeamDelta !== 'number' ||
    !Number.isFinite(maxEdgeSeamDelta) ||
    maxEdgeSeamDelta < 0
  ) {
    throw new Error(`Manifesto inválido: "${fieldPath}.maxEdgeSeamDelta" deve ser >= 0.`)
  }

  return { meanLuminance, meanSaturation, maxEdgeSeamDelta }
}

/**
 * Valida rigorosamente um objeto JSON de manifesto de texturas de piso,
 * garantindo schema íntegro e IDs únicos de variantes e decalques.
 */
export function parseFloorManifest(raw: unknown): FloorTextureManifest {
  if (!isPlainObject(raw)) {
    throw new Error('Manifesto inválido: raiz deve ser um objeto JSON.')
  }

  const version = assertPositiveInteger(raw.version, 'version')
  const resolution = assertPositiveInteger(raw.resolution, 'resolution')
  const decalResolution = assertPositiveInteger(raw.decalResolution, 'decalResolution')
  const texelScaleMeters = assertPositiveFiniteNumber(raw.texelScaleMeters, 'texelScaleMeters')

  if (!Array.isArray(raw.variants) || raw.variants.length === 0) {
    throw new Error('Manifesto inválido: "variants" deve ser um array não vazio.')
  }
  if (!Array.isArray(raw.decals)) {
    throw new Error('Manifesto inválido: "decals" deve ser um array.')
  }

  const seenVariantIds = new Set<string>()
  const variants: FloorVariantSpec[] = []

  for (let i = 0; i < raw.variants.length; i++) {
    const entry = raw.variants[i]
    const prefix = `variants[${i}]`
    if (!isPlainObject(entry)) {
      throw new Error(`Manifesto inválido: "${prefix}" deve ser um objeto.`)
    }

    const id = assertNonEmptyString(entry.id, `${prefix}.id`)
    if (seenVariantIds.has(id)) {
      throw new Error(`Manifesto inválido: ID de variante duplicado "${id}".`)
    }
    seenVariantIds.add(id)

    const category = assertFloorCategory(entry.category, `${prefix}.category`)
    const materialFamily = assertMaterialFamily(entry.materialFamily, `${prefix}.materialFamily`)
    const weight = assertPositiveFiniteNumber(entry.weight, `${prefix}.weight`)
    if (typeof entry.allowMirror !== 'boolean') {
      throw new Error(`Manifesto inválido: "${prefix}.allowMirror" deve ser booleano.`)
    }
    const albedo = assertNonEmptyString(entry.albedo, `${prefix}.albedo`)
    const normal = assertNonEmptyString(entry.normal, `${prefix}.normal`)
    const roughness = assertNonEmptyString(entry.roughness, `${prefix}.roughness`)
    const metrics =
      entry.metrics !== undefined ? parseMetrics(entry.metrics, `${prefix}.metrics`) : undefined

    variants.push({
      id,
      category,
      materialFamily,
      weight,
      allowMirror: entry.allowMirror,
      albedo,
      normal,
      roughness,
      ...(metrics ? { metrics } : {}),
    })
  }

  const seenDecalIds = new Set<string>()
  const decals: FloorDecalSpec[] = []

  for (let i = 0; i < raw.decals.length; i++) {
    const entry = raw.decals[i]
    const prefix = `decals[${i}]`
    if (!isPlainObject(entry)) {
      throw new Error(`Manifesto inválido: "${prefix}" deve ser um objeto.`)
    }

    const id = assertNonEmptyString(entry.id, `${prefix}.id`)
    if (seenDecalIds.has(id)) {
      throw new Error(`Manifesto inválido: ID de decalque duplicado "${id}".`)
    }
    seenDecalIds.add(id)

    if (!Array.isArray(entry.allowedCategories) || entry.allowedCategories.length === 0) {
      throw new Error(
        `Manifesto inválido: "${prefix}.allowedCategories" deve ser um array não vazio.`,
      )
    }
    const allowedCategories: FloorCategory[] = []
    const seenCats = new Set<FloorCategory>()
    for (let j = 0; j < entry.allowedCategories.length; j++) {
      const cat = assertFloorCategory(
        entry.allowedCategories[j],
        `${prefix}.allowedCategories[${j}]`,
      )
      if (!seenCats.has(cat)) {
        seenCats.add(cat)
        allowedCategories.push(cat)
      }
    }

    const albedo = assertNonEmptyString(entry.albedo, `${prefix}.albedo`)
    const minScale = assertPositiveFiniteNumber(entry.minScale, `${prefix}.minScale`)
    const maxScale = assertPositiveFiniteNumber(entry.maxScale, `${prefix}.maxScale`)
    if (maxScale < minScale) {
      throw new Error(`Manifesto inválido: "${prefix}.maxScale" deve ser >= minScale.`)
    }
    const opacity = assertPositiveFiniteNumber(entry.opacity, `${prefix}.opacity`)
    if (opacity > 1) {
      throw new Error(`Manifesto inválido: "${prefix}.opacity" deve estar em (0, 1].`)
    }

    decals.push({
      id,
      allowedCategories,
      albedo,
      minScale,
      maxScale,
      opacity,
    })
  }

  return {
    version,
    resolution,
    decalResolution,
    texelScaleMeters,
    variants,
    decals,
  }
}

/**
 * Retorna o pool de variantes elegíveis para uma categoria (e família opcional de cômodo).
 * Zonas `spawn` herdam o pool de `street` caso não existam variantes dedicadas de `spawn`.
 */
export function getEligibleVariantsForCategory(
  category: FloorCategory,
  manifest: FloorTextureManifest = DEFAULT_FLOOR_MANIFEST,
  materialFamily?: MaterialFamily,
): readonly FloorVariantSpec[] {
  if (category === 'building' && materialFamily) {
    const exactFamily = manifest.variants.filter(
      v => v.category === 'building' && v.materialFamily === materialFamily,
    )
    if (exactFamily.length > 0) {
      return exactFamily
    }
  }

  const direct = manifest.variants.filter(v => v.category === category)
  if (direct.length > 0) {
    return direct
  }

  if (category === 'spawn') {
    const streetPool = manifest.variants.filter(v => v.category === 'street')
    if (streetPool.length > 0) {
      return streetPool
    }
  }

  if (category === 'vault' || category === 'corridor' || category === 'exit') {
    const carvedPool = manifest.variants.filter(v => v.materialFamily === 'carved-stone')
    if (carvedPool.length > 0) {
      return carvedPool
    }
  }

  return manifest.variants
}
