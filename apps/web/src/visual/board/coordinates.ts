import type {
  BoardBounds,
  BoardGridMetrics,
  BoardTileData,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
  TileGridCoord,
  TileSurfaceLayout,
  WorldVec3,
  ZoneWorldBounds,
} from './types'

import {
  BOARD_TILE_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
} from '../boardScale.ts'

/**
 * Constantes do Contrato Compartilhado 3D entre todos os módulos visuais.
 */
export {
  BOARD_TILE_SCALE,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  REFERENCE_TILE_SIZE,
  getArchitecturalScale,
  getTileScaleRatio,
}
export const BOARD_SURFACE_Y = 0
export const NAVIGATION_OVERLAY_MIN_Y = 0.02
export const NAVIGATION_OVERLAY_MAX_Y = 0.06
export const MINIATURE_BASE_Y = 0

const ASPECT_TOLERANCE = 0.01

/**
 * Converte uma rotação em quartos de volta (sentido horário visto de +Y)
 * para o ângulo Three.js `rotation.y` em radianos.
 */
export function quarterTurnToRadians(rotation: QuarterTurn): number {
  if (rotation === 0) return 0
  return -(rotation * Math.PI) / 180
}

/**
 * Normaliza qualquer ângulo múltiplo de 90° (positivo ou negativo) para `QuarterTurn`.
 */
export function normalizeQuarterTurn(degrees: number): QuarterTurn {
  const snapped = Math.round(degrees / 90) * 90
  const mod = ((snapped % 360) + 360) % 360
  if (mod === 90 || mod === 180 || mod === 270) return mod
  return 0
}

/**
 * Resolve o tamanho físico da peça respeitando `size`, `dimension` ou o padrão (5).
 */
export function resolveTileSize(
  tile: Pick<BoardTileData, 'size' | 'dimension'>,
  fallback: number = DEFAULT_TILE_SIZE,
): number {
  const candidate = tile.size ?? tile.dimension ?? fallback
  if (!Number.isFinite(candidate) || candidate <= 0) {
    throw new Error(`Tamanho de peça inválido: ${String(candidate)}`)
  }
  return candidate
}

/**
 * Calcula as métricas de grade e limites mundiais do tabuleiro centralizado em (0, 0, 0).
 */
export function computeBoardGridMetrics(
  tiles: readonly Pick<BoardTileData, 'coord'>[],
  tileSize: number = DEFAULT_TILE_SIZE,
  tileThickness: number = DEFAULT_TILE_THICKNESS,
): BoardGridMetrics {
  if (!Number.isFinite(tileSize) || tileSize <= 0) {
    throw new Error(`tileSize inválido: ${String(tileSize)}`)
  }
  if (!Number.isFinite(tileThickness) || tileThickness <= 0) {
    throw new Error(`tileThickness inválido: ${String(tileThickness)}`)
  }

  if (tiles.length === 0) {
    return {
      minCol: 0,
      maxCol: -1,
      minRow: 0,
      maxRow: -1,
      cols: 0,
      rows: 0,
      tileSize,
      tileThickness,
      width: 0,
      depth: 0,
      minX: 0,
      maxX: 0,
      minZ: 0,
      maxZ: 0,
      center: [0, BOARD_SURFACE_Y, 0],
    }
  }

  let minCol = Infinity
  let maxCol = -Infinity
  let minRow = Infinity
  let maxRow = -Infinity

  for (const tile of tiles) {
    if (tile.coord.col < minCol) minCol = tile.coord.col
    if (tile.coord.col > maxCol) maxCol = tile.coord.col
    if (tile.coord.row < minRow) minRow = tile.coord.row
    if (tile.coord.row > maxRow) maxRow = tile.coord.row
  }

  const cols = maxCol - minCol + 1
  const rows = maxRow - minRow + 1
  const width = cols * tileSize
  const depth = rows * tileSize

  return {
    minCol,
    maxCol,
    minRow,
    maxRow,
    cols,
    rows,
    tileSize,
    tileThickness,
    width,
    depth,
    minX: -width / 2,
    maxX: width / 2,
    minZ: -depth / 2,
    maxZ: depth / 2,
    center: [0, BOARD_SURFACE_Y, 0],
  }
}

