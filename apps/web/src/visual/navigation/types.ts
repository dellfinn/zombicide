import type {
  AssembledZoneLayout,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
} from '../../../../../packages/engine/board/types.ts'
import type { NavigationErrorCode } from '../../../../../packages/engine/navigation/errors.ts'
import type {
  DoorId,
  DoorState,
  EntityId,
  LineOfSightResult,
  NavigationState,
  PathResult,
  PlayerId,
  ZoneCategory,
  ZoneId,
} from '../../../../../packages/engine/navigation/types.ts'
import type {
  BoardViewModel,
  DoorBadgeView,
  ZoneViewModel,
} from '../../../../../packages/engine/view/types.ts'

import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
} from '../boardScale.ts'

/**
 * Constantes do Contrato Compartilhado 3D entre todos os módulos visuais.
 */
export { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS, REFERENCE_TILE_SIZE }

/**
 * Camadas verticais reservadas para overlays de navegação (Y ∈ [0.02, 0.06]).
 * Ficam acima do topo do tabuleiro (Y = 0) sem z-fighting e sem ocultar a base das miniaturas.
 */
export const NAVIGATION_LAYER_Y = {
  ZONE_FILL: 0.022,
  ZONE_PATTERN: 0.028,
  ZONE_BORDER: 0.036,
  PATH_AND_LOS: 0.046,
  MARKER_AND_DOOR: 0.056,
} as const

export const DEFAULT_DRAG_THRESHOLD_PX = 5

/** Coordenada 3D no espaço do mundo Three.js ([x, y, z], plano XZ, altura +Y). */
export type WorldVec3 = readonly [number, number, number]

/** Vetor 3D mutável reutilizável em `useFrame` para evitar alocações por quadro. */
export interface MutableVec3Like {
  x: number
  y: number
  z: number
}

/** Limites geométricos de uma zona no espaço do mundo Three.js. */
export interface ZoneWorldBounds {
  readonly zoneId: ZoneId
  readonly tileId: string
  readonly center: WorldVec3
  readonly width: number
  readonly depth: number
  readonly polygon?: readonly WorldVec3[]
}

/** Coordenada de domínio de uma peça/zona na grade do tabuleiro. */
export interface DomainTileCoord {
  readonly col: number
  readonly row: number
}

/** Coordenada de domínio completa de uma zona (peça + sub-grade interna opcional). */
export interface DomainZoneCoord {
  readonly zoneId: ZoneId
  readonly tileId: string
  readonly col: number
  readonly row: number
  readonly localX?: number
  readonly localY?: number
  readonly gridSize?: number
  readonly rotation?: QuarterTurn
}

/** Especificação da grade de peças do tabuleiro no mundo 3D. */
export interface BoardGridSpec {
  readonly cols: number
  readonly rows: number
  readonly tileSize?: number
  readonly tileThickness?: number
}

/** Coordenada normalizada de textura UV ∈ [0..1]. */
export interface TextureUV {
  readonly u: number
  readonly v: number
}

/** Coordenada de ponteiro em pixels na tela/viewport. */
export interface ScreenPoint {
  readonly x: number
  readonly y: number
}

/** Retângulo do viewport/canvas em pixels. */
export interface ViewportRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Coordenada normalizada de dispositivo (NDC ∈ [-1..1]) para raycasting Three.js. */
export interface PointerNDC {
  readonly x: number
  readonly y: number
}

export type NavigationVisualRole =
  | 'neutral'
  | 'allowed'
  | 'blocked'
  | 'interaction'
  | 'selected'
  | 'inspect'
  | 'path'
  | 'range'
  | 'los-clear'
  | 'los-blocked'

export type AccessibilitySymbol =
  | 'none'
  | 'check'
  | 'cross'
  | 'gate'
  | 'lock'
  | 'arch'
  | 'diamond'
  | 'ring'
  | 'chevron'
  | 'bullseye'
  | 'eye'
  | 'eye-off'

export type AccessibilityPattern =
  | 'solid'
  | 'diagonal-stripes'
  | 'crosshatch'
  | 'dashed-border'
  | 'double-border'
  | 'dotted-border'
  | 'step-nodes'
  | 'radial-ring'
  | 'solid-beam'
  | 'broken-beam'

export interface NavigationPalette {
  readonly allowed: string
  readonly blocked: string
  readonly interaction: string
  readonly selected: string
  readonly inspect: string
  readonly neutral: string
  readonly path: string
  readonly range: string
  readonly losClear: string
  readonly losBlocked: string
  readonly textPrimary: string
  readonly panelBg: string
  readonly panelBorder: string
}

export interface NavigationOpacityConfig {
  readonly zoneFill: number
  readonly zoneFillHover: number
  readonly zoneFillSelected: number
  readonly pattern: number
  readonly border: number
  readonly path: number
  readonly los: number
}

export interface NavigationTheme {
  readonly colors: NavigationPalette
  readonly opacity: NavigationOpacityConfig
  readonly showAccessibilitySymbols: boolean
  readonly showAccessibilityPatterns: boolean
}

export interface PartialNavigationTheme {
  readonly colors?: Partial<NavigationPalette>
  readonly opacity?: Partial<NavigationOpacityConfig>
  readonly showAccessibilitySymbols?: boolean
  readonly showAccessibilityPatterns?: boolean
}

export interface AccessibilityCue {
  readonly symbol: AccessibilitySymbol
  readonly glyph: string
  readonly pattern: AccessibilityPattern
  readonly ariaLabel: string
}

