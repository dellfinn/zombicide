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
 * Arquitetura normalizada [0..1] × [0..1] para todas as 18 faces oficiais (1R–9V).
 *
 * Sistema de coordenadas local (antes da rotação da peça):
 * - u ∈ [0, 1] mapeia para localX = (u - 0.5) * tileSize (Oeste → Leste, -X → +X)
 * - v ∈ [0, 1] mapeia para localZ = (v - 0.5) * tileSize (Norte → Sul, -Z → +Z)
 *
 * Fonte única da verdade derivada de `TILE_DEFINITIONS` + divisores proporcionais `{ splitU, splitV }`:
 * - Garante matematicamente que:
 *   1. Nenhuma parede atravessa conexões abertas (`passage === 'open'`), intra-peça ou inter-peça.
 *   2. Toda conexão `wall` possui parede sólida 3D exatamente na fronteira entre as duas zonas.
 *   3. Toda conexão `door` possui parede com vão aberto e porta 3D centralizada na fronteira.
 *   4. Os recortes `zoneRegions` (usados nos overlays de hover/seleção, sombras e spawns)
 *      alinham-se exatamente às paredes, sem jamais vazar além da alvenaria.
 */

export type TileQuadrant = 'nw' | 'ne' | 'sw' | 'se'
export type DoorWallOrientation = 'horizontal' | 'vertical'

export interface ZoneRectUV {
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
}

export interface TileSplitSpec {
  readonly splitU: number
  readonly splitV: number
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
  readonly zoneRegions: Readonly<Record<TileQuadrant, ZoneRectUV>>
  readonly buildingZones: readonly TileQuadrant[]
  readonly walls: readonly WallSegmentUV[]
  readonly doors: Readonly<Record<string, DoorAnchorUV>>
  readonly props: readonly PropPlacementUV[]
}

/** Comprimento nativo (em unidades de mundo com escala 1) do GLB `muralha`. */
export const WALL_MODEL_NATIVE_LENGTH = 2.496
/** Escalas base de altura e espessura da parede para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_BASE_HEIGHT_SCALE = 0.39
export const WALL_BASE_THICKNESS_SCALE = 0.51
/** Meia-espessura efetiva da malha de parede em unidades de mundo para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_HALF_THICKNESS_WORLD = 0.115
/** Recuo mínimo da parede externa nas bordas da peça (evita sobreposição exata entre peças adjacentes). */
export const WALL_EDGE_INSET_UV = 0.014
/** Meia-abertura padrão (em UV normalizado) reservada na parede para encaixe da porta 3D. */
export const DOOR_OPENING_HALF_UV = 0.085

/**
 * Divisores proporcionais `{ splitU, splitV }` calibrados para cada uma das 18 faces oficiais
 * (`references/map/tiles/BP-tile-*.webp`), mantendo cada cômodo (`building`) dentro de sua
 * região real e preservando área útil mínima para overlays, miniaturas e selos de spawn.
 */
export const TILE_SPLIT_BY_FACE: Readonly<Record<string, TileSplitSpec>> = {
  '1R': { splitU: 0.62, splitV: 0.56 },
  '1V': { splitU: 0.48, splitV: 0.52 },
  '2R': { splitU: 0.60, splitV: 0.60 },
  '2V': { splitU: 0.56, splitV: 0.60 },
  '3R': { splitU: 0.60, splitV: 0.58 },
  '3V': { splitU: 0.40, splitV: 0.58 },
  '4R': { splitU: 0.60, splitV: 0.58 },
  '4V': { splitU: 0.62, splitV: 0.42 },
  '5R': { splitU: 0.62, splitV: 0.60 },
  '5V': { splitU: 0.60, splitV: 0.60 },
  '6R': { splitU: 0.42, splitV: 0.58 },
  '6V': { splitU: 0.58, splitV: 0.60 },
  '7R': { splitU: 0.58, splitV: 0.42 },
  '7V': { splitU: 0.62, splitV: 0.42 },
  '8R': { splitU: 0.52, splitV: 0.44 },
  '8V': { splitU: 0.60, splitV: 0.60 },
  '9R': { splitU: 0.56, splitV: 0.44 },
  '9V': { splitU: 0.42, splitV: 0.60 },
}