/**
 * Retorna apenas o `BoardBounds` público (para consumo direto por CameraController).
 */
export function computeBoardBounds(
  tiles: readonly Pick<BoardTileData, 'coord'>[],
  tileSize: number = DEFAULT_TILE_SIZE,
  tileThickness: number = DEFAULT_TILE_THICKNESS,
): BoardBounds {
  const {
    minX,
    maxX,
    minZ,
    maxZ,
    width,
    depth,
    center,
    cols,
    rows,
    tileSize: resolvedSize,
    tileThickness: resolvedThickness,
  } = computeBoardGridMetrics(tiles, tileSize, tileThickness)

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    width,
    depth,
    center,
    cols,
    rows,
    tileSize: resolvedSize,
    tileThickness: resolvedThickness,
  }
}

/**
 * Converte a coordenada de grade (col, row) de uma peça para o centro mundial no topo Y = 0.
 */
export function tileCoordToWorldCenter(
  coord: TileGridCoord,
  metrics: BoardGridMetrics,
  surfaceY: number = BOARD_SURFACE_Y,
): WorldVec3 {
  const x = (coord.col - metrics.minCol + 0.5) * metrics.tileSize - metrics.width / 2
  const z = (coord.row - metrics.minRow + 0.5) * metrics.tileSize - metrics.depth / 2
  return [cleanZero(x), cleanZero(surfaceY), cleanZero(z)]
}

/**
 * Converte uma posição mundial (x, y, z) para a coordenada discreta (col, row) da peça.
 * Retorna `null` se o ponto estiver fora dos limites físicos do tabuleiro.
 */
export function worldToTileCoord(
  worldPos: WorldVec3,
  metrics: BoardGridMetrics,
): TileGridCoord | null {
  if (metrics.cols === 0 || metrics.rows === 0) return null

  const [x, , z] = worldPos
  if (x < metrics.minX || x > metrics.maxX || z < metrics.minZ || z > metrics.maxZ) {
    return null
  }

  const rawCol = Math.floor((x - metrics.minX) / metrics.tileSize)
  const rawRow = Math.floor((z - metrics.minZ) / metrics.tileSize)

  // Tratar borda exata maxX / maxZ de forma inclusiva na última célula
  const clampedCol = Math.min(rawCol, metrics.cols - 1)
  const clampedRow = Math.min(rawRow, metrics.rows - 1)

  return {
    col: metrics.minCol + clampedCol,
    row: metrics.minRow + clampedRow,
  }
}

/**
 * Rotaciona uma coordenada discreta local (x, y) em uma grade `gridSize × gridSize`
 * no sentido horário (idêntico a `packages/engine/board/rotation.ts`).
 */
export function rotateLocalCoord(
  localX: number,
  localY: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const max = gridSize - 1
  switch (rotation) {
    case 0:
      return { x: localX, y: localY }
    case 90:
      return { x: max - localY, y: localX }
    case 180:
      return { x: max - localX, y: max - localY }
    case 270:
      return { x: localY, y: max - localX }
  }
}

/**
 * Desfaz a rotação de uma coordenada discreta na grade `gridSize × gridSize`.
 */
export function unrotateLocalCoord(
  rotatedX: number,
  rotatedY: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const inverse = normalizeQuarterTurn(360 - rotation)
  return rotateLocalCoord(rotatedX, rotatedY, gridSize, inverse)
}

/**
 * Rotaciona um deslocamento local (offsetX, offsetZ) no plano XZ no sentido horário visto de +Y.
 */
