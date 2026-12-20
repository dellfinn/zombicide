import type { CardinalEdge, TileDefinition } from '../../../../../packages/engine/board/types.ts'
import { TILE_DEFINITIONS } from '../../../../../packages/engine/scenarios/tiles.ts'
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
} from '../board/coordinates.ts'
import type { BoardGridMetrics, BoardTileData, QuarterTurn } from '../board/types.ts'
import type { EdgeMidpointResult, WorldVec3 } from './types.ts'

/**
 * Arquitetura normalizada [0..1] × [0..1] em grade real 3×3 para todas as 18 faces oficiais (1R–9V).
 *
 * Sistema de coordenadas local (antes da rotação da peça):
 * - u ∈ [0, 1] mapeia para localX = (u - 0.5) * tileSize (Oeste → Leste, -X → +X)
 * - v ∈ [0, 1] mapeia para localZ = (v - 0.5) * tileSize (Norte → Sul, -Z → +Z)
 *
 * Fonte única sincronizada com `TILE_DEFINITIONS` (`packages/engine/scenarios/tiles.ts`):
 * - Cada face define os divisores 3×3 `{ u1, u2, v1, v2 }`, produzindo 9 regiões exatas
 *   (`nw, n, ne, w, c, e, sw, s, se`) que particionam `[0..1] × [0..1]`.
 * - As paredes 3D são mapeadas diretamente sobre a alvenaria real de `references/map/tiles/BP-tile-*.webp`,
 *   suportando segmentos horizontais, verticais, inclinados, chanfros diagonais e curvas segmentadas,
 *   com vãos exatos nas portas lógicas (`kind === 'door'`) e arcos abertos da arte.
 */

export type TileLocalZoneId = 'nw' | 'n' | 'ne' | 'w' | 'c' | 'e' | 'sw' | 's' | 'se'
/** Alias de compatibilidade para importações legadas. */
export type TileQuadrant = TileLocalZoneId
export type DoorWallOrientation = 'horizontal' | 'vertical'

export const TILE_LOCAL_ZONE_IDS: readonly TileLocalZoneId[] = [
  'nw', 'n', 'ne',
  'w', 'c', 'e',
  'sw', 's', 'se',
]

export interface ZoneRectUV {
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
}

export interface TileSplitSpec {
  readonly u1: number
  readonly u2: number
  readonly v1: number
  readonly v2: number
}

export interface WallSegmentUV {
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
}

export interface DoorAnchorUV {
  /** Localização da porta no sistema normalizado [0..1] da peça (antes da rotação). */
  readonly u: number
  readonly v: number
  /**
   * 'horizontal' = porta montada em parede Leste-Oeste (passagem Norte ↔ Sul, rotationY local = 0).
   * 'vertical'   = porta montada em parede Norte-Sul (passagem Oeste ↔ Leste, rotationY local = π/2).
   */
  readonly orientation: DoorWallOrientation
}

export interface PropPlacementUV {
  readonly asset: 'barril' | 'caixa' | 'escombros'
  readonly u: number
  readonly v: number
  readonly rotationY: number
  readonly baseScale: number
}

export interface TileArchitectureSpec {
  readonly face: string
  readonly split: TileSplitSpec
  readonly zoneRegions: Readonly<Record<TileLocalZoneId, ZoneRectUV>>
  readonly buildingZones: readonly TileLocalZoneId[]
  readonly walls: readonly WallSegmentUV[]
  readonly doors: Readonly<Record<string, DoorAnchorUV>>
  readonly props: readonly PropPlacementUV[]
}

/** Comprimento nativo (em unidades de mundo com escala 1) do GLB `muralha`. */
export const WALL_MODEL_NATIVE_LENGTH = 2.496
/** Escalas base de altura e espessura da parede para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_BASE_HEIGHT_SCALE = 0.39
export const WALL_BASE_THICKNESS_SCALE = 0.46
/** Meia-espessura efetiva da malha de parede em unidades de mundo para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_HALF_THICKNESS_WORLD = 0.105
/** Recuo mínimo da parede externa nas bordas da peça (alinhado à espessura da alvenaria pintada). */
export const WALL_EDGE_INSET_UV = 0.03
/** Meia-abertura padrão (em UV normalizado) reservada na parede 3×3 para encaixe da porta 3D. */
export const DOOR_OPENING_HALF_UV = 0.065

const DEFAULT_SPLIT_3X3: TileSplitSpec = { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 }

/**
 * Divisores 3×3 `{ u1, u2, v1, v2 }` calibrados para cada uma das 18 faces oficiais
 * (`references/map/tiles/BP-tile-*.webp`).
 */