const DEFAULT_PROPS_BY_FACE: Readonly<Record<string, readonly PropPlacementUV[]>> = {
  '1V': [
    { asset: 'barril', u: 0.14, v: 0.14, rotationY: 0.4, baseScale: 0.52 },
    { asset: 'caixa', u: 0.34, v: 0.16, rotationY: 0.12, baseScale: 0.48 },
  ],
  '2R': [
    { asset: 'escombros', u: 0.84, v: 0.82, rotationY: 0.35, baseScale: 0.55 },
  ],
  '8V': [
    { asset: 'barril', u: 0.86, v: 0.84, rotationY: 1.1, baseScale: 0.5 },
  ],
  '9V': [
    { asset: 'caixa', u: 0.86, v: 0.84, rotationY: 0.6, baseScale: 0.48 },
  ],
}

export function buildZoneRegionsFromSplit(
  split: TileSplitSpec,
): Readonly<Record<TileQuadrant, ZoneRectUV>> {
  const { splitU, splitV } = split
  return {
    nw: { u0: 0, v0: 0, u1: splitU, v1: splitV },
    ne: { u0: splitU, v0: 0, u1: 1, v1: splitV },
    sw: { u0: 0, v0: splitV, u1: splitU, v1: 1 },
    se: { u0: splitU, v0: splitV, u1: 1, v1: 1 },
  }
}

function pushWallWithDoorGap(
  walls: WallSegmentUV[],
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  doorU: number,
  doorV: number,
  gapHalf: number,
): void {
  const dx = u1 - u0
  const dy = v1 - v0
  const len = Math.hypot(dx, dy)
  if (len <= gapHalf * 2 + 0.02) return

  const ux = dx / len
  const uy = dy / len
  const proj = (doorU - u0) * ux + (doorV - v0) * uy
  const gapStart = Math.max(0, proj - gapHalf)
  const gapEnd = Math.min(len, proj + gapHalf)

  if (gapStart > 0.025) {
    walls.push({
      u0,
      v0,
      u1: u0 + ux * gapStart,
      v1: v0 + uy * gapStart,
    })
  }
  if (len - gapEnd > 0.025) {
    walls.push({
      u0: u0 + ux * gapEnd,
      v0: v0 + uy * gapEnd,
      u1,
      v1,
    })
  }
}

/**
 * Deriva deterministicamente `zoneRegions`, `walls` e `doors` a partir da definição lógica
 * oficial da peça (`TileDefinition`) e dos divisores `{ splitU, splitV }`.
 */
export function deriveTileArchitectureFromDefinition(
  def: TileDefinition,
  split: TileSplitSpec,
  props: readonly PropPlacementUV[] = [],
): TileArchitectureSpec {
  const zoneRegions = buildZoneRegionsFromSplit(split)
  const { splitU, splitV } = split
  const walls: WallSegmentUV[] = []
  const doors: Record<string, DoorAnchorUV> = {}

  const buildingZones = def.zones
    .filter(z => z.category === 'building')
    .map(z => z.localId as TileQuadrant)

  // 1. Conexões internas entre quadrantes (nw-ne, sw-se, nw-sw, ne-se)
  for (const conn of def.connections) {
    const a = conn.fromLocalZoneId as TileQuadrant
    const b = conn.toLocalZoneId as TileQuadrant
    const key = [a, b].sort().join('-')

    let seg: readonly [number, number, number, number] | null = null
    let orientation: DoorWallOrientation = 'vertical'

    if (key === 'ne-nw') {
      seg = [splitU, 0, splitU, splitV]
      orientation = 'vertical'
    } else if (key === 'se-sw') {
      seg = [splitU, splitV, splitU, 1]
      orientation = 'vertical'
    } else if (key === 'nw-sw') {
      seg = [0, splitV, splitU, splitV]
      orientation = 'horizontal'
    } else if (key === 'ne-se') {
      seg = [splitU, splitV, 1, splitV]
      orientation = 'horizontal'
    }

    if (!seg) continue
    const [u0, v0, u1, v1] = seg

    if (conn.kind === 'wall') {
      walls.push({ u0, v0, u1, v1 })
    } else if (conn.kind === 'door' && conn.doorLocalId) {
      const doorU = (u0 + u1) / 2
      const doorV = (v0 + v1) / 2
      doors[conn.doorLocalId] = { u: doorU, v: doorV, orientation }
      pushWallWithDoorGap(walls, u0, v0, u1, v1, doorU, doorV, DOOR_OPENING_HALF_UV)
    }
    // conn.kind === 'open' -> ZERO parede, passagem 100% desobstruída!
  }

  // 2. Conectores de borda externa (apenas onde o motor declara `kind === 'wall'`)
  const inset = WALL_EDGE_INSET_UV
  for (const ec of def.edgeConnectors) {
    if (ec.kind !== 'wall') continue
    const rect = zoneRegions[ec.localZoneId as TileQuadrant]
    if (!rect) continue

    const edge: CardinalEdge = ec.edge
    if (edge === 'north') {
      walls.push({ u0: rect.u0, v0: inset, u1: rect.u1, v1: inset })
    } else if (edge === 'south') {
      walls.push({ u0: rect.u0, v0: 1 - inset, u1: rect.u1, v1: 1 - inset })
    } else if (edge === 'west') {
      walls.push({ u0: inset, v0: rect.v0, u1: inset, v1: rect.v1 })
    } else if (edge === 'east') {
      walls.push({ u0: 1 - inset, v0: rect.v0, u1: 1 - inset, v1: rect.v1 })
    }
  }

  return {
    face: def.face,
    split,
    zoneRegions,
    buildingZones,
    walls,
    doors,
    props,
  }
}