export function rotateLocalOffsetXZ(
  offsetX: number,
  offsetZ: number,
  rotation: QuarterTurn,
): readonly [number, number] {
  switch (rotation) {
    case 0:
      return [cleanZero(offsetX), cleanZero(offsetZ)]
    case 90:
      return [cleanZero(-offsetZ), cleanZero(offsetX)]
    case 180:
      return [cleanZero(-offsetX), cleanZero(-offsetZ)]
    case 270:
      return [cleanZero(offsetZ), cleanZero(-offsetX)]
  }
}

/**
 * Desfaz a rotação de um deslocamento (offsetX, offsetZ) no plano XZ.
 */
export function unrotateLocalOffsetXZ(
  offsetX: number,
  offsetZ: number,
  rotation: QuarterTurn,
): readonly [number, number] {
  const inverse = normalizeQuarterTurn(360 - rotation)
  return rotateLocalOffsetXZ(offsetX, offsetZ, inverse)
}

export interface LocalZoneToWorldParams {
  readonly zoneId: string
  readonly tileId: string
  readonly tileCoord: TileGridCoord
  readonly localX: number
  readonly localY: number
  readonly gridSize: number
  readonly rotation: QuarterTurn
  readonly metrics: BoardGridMetrics
  readonly surfaceY?: number
}

/**
 * Converte uma zona local (localX, localY) dentro de uma peça rotacionada para `ZoneWorldBounds`.
 */
export function localZoneToWorldBounds(
  params: LocalZoneToWorldParams,
): ZoneWorldBounds {
  const {
    zoneId,
    tileId,
    tileCoord,
    localX,
    localY,
    gridSize,
    rotation,
    metrics,
    surfaceY = BOARD_SURFACE_Y,
  } = params

  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`)
  }
  if (localX < 0 || localX >= gridSize || localY < 0 || localY >= gridSize) {
    throw new Error(
      `Coordenada local (${localX}, ${localY}) fora da grade ${gridSize}×${gridSize}.`,
    )
  }

  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(
    tileCoord,
    metrics,
    surfaceY,
  )
  const cellSize = metrics.tileSize / gridSize
  const localOffsetX = (localX + 0.5) * cellSize - metrics.tileSize / 2
  const localOffsetZ = (localY + 0.5) * cellSize - metrics.tileSize / 2
  const [rotOffsetX, rotOffsetZ] = rotateLocalOffsetXZ(
    localOffsetX,
    localOffsetZ,
    rotation,
  )

  const cx = cleanZero(tileCenterX + rotOffsetX)
  const cy = cleanZero(surfaceY)
  const cz = cleanZero(tileCenterZ + rotOffsetZ)
  const half = cellSize / 2

  const polygon: readonly WorldVec3[] = [
    [cleanZero(cx - half), cy, cleanZero(cz - half)],
    [cleanZero(cx + half), cy, cleanZero(cz - half)],
    [cleanZero(cx + half), cy, cleanZero(cz + half)],
    [cleanZero(cx - half), cy, cleanZero(cz + half)],
  ]

  return {
    zoneId,
    tileId,
    center: [cx, cy, cz],
    width: cellSize,
    depth: cellSize,
    polygon,
  }
}

export interface WorldToLocalZoneParams {
  readonly worldPos: WorldVec3
  readonly tileCoord: TileGridCoord
  readonly gridSize: number
  readonly rotation: QuarterTurn
  readonly metrics: BoardGridMetrics
}

/**
 * Converte uma posição mundial (x, y, z) para a coordenada local pré-rotação (localX, localY)
 * dentro da peça especificada. Retorna `null` se o ponto estiver fora da peça.
 */
export function worldToLocalZone(
  params: WorldToLocalZoneParams,
): { readonly localX: number; readonly localY: number } | null {
  const { worldPos, tileCoord, gridSize, rotation, metrics } = params
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`)
  }

  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(tileCoord, metrics)
  const relWorldX = worldPos[0] - tileCenterX
  const relWorldZ = worldPos[2] - tileCenterZ
  const halfTile = metrics.tileSize / 2

  if (
    relWorldX < -halfTile ||
    relWorldX > halfTile ||
    relWorldZ < -halfTile ||
    relWorldZ > halfTile
  ) {
    return null
  }

  const [unrotX, unrotZ] = unrotateLocalOffsetXZ(relWorldX, relWorldZ, rotation)
  const cellSize = metrics.tileSize / gridSize
  const rawX = Math.floor((unrotX + halfTile) / cellSize)
  const rawY = Math.floor((unrotZ + halfTile) / cellSize)

  return {
    localX: Math.max(0, Math.min(gridSize - 1, rawX)),
    localY: Math.max(0, Math.min(gridSize - 1, rawY)),
  }
}

