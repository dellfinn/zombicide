import type {
  BoardGridMetrics,
  BoardTileData,
  DisposableTexture,
  QuarterTurn,
  WorldVec3,
} from '../types'

export type {
  BoardGridMetrics,
  BoardTileData,
  DisposableTexture,
  QuarterTurn,
  WorldVec3,
}

/** Superfície caminhável principal do tabuleiro (idêntico a BOARD_SURFACE_Y). */
export const FLOOR_SURFACE_Y = 0

/** Cota vertical fixa da camada de decalques (Camada 2). */
export const FLOOR_DECAL_Y = 0.004

/** Cota máxima permitida para soleiras, degraus e frisos de piso (Camada 3). */
export const FLOOR_TRANSITION_MAX_Y = 0.016

/** Limite inferior reservado para overlays de navegação (estritamente acima de FLOOR_TRANSITION_MAX_Y). */
export const FLOOR_NAVIGATION_OVERLAY_MIN_Y = 0.02

/** Diretório público padrão dos assets PBR de piso. */
export const FLOOR_TEXTURES_BASE_PATH = '/textures/floor'

/** Caminho canônico do manifesto de texturas de piso. */
export const FLOOR_MANIFEST_PATH = '/textures/floor/manifest.json'

/** IDs reservados das 12 variantes PBR de piso (Contrato Compartilhado). */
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

/** IDs reservados dos 6 decalques de variação de piso (Contrato Compartilhado). */
export const RESERVED_FLOOR_DECAL_IDS = [
  'decal_puddle',
  'decal_moss_patch',
  'decal_cracks',
  'decal_soot',
  'decal_leaves',
  'decal_cart_tracks',
] as const

export type ReservedFloorVariantId = (typeof RESERVED_FLOOR_VARIANT_IDS)[number]
export type ReservedFloorDecalId = (typeof RESERVED_FLOOR_DECAL_IDS)[number]

export type FloorRenderMode = 'modular-pbr' | 'reference-scan'

export type FloorCategory =
  | 'street'
  | 'building'
  | 'corridor'
  | 'vault'
  | 'spawn'
  | 'exit'

export type MaterialFamily =
  | 'cobblestone'
  | 'packed-earth'
  | 'wood-planks'
  | 'interior-stone'
  | 'carved-stone'

export type EdgeTransitionKind =
  | 'seamless-blend'
  | 'cutaway-wall-trim'
  | 'door-threshold-step'
  | 'interior-arch'
  | 'interior-door-threshold'
  | 'interior-wall-trim'
  | 'stairs-module'
  | 'outer-bevel-border'

export type EdgeAxis = 'horizontal' | 'vertical'

export type CardinalDirection = 'north' | 'east' | 'south' | 'west'

export interface ZoneFloorSpec {
  readonly zoneId: string
  readonly tileInstanceId: string
  readonly globalX: number
  readonly globalY: number
  readonly category: FloorCategory
  readonly roomGroupId: string | null
  readonly materialFamily: MaterialFamily
  readonly variantId: string
  readonly rotationDeg: 0 | 90 | 180 | 270
  readonly flipX: boolean
  readonly flipY: boolean
  readonly surfaceY: 0
}

export interface DoorExclusionZone {
  readonly doorId: string
  readonly edgeKey: string
  readonly centerGlobalX: number
  readonly centerGlobalY: number
  readonly radiusZones: number
}

export interface EdgeTransitionSpec {
  readonly edgeKey: string
  readonly kind: EdgeTransitionKind
  readonly fromZoneId: string
  readonly toZoneId: string | null
  readonly axis: EdgeAxis
  readonly midpointGlobalX: number
  readonly midpointGlobalY: number
  readonly direction: CardinalDirection
  readonly doorId?: string
  readonly hasStep: boolean
  readonly maxElevationY: number
}

export interface FloorDecalPlacement {
  readonly id: string
  readonly decalId: string
  readonly zoneId: string
  readonly offsetU: number
  readonly offsetV: number
  readonly scale: number
  readonly rotationRad: number
  readonly opacity: number
  readonly elevationY: number
}

export interface BoardFloorPlan {
  readonly missionId: string
  readonly seed: number
  readonly zones: readonly ZoneFloorSpec[]
  readonly transitions: readonly EdgeTransitionSpec[]
  readonly decals: readonly FloorDecalPlacement[]
  readonly doorExclusions: readonly DoorExclusionZone[]
}

export interface FloorVariantMetrics {
  readonly meanLuminance: number
  readonly meanSaturation: number
  readonly maxEdgeSeamDelta: number
}

export interface FloorVariantManifestEntry {
  readonly id: string
  readonly category: FloorCategory
  readonly materialFamily: MaterialFamily
  readonly weight: number
  readonly allowMirror: boolean
  readonly albedo: string
  readonly normal: string
  readonly roughness: string
  readonly metrics?: FloorVariantMetrics
}

export interface FloorDecalManifestEntry {
  readonly id: string
  readonly allowedCategories: readonly FloorCategory[]
  readonly albedo: string
  readonly minScale: number
  readonly maxScale: number
  readonly opacity: number
}

export interface FloorTextureManifest {
  readonly version: number
  readonly resolution: number
  readonly decalResolution: number
  readonly texelScaleMeters: number
  readonly variants: readonly FloorVariantManifestEntry[]
  readonly decals: readonly FloorDecalManifestEntry[]
}

export type ModularTextureLoadState =
  | 'idle'
  | 'loading'
  | 'loaded'
  | 'fallback'
  | 'error'

export interface ModularTextureStateEvent {
  readonly assetKey: string
  readonly assetType: 'variant' | 'decal'
  readonly state: ModularTextureLoadState
  readonly error?: string
}