function buildTileArchitectureCatalog(): Readonly<Record<string, TileArchitectureSpec>> {
  const out: Record<string, TileArchitectureSpec> = {}
  for (const def of Object.values(TILE_DEFINITIONS)) {
    const split = TILE_SPLIT_BY_FACE[def.face] ?? { splitU: 0.5, splitV: 0.5 }
    const props = DEFAULT_PROPS_BY_FACE[def.face] ?? []
    out[def.face] = deriveTileArchitectureFromDefinition(def, split, props)
  }
  return out
}

export const TILE_ARCHITECTURE: Readonly<Record<string, TileArchitectureSpec>> =
  buildTileArchitectureCatalog()

/**
 * Mapa pronto para injetar em `buildBoardZonesWorldBounds(..., { zoneRegionsByFace })`.
 */
export const TILE_ZONE_REGIONS_BY_FACE: Readonly<
  Record<string, Readonly<Record<TileQuadrant, ZoneRectUV>>>
> = Object.fromEntries(
  Object.entries(TILE_ARCHITECTURE).map(([face, spec]) => [face, spec.zoneRegions]),
)

export interface ResolvedWallLocal {
  readonly localPosition: WorldVec3
  readonly localRotationY: number
  readonly length: number
  readonly scale: WorldVec3
}

export interface ResolvedWallWorld {
  readonly tileId: string
  readonly face: string
  readonly start: WorldVec3
  readonly end: WorldVec3
  readonly center: WorldVec3
  readonly length: number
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

/**
 * Projeta um segmento de parede local para coordenadas de mundo XZ, respeitando posição,
 * rotação da peça (`0° | 90° | 180° | 270°`) e `tileSize`.
 */
export type TilePlacementInput = Pick<BoardTileData, 'id' | 'face' | 'coord' | 'orientation'> & {
  readonly size?: number
  readonly dimension?: number
}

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

  return {
    tileId: tile.id,
    face: tile.face,
    start: [sx, 0, sz],
    end: [ex, 0, ez],
    center: [cleanZero((sx + ex) / 2), 0, cleanZero((sz + ez) / 2)],
    length: Math.hypot(ex - sx, ez - sz),
    halfThickness: WALL_HALF_THICKNESS_WORLD * (effectiveSize / DEFAULT_TILE_SIZE),
  }
}

/**
 * Retorna todos os segmentos de parede 3D do tabuleiro em coordenadas de mundo XZ.
 */
export function collectBoardWallsWorld(
  tiles: readonly TilePlacementInput[],
  tileSize: number = DEFAULT_TILE_SIZE,
): readonly ResolvedWallWorld[] {
  const grid = computeBoardGridMetrics(tiles, tileSize)
  const out: ResolvedWallWorld[] = []
  for (const tile of tiles) {
    const spec = TILE_ARCHITECTURE[tile.face]
    if (!spec) continue
    for (const wall of spec.walls) {
      out.push(resolveWallSegmentWorld(tile, wall, grid, tileSize))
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
  tile: Pick<BoardTileData, 'coord' | 'orientation'> & { readonly size?: number; readonly dimension?: number },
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

  // Em DoorMarker3D: rotationY = 0 coloca a folha ao longo de X (parede horizontal / passagem N-S),
  // e rotationY = Math.PI / 2 coloca a folha ao longo de Z (parede vertical / passagem O-L).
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
 * Retorna `null` se o `doorId` ou a face não tiverem âncora registrada.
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
    // Paralelos/colineares: testa se há sobreposição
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

  // Algoritmo de Liang-Barsky para recorte de segmento contra o retângulo interno estrito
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