export interface LocalZoneRectUV {
  readonly u0: number
  readonly v0: number
  readonly u1: number
  readonly v1: number
}

export interface LocalZoneRectToWorldParams {
  readonly zoneId: string
  readonly tileId: string
  readonly tileCoord: TileGridCoord
  readonly rect: LocalZoneRectUV
  readonly rotation: QuarterTurn
  readonly metrics: BoardGridMetrics
  readonly surfaceY?: number
}

/**
 * Converte um retângulo normalizado [0..1] × [0..1] dentro de uma peça rotacionada para `ZoneWorldBounds`.
 * Garante que os limites de seleção/hover e centros das zonas acompanhem exatamente as paredes reais da face.
 */
export function localRectToWorldBounds(
  params: LocalZoneRectToWorldParams,
): ZoneWorldBounds {
  const {
    zoneId,
    tileId,
    tileCoord,
    rect,
    rotation,
    metrics,
    surfaceY = BOARD_SURFACE_Y,
  } = params

  const [tileCenterX, , tileCenterZ] = tileCoordToWorldCenter(
    tileCoord,
    metrics,
    surfaceY,
  )
  const cornersLocal: readonly (readonly [number, number])[] = [
    [(rect.u0 - 0.5) * metrics.tileSize, (rect.v0 - 0.5) * metrics.tileSize],
    [(rect.u1 - 0.5) * metrics.tileSize, (rect.v0 - 0.5) * metrics.tileSize],
    [(rect.u1 - 0.5) * metrics.tileSize, (rect.v1 - 0.5) * metrics.tileSize],
    [(rect.u0 - 0.5) * metrics.tileSize, (rect.v1 - 0.5) * metrics.tileSize],
  ]

  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity

  for (const [lx, lz] of cornersLocal) {
    const [rx, rz] = rotateLocalOffsetXZ(lx, lz, rotation)
    const wx = tileCenterX + rx
    const wz = tileCenterZ + rz
    if (wx < minX) minX = wx
    if (wx > maxX) maxX = wx
    if (wz < minZ) minZ = wz
    if (wz > maxZ) maxZ = wz
  }

  const cx = cleanZero((minX + maxX) / 2)
  const cy = cleanZero(surfaceY)
  const cz = cleanZero((minZ + maxZ) / 2)
  const width = cleanZero(maxX - minX)
  const depth = cleanZero(maxZ - minZ)

  const polygon: readonly WorldVec3[] = [
    [cleanZero(minX), cy, cleanZero(minZ)],
    [cleanZero(maxX), cy, cleanZero(minZ)],
    [cleanZero(maxX), cy, cleanZero(maxZ)],
    [cleanZero(minX), cy, cleanZero(maxZ)],
  ]

  return {
    zoneId,
    tileId,
    center: [cx, cy, cz],
    width,
    depth,
    polygon,
  }
}

/**
 * Constrói o mapa completo `zoneId -> ZoneWorldBounds` diretamente a partir dos contratos
 * do motor lógico (`TileDefinition` e `PlacedTile` de `packages/engine/board/`).
 * Quando `options.zoneRegionsByFace` é informado, usa os recortes normalizados [0..1]
 * alinhados às paredes reais da face; caso contrário, usa a grade uniforme `gridSize × gridSize`.
 */