export interface ZoneVisualState {
  readonly zoneId: ZoneId
  readonly tileId: string
  readonly category: ZoneCategory
  readonly bounds: ZoneWorldBounds
  readonly role: NavigationVisualRole
  readonly color: string
  readonly fillOpacity: number
  readonly cue: AccessibilityCue
  readonly selected: boolean
  readonly hovered: boolean
  readonly isAccessibleDestination: boolean
  readonly isBlocked: boolean
  readonly isInRange: boolean
  readonly isOnPath: boolean
  readonly pathStepIndex: number | null
  readonly movementCost: number | null
  readonly hasClosedDoor: boolean
  readonly hasLockedDoor: boolean
  readonly isShrouded: boolean
  readonly isCrowded: boolean
  readonly crowdBadge: string | null
  readonly totalMiniatures: number
  readonly entityIds: readonly EntityId[]
  readonly enemyIds: readonly string[]
  readonly doors: readonly DoorBadgeView[]
}

export interface DoorOverlayVisual {
  readonly doorId: DoorId
  readonly state: DoorState
  readonly zones: readonly [ZoneId, ZoneId]
  readonly position: WorldVec3
  readonly color: string
  readonly cue: AccessibilityCue
  readonly actionable: boolean
}

export interface PathOverlayVisual {
  readonly reachable: boolean
  readonly zoneIds: readonly ZoneId[]
  readonly points: readonly WorldVec3[]
  readonly distance: number
  readonly totalCost: number
  readonly color: string
  readonly cue: AccessibilityCue
}

export interface LineOfSightOverlayVisual {
  readonly visible: boolean
  readonly zoneIds: readonly ZoneId[]
  readonly points: readonly WorldVec3[]
  readonly distance: number
  readonly blockedPoint: WorldVec3 | null
  readonly blockedReason: string | null
  readonly color: string
  readonly cue: AccessibilityCue
}

export interface NavigationVisualModel {
  readonly zones: readonly ZoneVisualState[]
  readonly doors: readonly DoorOverlayVisual[]
  readonly path: PathOverlayVisual | null
  readonly lineOfSight: LineOfSightOverlayVisual | null
  readonly rangeZoneIds: readonly ZoneId[]
  readonly hoveredZoneId: ZoneId | null
  readonly selectedZoneId: ZoneId | null
  readonly selectedEntityId: EntityId | null
}

export interface NavigationVisualInput {
  readonly boardView: BoardViewModel
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>
  readonly hoveredZoneId?: ZoneId | null
  readonly selectedEntityId?: EntityId | null
  readonly blockedZoneIds?: readonly ZoneId[]
  readonly shroudedZoneIds?: readonly ZoneId[]
  readonly rangeZoneIds?: readonly ZoneId[]
  readonly movementCosts?: Readonly<Record<ZoneId, number>>
  readonly pathPreview?: PathResult | null
  readonly lineOfSight?: LineOfSightResult | null
  readonly theme?: NavigationTheme
}

/** Função compatível com `explainCommandRejection` de `packages/engine/view/`. */
export type RejectionExplainer = (
  code: string | undefined,
  fallback?: string,
) => string

export interface MoveNavigationIntent {
  readonly kind: 'move'
  readonly commandId: string
  readonly entityId: EntityId
  readonly targetZoneId: ZoneId
  readonly playerId: PlayerId
  readonly issuedAt: number
}

export interface OpenDoorNavigationIntent {
  readonly kind: 'open_door'
  readonly commandId: string
  readonly entityId: EntityId
  readonly doorId: DoorId
  readonly playerId: PlayerId
  readonly issuedAt: number
}

export type NavigationIntent = MoveNavigationIntent | OpenDoorNavigationIntent

export interface NavigationIntentEmitter {
  emit(intent: NavigationIntent): void | Promise<void>
}

export interface NavigationRejectionInput {
  readonly code?: NavigationErrorCode | string
  readonly fallbackMessage?: string
  readonly entityId?: EntityId
  readonly targetZoneId?: ZoneId
  readonly doorId?: DoorId
  readonly commandId?: string
  readonly timestamp?: number
}

export interface NavigationRejectionFeedback {
  readonly code: string
  readonly message: string
  readonly color: string
  readonly cue: AccessibilityCue
  readonly entityId?: EntityId
  readonly targetZoneId?: ZoneId
  readonly doorId?: DoorId
  readonly commandId?: string
  readonly timestamp: number
  readonly ariaLive: 'assertive'
}

export interface ConfirmedMovementTrack {
  readonly entityId: EntityId
  readonly fromZoneId: ZoneId
  readonly toZoneId: ZoneId
  readonly fromWorld: WorldVec3
  readonly toWorld: WorldVec3
  readonly startedAtMs: number
  readonly durationMs: number
  readonly confirmedRevision: number
  readonly arcHeight: number
}

export interface SampledMovementPose {
  readonly position: WorldVec3
  readonly progress: number
  readonly done: boolean
}

export type {
  AssembledZoneLayout,
  BoardViewModel,
  DoorBadgeView,
  DoorId,
  DoorState,
  EntityId,
  LineOfSightResult,
  NavigationErrorCode,
  NavigationState,
  PathResult,
  PlacedTile,
  PlayerId,
  QuarterTurn,
  TileDefinition,
  ZoneCategory,
  ZoneId,
  ZoneViewModel,
}