export const TILE_SPLIT_BY_FACE: Readonly<Record<string, TileSplitSpec>> = {
  '1R': { u1: 0.345, u2: 0.65, v1: 0.34, v2: 0.645 },
  '1V': { u1: 0.35, u2: 0.665, v1: 0.34, v2: 0.66 },
  '2R': { u1: 0.345, u2: 0.645, v1: 0.34, v2: 0.65 },
  '2V': { u1: 0.345, u2: 0.655, v1: 0.345, v2: 0.65 },
  '3R': { u1: 0.345, u2: 0.655, v1: 0.345, v2: 0.65 },
  '3V': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '4R': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '4V': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '5R': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '5V': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '6R': { u1: 0.34, u2: 0.66, v1: 0.34, v2: 0.66 },
  '6V': { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
  '7R': { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
  '7V': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '8R': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '8V': { u1: 0.345, u2: 0.65, v1: 0.345, v2: 0.65 },
  '9R': { u1: 0.35, u2: 0.645, v1: 0.345, v2: 0.645 },
  '9V': { u1: 0.35, u2: 0.65, v1: 0.345, v2: 0.65 },
}

const DEFAULT_PROPS_BY_FACE: Readonly<Record<string, readonly PropPlacementUV[]>> = {
  '1V': [
    { asset: 'barril', u: 0.14, v: 0.14, rotationY: 0.4, baseScale: 0.45 },
    { asset: 'caixa', u: 0.16, v: 0.86, rotationY: 0.12, baseScale: 0.42 },
  ],
  '2R': [
    { asset: 'escombros', u: 0.84, v: 0.84, rotationY: 0.35, baseScale: 0.48 },
  ],
  '8V': [
    { asset: 'barril', u: 0.84, v: 0.48, rotationY: 1.1, baseScale: 0.44 },
  ],
  '9V': [
    { asset: 'caixa', u: 0.16, v: 0.84, rotationY: 0.6, baseScale: 0.42 },
  ],
}

export function buildZoneRegionsFromSplit(
  split: TileSplitSpec,
): Readonly<Record<TileLocalZoneId, ZoneRectUV>> {
  const { u1, u2, v1, v2 } = split
  return {
    nw: { u0: 0, v0: 0, u1, v1 },
    n: { u0: u1, v0: 0, u1: u2, v1 },
    ne: { u0: u2, v0: 0, u1: 1, v1 },
    w: { u0: 0, v0: v1, u1, v1: v2 },
    c: { u0: u1, v0: v1, u1: u2, v1: v2 },
    e: { u0: u2, v0: v1, u1: 1, v1: v2 },
    sw: { u0: 0, v0: v2, u1, v1: 1 },
    s: { u0: u1, v0: v2, u1: u2, v1: 1 },
    se: { u0: u2, v0: v2, u1: 1, v1: 1 },
  }
}

function poly(points: readonly (readonly [number, number])[]): WallSegmentUV[] {
  const out: WallSegmentUV[] = []
  for (let i = 0; i < points.length - 1; i++) {
    out.push({
      u0: points[i][0],
      v0: points[i][1],
      u1: points[i + 1][0],
      v1: points[i + 1][1],
    })
  }
  return out
}

function splitGap(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  cu: number,
  cv: number,
  halfGap: number = DOOR_OPENING_HALF_UV,
): WallSegmentUV[] {
  const dx = u1 - u0
  const dy = v1 - v0
  const len = Math.hypot(dx, dy)
  if (len <= halfGap * 2 + 0.015) return []
  const ux = dx / len
  const uy = dy / len
  const proj = (cu - u0) * ux + (cv - v0) * uy
  const a = Math.max(0, proj - halfGap)
  const b = Math.min(len, proj + halfGap)
  const out: WallSegmentUV[] = []
  if (a > 0.018) {
    out.push({ u0, v0, u1: u0 + ux * a, v1: v0 + uy * a })
  }
  if (len - b > 0.018) {
    out.push({ u0: u0 + ux * b, v0: v0 + uy * b, u1, v1 })
  }
  return out
}

/**
 * Sobrescritas exatas de âncora de porta onde a geometria curvada/chanfrada desloca
 * o vão da porta em relação ao ponto médio puro da aresta 3×3.
 */
const DOOR_ANCHOR_OVERRIDES: Readonly<Record<string, Readonly<Record<string, DoorAnchorUV>>>> = {
  '1V': {
    d1: { u: 0.35, v: 0.24, orientation: 'vertical' },
    d2: { u: 0.35, v: 0.64, orientation: 'vertical' },
  },
  '4V': {
    d1: { u: 0.345, v: 0.14, orientation: 'vertical' },
    d4: { u: 0.65, v: 0.88, orientation: 'vertical' },
  },
  '5R': {
    d3: { u: 0.65, v: 0.845, orientation: 'vertical' },
  },
  '6V': {
    d1: { u: 0.48, v: 0.345, orientation: 'horizontal' },
  },
  '7R': {
    d1: { u: 0.35, v: 0.565, orientation: 'vertical' },
    d2: { u: 0.65, v: 0.85, orientation: 'vertical' },
  },
  '8R': {
    d3: { u: 0.65, v: 0.845, orientation: 'vertical' },
  },
}

/**
 * Paredes 3D pixel-fiéis à arte oficial (`references/map/tiles/BP-tile-*.webp`) para todas as
 * 18 faces (`1R`–`9V`), incluindo curvas segmentadas, chanfros 45°, muros inclinados e vãos reais.
 */
const FAITHFUL_WALLS_BY_FACE: Readonly<Record<string, readonly WallSegmentUV[]>> = {
  '1R': [
    ...poly([[0.03, 0.345], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.345, 0.97, 0.345, 0.4925, 0.065),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.345]]),
    ...poly([[0.65, 0.03], [0.97, 0.03], [0.97, 0.645], [0.65, 0.645]]),
    ...poly([[0.65, 0.03], [0.65, 0.34]]),
    ...splitGap(0.65, 0.34, 0.65, 0.645, 0.65, 0.4925, 0.065),
    ...splitGap(0.65, 0.34, 0.97, 0.34, 0.81, 0.34, 0.06),
  ],
  '1V': [
    // Catedral 6 zonas com absides curvas em NE e SE + 2 portas nas escadarias Oeste
    ...poly([[0.35, 0.03], [0.86, 0.03]]),
    ...poly([[0.86, 0.03], [0.83, 0.08], [0.84, 0.14], [0.89, 0.18], [0.97, 0.17]]),
    ...poly([[0.97, 0.17], [0.97, 0.83]]),
    ...poly([[0.97, 0.83], [0.89, 0.82], [0.84, 0.86], [0.83, 0.92], [0.86, 0.97]]),
    ...poly([[0.86, 0.97], [0.35, 0.97]]),
    ...poly([[0.35, 0.03], [0.35, 0.175]]),
    ...poly([[0.35, 0.305], [0.35, 0.575]]),
    ...poly([[0.35, 0.705], [0.35, 0.97]]),
  ],
  '2R': [
    ...poly([[0.03, 0.345], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.345, 0.97, 0.345, 0.495, 0.065),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.345]]),
    ...splitGap(0.03, 0.65, 0.345, 0.65, 0.19, 0.65, 0.065),
    ...poly([[0.645, 0.03], [0.97, 0.03], [0.97, 0.645], [0.645, 0.645]]),
    ...poly([[0.645, 0.03], [0.645, 0.34]]),
    ...splitGap(0.645, 0.34, 0.645, 0.645, 0.645, 0.495, 0.065),
    ...splitGap(0.645, 0.34, 0.97, 0.34, 0.78, 0.34, 0.06),
  ],
  '2V': [
    ...poly([[0.03, 0.03], [0.345, 0.03]]),
    ...poly([[0.655, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...poly([[0.345, 0.03], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.345, 0.65, 0.345, 0.4975, 0.065),
    ...poly([[0.345, 0.65], [0.655, 0.65]]),
    ...poly([[0.655, 0.03], [0.655, 0.345]]),
    ...splitGap(0.655, 0.345, 0.655, 0.65, 0.655, 0.4975, 0.065),
    ...splitGap(0.03, 0.345, 0.345, 0.345, 0.18, 0.345, 0.06),
    ...splitGap(0.03, 0.65, 0.345, 0.65, 0.19, 0.65, 0.06),
    ...poly([[0.655, 0.65], [0.655, 0.74]]),
    ...poly([[0.655, 0.87], [0.69, 0.91], [0.74, 0.97]]),
  ],
  '3R': [
    ...poly([[0.03, 0.03], [0.345, 0.03]]),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...poly([[0.345, 0.03], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.345, 0.65, 0.345, 0.4975, 0.065),
    ...poly([[0.345, 0.65], [0.345, 0.97]]),
    ...splitGap(0.03, 0.345, 0.345, 0.345, 0.27, 0.345, 0.055),
    ...splitGap(0.03, 0.65, 0.345, 0.65, 0.19, 0.65, 0.06),
    ...poly([[0.655, 0.03], [0.97, 0.03], [0.97, 0.97], [0.655, 0.97]]),
    ...poly([[0.655, 0.03], [0.655, 0.345]]),
    ...splitGap(0.655, 0.345, 0.655, 0.65, 0.655, 0.4975, 0.065),
    ...poly([[0.655, 0.65], [0.655, 0.97]]),
    ...splitGap(0.655, 0.65, 0.97, 0.65, 0.81, 0.65, 0.06),
  ],
  '3V': [
    ...poly([[0.03, 0.03], [0.345, 0.03], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.345, 0.65, 0.345, 0.4975, 0.065),
    ...poly([[0.345, 0.65], [0.03, 0.65], [0.03, 0.03]]),
    ...poly([[0.65, 0.345], [0.97, 0.345], [0.97, 0.97], [0.65, 0.97], [0.65, 0.65]]),
    ...splitGap(0.65, 0.345, 0.65, 0.65, 0.65, 0.4975, 0.065),
    ...splitGap(0.65, 0.65, 0.97, 0.65, 0.81, 0.65, 0.06),
  ],
  '4R': [
    ...poly([[0.03, 0.03], [0.345, 0.03]]),
    ...splitGap(0.345, 0.03, 0.345, 0.345, 0.345, 0.1725, 0.065),
    ...splitGap(0.345, 0.345, 0.345, 0.65, 0.345, 0.4975, 0.065),
    ...poly([[0.345, 0.65], [0.345, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...poly([[0.03, 0.345], [0.345, 0.345]]),
    ...poly([[0.65, 0.03], [0.97, 0.03], [0.97, 0.97], [0.65, 0.97], [0.65, 0.65]]),
    ...poly([[0.65, 0.03], [0.65, 0.345]]),
    ...splitGap(0.65, 0.345, 0.65, 0.65, 0.65, 0.4975, 0.065),
    ...splitGap(0.65, 0.65, 0.97, 0.65, 0.81, 0.65, 0.06),
  ],
  '4V': [
    // NW: torre circular curvada voltada para SE
    ...poly([[0.03, 0.03], [0.345, 0.03]]),
    ...splitGap(0.345, 0.03, 0.345, 0.24, 0.345, 0.14, 0.06),
    ...poly([
      [0.345, 0.24], [0.37, 0.295], [0.355, 0.348],
      [0.305, 0.375], [0.245, 0.365], [0.215, 0.345],
    ]),
    ...poly([[0.215, 0.345], [0.03, 0.345], [0.03, 0.03]]),
    // NE: sala dos barris
    ...poly([[0.65, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.65, 0.03, 0.65, 0.345, 0.65, 0.1725, 0.065),
    // SW: sala de madeira (com abertura sul alinhada ao arco de continuação 0.11..0.21)
    ...poly([[0.03, 0.65], [0.345, 0.65]]),
    ...splitGap(0.345, 0.65, 0.345, 0.97, 0.345, 0.825, 0.065),
    ...splitGap(0.345, 0.97, 0.03, 0.97, 0.16, 0.97, 0.05),
    ...poly([[0.03, 0.97], [0.03, 0.65]]),
    // SE: canto chanfrado diagonal voltado para NW (com abertura sul 0.78..0.88)
    ...poly([[0.76, 0.645], [0.97, 0.645], [0.97, 0.97]]),
    ...splitGap(0.97, 0.97, 0.65, 0.97, 0.83, 0.97, 0.05),
    ...splitGap(0.65, 0.79, 0.65, 0.97, 0.65, 0.88, 0.055),
    ...poly([[0.65, 0.79], [0.605, 0.76], [0.595, 0.655], [0.67, 0.595], [0.76, 0.645]]),
  ],
  '5R': [
    ...poly([[0.03, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.345, 0.345, 0.65, 0.345, 0.4975, 0.345, 0.065),
    ...poly([[0.345, 0.345], [0.03, 0.345], [0.03, 0.03]]),
    ...splitGap(0.65, 0.03, 0.65, 0.345, 0.65, 0.19, 0.065),
    ...poly([[0.03, 0.65], [0.345, 0.65]]),
    ...splitGap(0.345, 0.65, 0.345, 0.97, 0.345, 0.825, 0.065),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.65]]),
    // SE: canto chanfrado NW
    ...poly([[0.72, 0.65], [0.97, 0.65], [0.97, 0.97], [0.65, 0.97]]),
    ...splitGap(0.65, 0.72, 0.65, 0.97, 0.65, 0.845, 0.06),
    ...poly([[0.65, 0.72], [0.62, 0.67], [0.67, 0.62], [0.72, 0.65]]),
  ],
  '5V': [
    ...poly([[0.03, 0.03], [0.345, 0.03], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.65, 0.345, 0.4975, 0.345, 0.065),
    // Forno curvo no canto NE-SW
    ...poly([[0.65, 0.03], [0.65, 0.25], [0.615, 0.31], [0.65, 0.345]]),
    ...poly([[0.65, 0.03], [0.97, 0.03], [0.97, 0.97], [0.65, 0.97], [0.65, 0.65]]),
    ...splitGap(0.345, 0.65, 0.65, 0.65, 0.4975, 0.65, 0.065),
    ...poly([[0.345, 0.65], [0.345, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...splitGap(0.03, 0.345, 0.345, 0.345, 0.19, 0.345, 0.06),
    ...splitGap(0.65, 0.345, 0.97, 0.345, 0.81, 0.345, 0.06),
    ...splitGap(0.03, 0.65, 0.345, 0.65, 0.19, 0.65, 0.06),
    ...splitGap(0.65, 0.65, 0.97, 0.65, 0.81, 0.65, 0.06),
  ],
  '6R': [
    // Construção isolada central
    ...poly([[0.34, 0.34], [0.66, 0.34], [0.66, 0.66], [0.34, 0.66]]),
    ...splitGap(0.34, 0.34, 0.34, 0.66, 0.34, 0.50, 0.065),
  ],
  '6V': [
    // NE com nicho curvo
    ...poly([[0.35, 0.03], [0.97, 0.03], [0.97, 0.345], [0.76, 0.345]]),
    ...poly([[0.76, 0.345], [0.71, 0.385], [0.64, 0.375], [0.60, 0.345]]),
    ...splitGap(0.35, 0.345, 0.60, 0.345, 0.48, 0.345, 0.06),
    ...poly([[0.35, 0.345], [0.35, 0.03]]),
    // SW sala dos caixões (com arco interno entre sw e s)
    ...poly([[0.03, 0.65], [0.35, 0.65]]),
    ...splitGap(0.35, 0.65, 0.65, 0.65, 0.50, 0.65, 0.065),
    ...poly([[0.65, 0.65], [0.65, 0.97], [0.03, 0.97], [0.03, 0.65]]),
    ...splitGap(0.35, 0.65, 0.35, 0.97, 0.35, 0.81, 0.065),
  ],
  '7R': [
    // Grande arena em L com parede diagonal 45° no canto NW de c + pátio curvo SE
    ...poly([[0.03, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...poly([[0.65, 0.345], [0.48, 0.345], [0.35, 0.48]]),
    ...splitGap(0.35, 0.48, 0.35, 0.65, 0.35, 0.565, 0.055),
    ...poly([[0.35, 0.65], [0.35, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...splitGap(0.65, 0.03, 0.65, 0.345, 0.65, 0.19, 0.065),
    ...splitGap(0.03, 0.65, 0.35, 0.65, 0.19, 0.65, 0.065),
    ...poly([[0.74, 0.65], [0.97, 0.65], [0.97, 0.97], [0.65, 0.97]]),
    ...splitGap(0.65, 0.74, 0.65, 0.97, 0.65, 0.85, 0.06),
    ...poly([[0.65, 0.74], [0.67, 0.68], [0.74, 0.65]]),
  ],
  '7V': [
    ...poly([[0.03, 0.03], [0.345, 0.03]]),
    ...splitGap(0.345, 0.03, 0.345, 0.345, 0.345, 0.1725, 0.065),
    ...poly([[0.345, 0.345], [0.03, 0.345], [0.03, 0.03]]),
    ...poly([[0.65, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.65, 0.03, 0.65, 0.345, 0.65, 0.1725, 0.065),
    ...poly([[0.03, 0.65], [0.345, 0.65]]),
    ...splitGap(0.345, 0.65, 0.345, 0.97, 0.345, 0.825, 0.065),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.65]]),
    ...poly([[0.65, 0.65], [0.97, 0.65], [0.97, 0.97], [0.65, 0.97]]),
    ...splitGap(0.65, 0.65, 0.65, 0.97, 0.65, 0.825, 0.065),
  ],
  '8R': [
    ...poly([[0.03, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.345, 0.345, 0.65, 0.345, 0.4975, 0.345, 0.065),
    ...poly([[0.345, 0.345], [0.03, 0.345], [0.03, 0.03]]),
    ...poly([[0.03, 0.65], [0.345, 0.65]]),
    ...splitGap(0.345, 0.65, 0.345, 0.97, 0.345, 0.825, 0.065),
    ...poly([[0.345, 0.97], [0.03, 0.97], [0.03, 0.65]]),
    // SE: canto chanfrado NW
    ...poly([[0.72, 0.65], [0.97, 0.65], [0.97, 0.97], [0.65, 0.97]]),
    ...splitGap(0.65, 0.72, 0.65, 0.97, 0.65, 0.845, 0.06),
    ...poly([[0.65, 0.72], [0.72, 0.65]]),
  ],
  '8V': [
    ...poly([[0.03, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.65, 0.345, 0.65, 0.65, 0.65, 0.4975, 0.065),
    ...splitGap(0.65, 0.65, 0.97, 0.65, 0.825, 0.65, 0.065),
    ...poly([[0.97, 0.65], [0.97, 0.97], [0.03, 0.97], [0.03, 0.03]]),
    ...splitGap(0.345, 0.03, 0.345, 0.345, 0.345, 0.19, 0.06),
    ...splitGap(0.65, 0.03, 0.65, 0.345, 0.65, 0.19, 0.06),
    ...poly([[0.03, 0.345], [0.345, 0.345]]),
    ...splitGap(0.345, 0.345, 0.65, 0.345, 0.50, 0.345, 0.06),
    ...splitGap(0.03, 0.65, 0.345, 0.65, 0.19, 0.65, 0.06),
    ...poly([[0.345, 0.65], [0.65, 0.65]]),
    ...splitGap(0.65, 0.65, 0.65, 0.97, 0.65, 0.81, 0.06),
  ],
  '9R': [
    // Salão NW + N-centro com aberturas norte, arco NW↔SW e arco NW↔NE
    { u0: 0.03, v0: 0.03, u1: 0.11, v1: 0.03 },
    { u0: 0.21, v0: 0.03, u1: 0.645, v1: 0.03 },
    { u0: 0.03, v0: 0.03, u1: 0.03, v1: 0.38 },
    { u0: 0.03, v0: 0.38, u1: 0.095, v1: 0.365 },
    ...poly([[0.185, 0.345], [0.35, 0.345]]),
    ...splitGap(0.35, 0.345, 0.645, 0.345, 0.4975, 0.345, 0.065),
    { u0: 0.645, v0: 0.03, u1: 0.645, v1: 0.12 },
    { u0: 0.645, v0: 0.225, u1: 0.645, v1: 0.345 },
    // Sala NE escombros (abertura norte 0.78..0.88)
    { u0: 0.645, v0: 0.03, u1: 0.78, v1: 0.03 },
    { u0: 0.88, v0: 0.03, u1: 0.97, v1: 0.03 },
    { u0: 0.97, v0: 0.03, u1: 0.97, v1: 0.345 },
    { u0: 0.645, v0: 0.345, u1: 0.97, v1: 0.345 },
    // Salão SW + W-centro (parede leste inclinada/oblíqua!)
    { u0: 0.03, v0: 0.38, u1: 0.03, v1: 0.97 },
    { u0: 0.03, v0: 0.97, u1: 0.35, v1: 0.97 },
    ...poly([[0.315, 0.345], [0.365, 0.64], [0.35, 0.655], [0.35, 0.97]]),
    // Pátio SE da fonte
    ...poly([[0.645, 0.645], [0.97, 0.645], [0.97, 0.97], [0.645, 0.97]]),
    ...splitGap(0.645, 0.645, 0.645, 0.97, 0.645, 0.8225, 0.065),
  ],
  '9V': [
    ...poly([[0.35, 0.03], [0.97, 0.03], [0.97, 0.345], [0.65, 0.345]]),
    ...splitGap(0.35, 0.345, 0.65, 0.345, 0.50, 0.345, 0.065),
    ...poly([[0.35, 0.345], [0.35, 0.03]]),
    ...splitGap(0.35, 0.65, 0.65, 0.65, 0.50, 0.65, 0.065),
    ...poly([[0.65, 0.65], [0.97, 0.65], [0.97, 0.97], [0.35, 0.97], [0.35, 0.65]]),
  ],
}

function getSharedEdgeBetweenZones(
  rectA: ZoneRectUV,
  rectB: ZoneRectUV,
): { readonly seg: readonly [number, number, number, number]; readonly orientation: DoorWallOrientation } | null {
  const eps = 1e-6
  // Aresta vertical compartilhada (mesmo u)
  if (Math.abs(rectA.u1 - rectB.u0) < eps || Math.abs(rectB.u1 - rectA.u0) < eps) {
    const u = Math.abs(rectA.u1 - rectB.u0) < eps ? rectA.u1 : rectA.u0
    const v0 = Math.max(rectA.v0, rectB.v0)
    const v1 = Math.min(rectA.v1, rectB.v1)
    if (v1 > v0 + eps) {
      return { seg: [u, v0, u, v1], orientation: 'vertical' }
    }
  }
  // Aresta horizontal compartilhada (mesmo v)
  if (Math.abs(rectA.v1 - rectB.v0) < eps || Math.abs(rectB.v1 - rectA.v0) < eps) {
    const v = Math.abs(rectA.v1 - rectB.v0) < eps ? rectA.v1 : rectA.v0
    const u0 = Math.max(rectA.u0, rectB.u0)
    const u1 = Math.min(rectA.u1, rectB.u1)
    if (u1 > u0 + eps) {
      return { seg: [u0, v, u1, v], orientation: 'horizontal' }
    }
  }
  return null
}

/**
 * Deriva deterministicamente `zoneRegions`, `walls` e `doors` a partir da definição lógica
 * 3×3 (`TileDefinition`) + divisores `{ u1, u2, v1, v2 }`.
 * Quando a face possui mapeamento fiel em `FAITHFUL_WALLS_BY_FACE`, utiliza os segmentos
 * traçados diretamente sobre a arte oficial (incluindo curvas, chanfros e muros inclinados);
 * para peças customizadas sem traçado dedicado, deriva automaticamente paredes ortogonais.
 */
export function deriveTileArchitectureFromDefinition(
  def: TileDefinition,
  split: TileSplitSpec = DEFAULT_SPLIT_3X3,
  props: readonly PropPlacementUV[] = [],
  customWalls?: readonly WallSegmentUV[],
): TileArchitectureSpec {
  const zoneRegions = buildZoneRegionsFromSplit(split)
  const doors: Record<string, DoorAnchorUV> = {}
  const overrides = DOOR_ANCHOR_OVERRIDES[def.face]

  const buildingZones = def.zones
    .filter(z => z.category === 'building')
    .map(z => z.localId as TileLocalZoneId)

  const derivedWalls: WallSegmentUV[] = []

  for (const conn of def.connections) {
    const rectA = zoneRegions[conn.fromLocalZoneId as TileLocalZoneId]
    const rectB = zoneRegions[conn.toLocalZoneId as TileLocalZoneId]
    if (!rectA || !rectB) continue

    const shared = getSharedEdgeBetweenZones(rectA, rectB)
    if (!shared) continue

    const [u0, v0, u1, v1] = shared.seg
    if (conn.kind === 'door' && conn.doorLocalId) {
      const override = overrides?.[conn.doorLocalId]
      const doorU = override?.u ?? (u0 + u1) / 2
      const doorV = override?.v ?? (v0 + v1) / 2
      const orientation = override?.orientation ?? shared.orientation
      doors[conn.doorLocalId] = { u: doorU, v: doorV, orientation }
      derivedWalls.push(...splitGap(u0, v0, u1, v1, doorU, doorV, DOOR_OPENING_HALF_UV))
    } else if (conn.kind === 'wall') {
      derivedWalls.push({ u0, v0, u1, v1 })
    }
  }

  if (!customWalls) {
    const inset = WALL_EDGE_INSET_UV
    for (const ec of def.edgeConnectors) {
      if (ec.kind !== 'wall') continue
      const rect = zoneRegions[ec.localZoneId as TileLocalZoneId]
      if (!rect) continue
      const edge: CardinalEdge = ec.edge
      if (edge === 'north') {
        derivedWalls.push({ u0: rect.u0, v0: inset, u1: rect.u1, v1: inset })
      } else if (edge === 'south') {
        derivedWalls.push({ u0: rect.u0, v0: 1 - inset, u1: rect.u1, v1: 1 - inset })
      } else if (edge === 'west') {
        derivedWalls.push({ u0: inset, v0: rect.v0, u1: inset, v1: rect.v1 })
      } else if (edge === 'east') {
        derivedWalls.push({ u0: 1 - inset, v0: rect.v0, u1: 1 - inset, v1: rect.v1 })
      }
    }
  }

  return {
    face: def.face,
    split,
    zoneRegions,
    buildingZones,
    walls: customWalls ?? derivedWalls,
    doors,
    props,
  }
}

function buildTileArchitectureCatalog(): Readonly<Record<string, TileArchitectureSpec>> {
  const out: Record<string, TileArchitectureSpec> = {}
  for (const def of Object.values(TILE_DEFINITIONS)) {
    const split = TILE_SPLIT_BY_FACE[def.face] ?? DEFAULT_SPLIT_3X3
    const props = DEFAULT_PROPS_BY_FACE[def.face] ?? []
    const faithfulWalls = FAITHFUL_WALLS_BY_FACE[def.face]
    out[def.face] = deriveTileArchitectureFromDefinition(def, split, props, faithfulWalls)
  }
  return out
}

export const TILE_ARCHITECTURE: Readonly<Record<string, TileArchitectureSpec>> =
  buildTileArchitectureCatalog()

/**
 * Mapa pronto para injetar em `buildBoardZonesWorldBounds(..., { zoneRegionsByFace })`.
 */
export const TILE_ZONE_REGIONS_BY_FACE: Readonly<
  Record<string, Readonly<Record<TileLocalZoneId, ZoneRectUV>>>
> = Object.fromEntries(
  Object.entries(TILE_ARCHITECTURE).map(([face, spec]) => [face, spec.zoneRegions]),
)

export interface ResolvedWallLocal {
  readonly localPosition: WorldVec3
  readonly localRotationY: number
  readonly length: number
  readonly scale: WorldVec3
}

export type TilePlacementInput = Pick<BoardTileData, 'id' | 'face' | 'coord' | 'orientation'> & {
  readonly size?: number
  readonly dimension?: number
}

export interface ResolvedWallWorld {
  readonly roomIds?: readonly string[]
  readonly tileId: string
  readonly face: string
  readonly start: WorldVec3
  readonly end: WorldVec3
  readonly center: WorldVec3
  readonly rotationY: number
  readonly length: number
  readonly scale: WorldVec3
  readonly halfThickness: number
}

export interface ResolvedPropLocal {
  readonly asset: PropPlacementUV['asset']
  readonly localPosition: WorldVec3
  readonly rotationY: number
  readonly scale: number
}

/**
 * Resolve um segmento de parede normalizado [0..1] para transformações locais da peça,
 * escalando proporcionalmente ao `tileSize` (resistente a resize).
 */
export function resolveWallSegmentLocal(
  wall: WallSegmentUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedWallLocal {
  const x0 = (wall.u0 - 0.5) * tileSize
  const z0 = (wall.v0 - 0.5) * tileSize
  const x1 = (wall.u1 - 0.5) * tileSize
  const z1 = (wall.v1 - 0.5) * tileSize

  const dx = x1 - x0
  const dz = z1 - z0
  const length = Math.hypot(dx, dz)
  const scaleRatio = tileSize / DEFAULT_TILE_SIZE

  return {
    localPosition: [cleanZero((x0 + x1) / 2), 0, cleanZero((z0 + z1) / 2)],
    localRotationY: cleanZero(-Math.atan2(dz, dx)),
    length,
    scale: [
      length / WALL_MODEL_NATIVE_LENGTH,
      WALL_BASE_HEIGHT_SCALE * scaleRatio,
      WALL_BASE_THICKNESS_SCALE * scaleRatio,
    ],
  }
}

function makeResolvedWallWorld(
  tileId: string,
  face: string,
  sx: number,
  sz: number,
  ex: number,
  ez: number,
  effectiveSize: number,
): ResolvedWallWorld {
  const dx = ex - sx
  const dz = ez - sz
  const length = Math.hypot(dx, dz)
  const scaleRatio = effectiveSize / DEFAULT_TILE_SIZE
  return {
    tileId,
    face,
    start: [cleanZero(sx), 0, cleanZero(sz)],
    end: [cleanZero(ex), 0, cleanZero(ez)],
    center: [cleanZero((sx + ex) / 2), 0, cleanZero((sz + ez) / 2)],
    rotationY: cleanZero(-Math.atan2(dz, dx)),
    length,
    scale: [
      length / WALL_MODEL_NATIVE_LENGTH,
      WALL_BASE_HEIGHT_SCALE * scaleRatio,
      WALL_BASE_THICKNESS_SCALE * scaleRatio,
    ],
    halfThickness: WALL_HALF_THICKNESS_WORLD * scaleRatio,
  }
}

/**
 * Projeta um segmento de parede local para coordenadas de mundo XZ, respeitando posição,
 * rotação da peça (`0° | 90° | 180° | 270°`) e `tileSize`.
 */
export function resolveWallSegmentWorld(
  tile: TilePlacementInput,
  wall: WallSegmentUV,
  grid: BoardGridMetrics,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedWallWorld {
  const effectiveSize = tile.size ?? tile.dimension ?? tileSize
  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tile.coord, grid)

  const lx0 = (wall.u0 - 0.5) * effectiveSize
  const lz0 = (wall.v0 - 0.5) * effectiveSize
  const lx1 = (wall.u1 - 0.5) * effectiveSize
  const lz1 = (wall.v1 - 0.5) * effectiveSize

  const [rx0, rz0] = rotateLocalOffsetXZ(lx0, lz0, tile.orientation)
  const [rx1, rz1] = rotateLocalOffsetXZ(lx1, lz1, tile.orientation)

  const sx = cleanZero(tileCenterX + rx0)
  const sz = cleanZero(tileCenterZ + rz0)
  const ex = cleanZero(tileCenterX + rx1)
  const ez = cleanZero(tileCenterZ + rz1)

  return makeResolvedWallWorld(tile.id, tile.face, sx, sz, ex, ez, effectiveSize)
}

type Interval1D = readonly [number, number]

function mergeIntervals1D(intervals: readonly Interval1D[], eps = 1e-4): Interval1D[] {
  if (intervals.length === 0) return []
  const sorted = [...intervals].sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = [[sorted[0][0], sorted[0][1]]]
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]
    const last = merged[merged.length - 1]
    if (cur[0] <= last[1] + eps) {
      if (cur[1] > last[1]) last[1] = cur[1]
    } else {
      merged.push([cur[0], cur[1]])
    }
  }
  return merged
}

function intersectIntervals1D(
  a: readonly Interval1D[],
  b: readonly Interval1D[],
  minLen = 0.05,
): Interval1D[] {
  const out: Interval1D[] = []
  for (const [a0, a1] of a) {
    for (const [b0, b1] of b) {
      const lo = Math.max(a0, b0)
      const hi = Math.min(a1, b1)
      if (hi - lo > minLen) out.push([lo, hi])
    }
  }
  return mergeIntervals1D(out)
}

function subtractIntervals1D(
  base: readonly Interval1D[],
  cut: readonly Interval1D[],
  minLen = 0.05,
): Interval1D[] {
  let result: Interval1D[] = [...base]
  for (const [c0, c1] of cut) {
    const next: Interval1D[] = []
    for (const [b0, b1] of result) {
      if (c1 <= b0 + 1e-5 || c0 >= b1 - 1e-5) {
        next.push([b0, b1])
      } else {
        if (c0 - b0 > minLen) next.push([b0, c0])
        if (b1 - c1 > minLen) next.push([c1, b1])
      }
    }
    result = next
  }
  return result
}

/**
 * Retorna todos os segmentos de parede 3D do tabuleiro em coordenadas de mundo XZ,
 * deduplicando automaticamente paredes duplas paralelas nas emendas compartilhadas entre peças
 * vizinhas (substituindo o par sobreposto por uma única parede centralizada na costura).
 */
export function collectBoardWallsWorld(
  tiles: readonly TilePlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
  finishes?: (spec: TileArchitectureSpec) => readonly (WallSegmentUV & { rooms: readonly number[] })[],
): readonly ResolvedWallWorld[] {
  const grid = computeBoardGridMetrics(tiles, tileSize)
  const raw: ResolvedWallWorld[] = []
  const tileCoordSet = new Set<string>()

  for (const tile of tiles) {
    tileCoordSet.add(`${tile.coord.col},${tile.coord.row}`)
    const spec = TILE_ARCHITECTURE[tile.face]
    if (!spec) continue
    if (finishes) {
      for (const wall of finishes(spec)) {
        raw.push({
          ...resolveWallSegmentWorld(tile, wall, grid, tileSize),
          roomIds: wall.rooms.map(room => `${tile.id}:${room}`),
        })
      }
      continue
    }
    for (const wall of spec.walls) {
      raw.push(resolveWallSegmentWorld(tile, wall, grid, tileSize))
    }
  }

  if (tiles.length <= 1) return raw

  interface SharedSeam {
    readonly key: string
    readonly axis: 'x' | 'z'
    readonly coord: number
    readonly spanMin: number
    readonly spanMax: number
  }

  const seams: SharedSeam[] = []
  for (const tile of tiles) {
    const { col, row } = tile.coord
    if (tileCoordSet.has(`${col + 1},${row}`)) {
      const seamX = cleanZero(grid.minX + (col - grid.minCol + 1) * tileSize)
      const rowMinZ = cleanZero(grid.minZ + (row - grid.minRow) * tileSize)
      const rowMaxZ = cleanZero(rowMinZ + tileSize)
      seams.push({
        key: `x:${seamX.toFixed(4)}:${row}`,
        axis: 'x',
        coord: seamX,
        spanMin: rowMinZ,
        spanMax: rowMaxZ,
      })
    }
    if (tileCoordSet.has(`${col},${row + 1}`)) {
      const seamZ = cleanZero(grid.minZ + (row - grid.minRow + 1) * tileSize)
      const colMinX = cleanZero(grid.minX + (col - grid.minCol) * tileSize)
      const colMaxX = cleanZero(colMinX + tileSize)
      seams.push({
        key: `z:${seamZ.toFixed(4)}:${col}`,
        axis: 'z',
        coord: seamZ,
        spanMin: colMinX,
        spanMax: colMaxX,
      })
    }
  }

  if (seams.length === 0) return raw

  const insetWorld = WALL_EDGE_INSET_UV * tileSize
  const seamTol = insetWorld + 0.05 * (tileSize / DEFAULT_TILE_SIZE)

  interface SeamBucket {
    readonly seam: SharedSeam
    readonly neg: ResolvedWallWorld[]
    readonly pos: ResolvedWallWorld[]
  }

  const buckets = new Map<string, SeamBucket>()
  const consumedIndices = new Set<number>()

  for (let i = 0; i < raw.length; i++) {
    const w = raw[i]
    const isVert = Math.abs(w.start[0] - w.end[0]) < 1e-4
    const isHoriz = Math.abs(w.start[2] - w.end[2]) < 1e-4
    if (!isVert && !isHoriz) continue

    for (const seam of seams) {
      if (seam.axis === 'x' && isVert) {
        const dx = w.start[0] - seam.coord
        if (Math.abs(dx) <= seamTol) {
          const zLo = Math.min(w.start[2], w.end[2])
          const zHi = Math.max(w.start[2], w.end[2])
          if (zLo >= seam.spanMin - 0.05 && zHi <= seam.spanMax + 0.05) {
            let bucket = buckets.get(seam.key)
            if (!bucket) {
              bucket = { seam, neg: [], pos: [] }
              buckets.set(seam.key, bucket)
            }
            if (dx <= 0) bucket.neg.push(w)
            else bucket.pos.push(w)
            consumedIndices.add(i)
            break
          }
        }
      } else if (seam.axis === 'z' && isHoriz) {
        const dz = w.start[2] - seam.coord
        if (Math.abs(dz) <= seamTol) {
          const xLo = Math.min(w.start[0], w.end[0])
          const xHi = Math.max(w.start[0], w.end[0])
          if (xLo >= seam.spanMin - 0.05 && xHi <= seam.spanMax + 0.05) {
            let bucket = buckets.get(seam.key)
            if (!bucket) {
              bucket = { seam, neg: [], pos: [] }
              buckets.set(seam.key, bucket)
            }
            if (dz <= 0) bucket.neg.push(w)
            else bucket.pos.push(w)
            consumedIndices.add(i)
            break
          }
        }
      }
    }
  }

  const out: ResolvedWallWorld[] = []
  for (let i = 0; i < raw.length; i++) {
    if (!consumedIndices.has(i)) out.push(raw[i])
  }

  const minSegLen = 0.05 * (tileSize / DEFAULT_TILE_SIZE)

  for (const { seam, neg, pos } of buckets.values()) {
    if (neg.length === 0) {
      out.push(...pos)
      continue
    }
    if (pos.length === 0) {
      out.push(...neg)
      continue
    }

    const toInterval = (w: ResolvedWallWorld): Interval1D =>
      seam.axis === 'x'
        ? [Math.min(w.start[2], w.end[2]), Math.max(w.start[2], w.end[2])]
        : [Math.min(w.start[0], w.end[0]), Math.max(w.start[0], w.end[0])]

    const negMerged = mergeIntervals1D(neg.map(toInterval))
    const posMerged = mergeIntervals1D(pos.map(toInterval))
    const overlap = intersectIntervals1D(negMerged, posMerged, minSegLen)
    const onlyNeg = subtractIntervals1D(negMerged, overlap, minSegLen)
    const onlyPos = subtractIntervals1D(posMerged, overlap, minSegLen)

    const negRef = neg[0]
    const posRef = pos[0]
    const negCoord = seam.axis === 'x' ? negRef.start[0] : negRef.start[2]
    const posCoord = seam.axis === 'x' ? posRef.start[0] : posRef.start[2]

    const emitWall = (
      tileId: string,
      face: string,
      fixedCoord: number,
      a: number,
      b: number,
    ) => {
      const segment = (lo: number, hi: number) => seam.axis === 'x'
        ? makeResolvedWallWorld(tileId, face, fixedCoord, lo, fixedCoord, hi, tileSize)
        : makeResolvedWallWorld(tileId, face, lo, fixedCoord, hi, fixedCoord, tileSize)
      if (!finishes) {
        out.push(segment(a, b))
        return
      }
      // A rotação do segmento vertical inverte o lado local da face.
      const sides = seam.axis === 'x' ? [pos, neg] : [neg, pos]
      const sources = sides.flat().filter(w => tileId.split('+').includes(w.tileId))
      const cuts = [...new Set([a, b, ...sources.flatMap(toInterval).filter(v => v > a && v < b)])]
        .sort((x, y) => x - y)
      for (let i = 1; i < cuts.length; i++) {
        const lo = cuts[i - 1], hi = cuts[i]
        const mid = (lo + hi) / 2
        const byDistance = sources.map(w => {
          const [start, end] = toInterval(w)
          return { w, distance: Math.max(0, start - mid, mid - end) }
        }).sort((x, y) => x.distance - y.distance)
        const owners = new Map<string, string>()
        for (const { w } of byDistance) {
          if (!owners.has(w.tileId)) owners.set(w.tileId, w.roomIds![0])
        }
        const roomIds = sources.map(w => owners.get(w.tileId)!)
        out.push({ ...segment(lo, hi), roomIds: [...new Set(roomIds)] })
      }
    }

    for (const [lo, hi] of overlap) {
      emitWall(`${negRef.tileId}+${posRef.tileId}`, `${negRef.face}+${posRef.face}`, seam.coord, lo, hi)
    }
    for (const [lo, hi] of onlyNeg) {
      emitWall(negRef.tileId, negRef.face, negCoord, lo, hi)
    }
    for (const [lo, hi] of onlyPos) {
      emitWall(posRef.tileId, posRef.face, posCoord, lo, hi)
    }
  }

  return out
}

/**
 * Resolve um adereço normalizado [0..1] para posição e escala locais proporcionais a `tileSize`.
 */
export function resolvePropPlacementLocal(
  prop: PropPlacementUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedPropLocal {
  const scaleRatio = tileSize / DEFAULT_TILE_SIZE
  return {
    asset: prop.asset,
    localPosition: [
      cleanZero((prop.u - 0.5) * tileSize),
      0,
      cleanZero((prop.v - 0.5) * tileSize),
    ],
    rotationY: prop.rotationY,
    scale: prop.baseScale * scaleRatio,
  }
}

/**
 * Extrai `{ tileId, localId }` de um `doorId` no formato do motor (`t<n>:door:d<k>` ou `t<n>:d<k>`).
 */
export function parseTileDoorId(
  doorId: string,
): { readonly tileId: string; readonly localId: string } | null {
  const parts = doorId.split(':')
  if (parts.length === 3 && parts[1] === 'door' && parts[0] && parts[2]) {
    return { tileId: parts[0], localId: parts[2] }
  }
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { tileId: parts[0], localId: parts[1] }
  }
  return null
}

/**
 * Projeta uma âncora normalizada de porta para coordenadas de mundo, respeitando
 * rotação (`0° | 90° | 180° | 270°`) e `tileSize`.
 */
export function resolveDoorAnchorWorld(
  tile: Pick<BoardTileData, 'coord' | 'orientation'> & {
    readonly size?: number
    readonly dimension?: number
  },
  anchor: DoorAnchorUV,
  grid: BoardGridMetrics,
  tileSize: number = DEFAULT_TILE_SIZE,
): EdgeMidpointResult {
  const effectiveSize = tile.size ?? tile.dimension ?? tileSize
  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tile.coord, grid)

  const localX = (anchor.u - 0.5) * effectiveSize
  const localZ = (anchor.v - 0.5) * effectiveSize
  const [rotX, rotZ] = rotateLocalOffsetXZ(localX, localZ, tile.orientation)

  const isRotatedOdd = tile.orientation === 90 || tile.orientation === 270
  const worldAxis: 'horizontal' | 'vertical' =
    anchor.orientation === 'horizontal'
      ? isRotatedOdd
        ? 'horizontal'
        : 'vertical'
      : isRotatedOdd
        ? 'vertical'
        : 'horizontal'

  const rotationY = worldAxis === 'vertical' ? 0 : Math.PI / 2
  const normal: WorldVec3 = worldAxis === 'vertical' ? [0, 0, 1] : [1, 0, 0]

  return {
    position: [cleanZero(tileCenterX + rotX), 0, cleanZero(tileCenterZ + rotZ)],
    rotationY,
    axis: worldAxis,
    normal,
    span: DOOR_OPENING_HALF_UV * 2 * effectiveSize,
  }
}

/**
 * Resolve o posicionamento de mundo de uma porta do motor a partir de `TILE_ARCHITECTURE`.
 */
export function resolveBoardDoorPlacement(
  doorId: string,
  tiles: readonly TilePlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
): EdgeMidpointResult | null {
  const parsed = parseTileDoorId(doorId)
  if (!parsed) return null

  const tile = tiles.find(t => t.id === parsed.tileId)
  if (!tile) return null

  const spec = TILE_ARCHITECTURE[tile.face]
  const anchor = spec?.doors[parsed.localId]
  if (!anchor) return null

  const grid = computeBoardGridMetrics(tiles, tileSize)
  return resolveDoorAnchorWorld(tile, anchor, grid, tileSize)
}

/**
 * Distância mínima no plano XZ de um ponto `(px, pz)` até o segmento `[ax, az]–[bx, bz]`.
 */
export function pointToSegmentDistanceXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax
  const vz = bz - az
  const lenSq = vx * vx + vz * vz
  if (lenSq < 1e-12) return Math.hypot(px - ax, pz - az)
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq))
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz))
}

/**
 * Verifica se dois segmentos no plano XZ se cruzam propriamente (incluindo toque dentro de `eps`).
 */
export function segmentsIntersectXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
  eps: number = 1e-5,
): boolean {
  const cross = (ux: number, uz: number, vx: number, vz: number) => ux * vz - uz * vx
  const rX = bx - ax
  const rZ = bz - az
  const sX = dx - cx
  const sZ = dz - cz

  const denom = cross(rX, rZ, sX, sZ)
  const qpX = cx - ax
  const qpZ = cz - az

  if (Math.abs(denom) < 1e-9) {
    if (Math.abs(cross(qpX, qpZ, rX, rZ)) > eps) return false
    const rLenSq = rX * rX + rZ * rZ
    if (rLenSq < 1e-12) return false
    const t0 = (qpX * rX + qpZ * rZ) / rLenSq
    const t1 = ((dx - ax) * rX + (dz - az) * rZ) / rLenSq
    const lo = Math.min(t0, t1)
    const hi = Math.max(t0, t1)
    return hi >= -eps && lo <= 1 + eps
  }

  const t = cross(qpX, qpZ, sX, sZ) / denom
  const u = cross(qpX, qpZ, rX, rZ) / denom
  return t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps
}

/**
 * Verifica se um segmento de parede cruza o interior estrito de um retângulo axis-aligned XZ.
 */
export function segmentCrossesRectInteriorXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  margin: number = 0.04,
): boolean {
  const iMinX = minX + margin
  const iMaxX = maxX - margin
  const iMinZ = minZ + margin
  const iMaxZ = maxZ - margin
  if (iMinX >= iMaxX || iMinZ >= iMaxZ) return false

  const dx = bx - ax
  const dz = bz - az
  let t0 = 0
  let t1 = 1
  const checks: readonly (readonly [number, number])[] = [
    [-dx, ax - iMinX],
    [dx, iMaxX - ax],
    [-dz, az - iMinZ],
    [dz, iMaxZ - az],
  ]

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-12) {
      if (q <= 0) return false
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return false
        if (r > t0) t0 = r
      } else {
        if (r < t0) return false
        if (r < t1) t1 = r
      }
    }
  }
  return t1 > t0 + 1e-6
}

export type ResolvedDoorWorld = EdgeMidpointResult
export type ResolvedPropWorld = ResolvedPropLocal
export type { QuarterTurn }

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value
}