export function buildBoardZonesWorldBounds(
  definitions: Readonly<Record<string, TileDefinition>>,
  placements: readonly PlacedTile[],
  options?: {
    readonly tileSize?: number
    readonly tileThickness?: number
    readonly surfaceY?: number
    readonly zoneRegionsByFace?: Readonly<
      Record<string, Readonly<Record<string, LocalZoneRectUV>>>
    >
  },
): Readonly<Record<string, ZoneWorldBounds>> {
  const tileSize = options?.tileSize ?? DEFAULT_TILE_SIZE
  const tileThickness = options?.tileThickness ?? DEFAULT_TILE_THICKNESS
  const surfaceY = options?.surfaceY ?? BOARD_SURFACE_Y
  const zoneRegionsByFace = options?.zoneRegionsByFace

  const metrics = computeBoardGridMetrics(
    placements.map(p => ({ coord: { col: p.col, row: p.row } })),
    tileSize,
    tileThickness,
  )

  const result: Record<string, ZoneWorldBounds> = {}

  for (const placed of placements) {
    const def = definitions[placed.tileDefId]
    if (!def) {
      throw new Error(`Definição de peça não encontrada: "${placed.tileDefId}".`)
    }

    const faceRegions = zoneRegionsByFace?.[def.face]

    for (const zone of def.zones) {
      const zoneId = `${placed.tileInstanceId}:${zone.localId}`
      const customRect = faceRegions?.[zone.localId]
      result[zoneId] = customRect
        ? localRectToWorldBounds({
            zoneId,
            tileId: placed.tileInstanceId,
            tileCoord: { col: placed.col, row: placed.row },
            rect: customRect,
            rotation: placed.rotation,
            metrics,
            surfaceY,
          })
        : localZoneToWorldBounds({
            zoneId,
            tileId: placed.tileInstanceId,
            tileCoord: { col: placed.col, row: placed.row },
            localX: zone.x,
            localY: zone.y,
            gridSize: def.gridSize,
            rotation: placed.rotation,
            metrics,
            surfaceY,
          })
    }
  }

  return result
}

/**
 * Calcula dimensões e deslocamento local para renderizar uma imagem na superfície da peça
 * preservando integralmente suas proporções originais (sem esticar recortes parciais
 * como 349×282 de 1V, 2R e 6R). Alinha ao topo-esquerdo (-tileSize/2), idêntico a Mission.tsx.
 */
export function computeTextureSurfaceLayout(
  naturalWidth: number,
  naturalHeight: number,
  tileSize: number = DEFAULT_TILE_SIZE,
): TileSurfaceLayout {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return {
      width: tileSize,
      depth: tileSize,
      offsetX: 0,
      offsetZ: 0,
      isPartial: false,
      aspectRatio: 1,
    }
  }

  const aspectRatio = naturalWidth / naturalHeight
  if (Math.abs(aspectRatio - 1) <= ASPECT_TOLERANCE) {
    return {
      width: tileSize,
      depth: tileSize,
      offsetX: 0,
      offsetZ: 0,
      isPartial: false,
      aspectRatio,
    }
  }

  if (aspectRatio > 1) {
    // Imagem mais larga do que alta (ex.: 349×282): mantém largura cheia e ancora na borda norte (-Z)
    const depth = tileSize / aspectRatio
    return {
      width: tileSize,
      depth,
      offsetX: 0,
      offsetZ: cleanZero(-(tileSize - depth) / 2),
      isPartial: true,
      aspectRatio,
    }
  }

  // Imagem mais alta do que larga: mantém profundidade cheia e ancora na borda oeste (-X)
  const width = tileSize * aspectRatio
  return {
    width,
    depth: tileSize,
    offsetX: cleanZero(-(tileSize - width) / 2),
    offsetZ: 0,
    isPartial: true,
    aspectRatio,
  }
}

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value
}
