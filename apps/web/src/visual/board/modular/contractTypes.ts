import type {
  BoardGridMetrics,
  BoardTileData,
  DisposableTexture,
  QuarterTurn,
  WorldVec3,
} from '../types.ts'
import {
  FLOOR_MANIFEST_PUBLIC_PATH,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
} from '../floor/catalog.ts'
import type {
  EdgeCardinalDirection,
  FloorDecalSpec,
  FloorVariantSpec,
} from '../floor/types.ts'

export type {
  BoardGridMetrics,
  BoardTileData,
  DisposableTexture,
  QuarterTurn,
  WorldVec3,
}

export {
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
} from '../floor/types.ts'

export type {
  BoardFloorPlan,
  DoorExclusionZone,
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorCategory,
  FloorDecalPlacement,
  FloorDecalSpec,
  FloorRenderMode,
  FloorRotationDeg,
  FloorTextureManifest,
  FloorVariantMetrics,
  FloorVariantSpec,
  MaterialFamily,
  ZoneFloorSpec,
} from '../floor/types.ts'

export {
  FLOOR_MANIFEST_PUBLIC_PATH,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
}

/** Alias retrocompatível para o caminho canônico do manifesto de texturas de piso. */
export const FLOOR_MANIFEST_PATH = FLOOR_MANIFEST_PUBLIC_PATH

/** Diretório público padrão dos assets PBR de piso. */
export const FLOOR_TEXTURES_BASE_PATH = '/textures/floor' as const

export type ReservedFloorVariantId = (typeof RESERVED_FLOOR_VARIANT_IDS)[number]
export type ReservedFloorDecalId = (typeof RESERVED_FLOOR_DECAL_IDS)[number]

/** Aliases retrocompatíveis para consumidores anteriores da Wave 1 do módulo `modular/`. */
export type CardinalDirection = EdgeCardinalDirection
export type FloorVariantManifestEntry = FloorVariantSpec
export type FloorDecalManifestEntry = FloorDecalSpec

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
