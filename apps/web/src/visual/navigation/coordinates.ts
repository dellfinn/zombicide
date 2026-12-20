import {
  DEFAULT_TILE_SIZE,
  type AssembledZoneLayout,
  type BoardGridSpec,
  type DomainTileCoord,
  type DomainZoneCoord,
  type PlacedTile,
  type PointerNDC,
  type QuarterTurn,
  type ScreenPoint,
  type TextureUV,
  type TileDefinition,
  type ViewportRect,
  type WorldVec3,
  type ZoneId,
  type ZoneWorldBounds,
} from './types.ts'

const TILE_SIZE_DEFAULT = DEFAULT_TILE_SIZE
const DRAG_THRESHOLD_DEFAULT_PX = 5

/**
 * Converte rotação do domínio (`QuarterTurn` em graus horários olhando de +Y para baixo)
 * para ângulo `rotation.y` em radianos do Three.js.
 */
export function quarterTurnToRadians(rotation: QuarterTurn): number {
  if (rotation === 0) return 0
  return -(rotation * Math.PI) / 180
}

/**
 * Converte coordenada de grade de peça (`col`, `row`) do domínio para o centro no mundo 3D (`WorldVec3`).
 * A origem `(0, 0, 0)` coincide com o centro geométrico do tabuleiro, e o topo da peça fica em `Y = 0`.
 */
export function domainTileToWorldCenter(
  coord: DomainTileCoord,
  spec: BoardGridSpec,
  y = 0,
): WorldVec3 {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT
  const halfCols = (spec.cols - 1) / 2
  const halfRows = (spec.rows - 1) / 2
  const x = (coord.col - halfCols) * tileSize
  const z = (coord.row - halfRows) * tileSize
  return [x, y, z]
}

/**
 * Converte uma posição no mundo 3D (`WorldVec3`) para a coordenada de peça (`col`, `row`) do domínio.
 * Retorna `null` se o ponto estiver fora dos limites do tabuleiro.
 */
export function worldToDomainTile(
  world: WorldVec3,
  spec: BoardGridSpec,
): DomainTileCoord | null {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT
  if (tileSize <= 0 || spec.cols <= 0 || spec.rows <= 0) return null

  const boardWidth = spec.cols * tileSize
  const boardDepth = spec.rows * tileSize
  const minX = -boardWidth / 2
  const minZ = -boardDepth / 2

  const col = Math.floor((world[0] - minX) / tileSize)
  const row = Math.floor((world[2] - minZ) / tileSize)

  if (col < 0 || col >= spec.cols || row < 0 || row >= spec.rows) {
    return null
  }
  return { col, row }
}

/**
 * Rotaciona uma coordenada local inteira `(x, y)` dentro de uma grade quadrada `gridSize × gridSize`
 * no sentido horário olhando de `+Y` para baixo (compatível com `packages/engine/board/rotation.ts`).
 */
export function rotateLocalCell(
  x: number,
  y: number,
  gridSize: number,
  rotation: QuarterTurn,
): { readonly x: number; readonly y: number } {
  const max = gridSize - 1
  switch (rotation) {
    case 0:
      return { x, y }
    case 90:
      return { x: max - y, y: x }
    case 180:
      return { x: max - x, y: max - y }
    case 270:
      return { x: y, y: max - x }
  }
}

/**
 * Gera `ZoneWorldBounds` (incluindo polígono retangular fechado de 4 vértices no plano XZ)
 * a partir de uma coordenada de zona do domínio.
 */
export function domainZoneToWorldBounds(
  coord: DomainZoneCoord,
  spec: BoardGridSpec,
  y = 0,
): ZoneWorldBounds {
  const tileSize = spec.tileSize ?? TILE_SIZE_DEFAULT
  const tileCenter = domainTileToWorldCenter(
    { col: coord.col, row: coord.row },
    spec,
    y,
  )

  const gridSize = coord.gridSize ?? 1
  const cellWidth = tileSize / gridSize
  const cellDepth = tileSize / gridSize

  let cx = tileCenter[0]
  let cz = tileCenter[2]

  if (gridSize > 1 && coord.localX !== undefined && coord.localY !== undefined) {
    const rotated = rotateLocalCell(
      coord.localX,
      coord.localY,
      gridSize,
      coord.rotation ?? 0,
    )
    const offset = (gridSize - 1) / 2
    cx = tileCenter[0] + (rotated.x - offset) * cellWidth
    cz = tileCenter[2] + (rotated.y - offset) * cellDepth
  }

  const halfW = cellWidth / 2
  const halfD = cellDepth / 2
  const polygon: readonly WorldVec3[] = [
    [cx - halfW, y, cz - halfD],
    [cx + halfW, y, cz - halfD],
    [cx + halfW, y, cz + halfD],
    [cx - halfW, y, cz + halfD],
  ]

  return {
    zoneId: coord.zoneId,
    tileId: coord.tileId,
    center: [cx, y, cz],
    width: cellWidth,
    depth: cellDepth,
    polygon,
  }
}

/**
 * Converte o layout montado pela engine (`AssembledZoneLayout` de `packages/engine/board/`)
 * em um mapa de `ZoneWorldBounds` no espaço 3D compartilhado.
 */
export function assembledLayoutToZoneBounds(
  zonesLayout: Readonly<Record<ZoneId, AssembledZoneLayout>>,
  placedTiles: readonly PlacedTile[],
  tileDefinitions: Readonly<Record<string, TileDefinition>>,
  spec: BoardGridSpec,
  y = 0,
): Readonly<Record<ZoneId, ZoneWorldBounds>> {
  const placedById = new Map<string, PlacedTile>()
  for (const tile of placedTiles) {
    placedById.set(tile.tileInstanceId, tile)
  }

  const result: Record<ZoneId, ZoneWorldBounds> = {}
  for (const layout of Object.values(zonesLayout)) {
    const placed = placedById.get(layout.tileInstanceId)
    const def = tileDefinitions[layout.tileDefId]
    if (!placed || !def) continue

    const internalZone = def.zones.find(z => z.localId === layout.localId)
    if (!internalZone) continue

    result[layout.zoneId] = domainZoneToWorldBounds(
      {
        zoneId: layout.zoneId,
        tileId: layout.tileInstanceId,
        col: placed.col,
        row: placed.row,
        localX: internalZone.x,
        localY: internalZone.y,
        gridSize: def.gridSize,
        rotation: placed.rotation,
      },
      spec,
      y,
    )
  }
  return result
}

function clampUnit(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

/**
 * Rotaciona uma coordenada de textura UV ∈ [0..1] no sentido horário olhando de `+Y` para baixo.
 */
export function rotateTextureUV(uv: TextureUV, rotation: QuarterTurn): TextureUV {
  const u = clampUnit(uv.u)
  const v = clampUnit(uv.v)
  switch (rotation) {
    case 0:
      return { u, v }
    case 90:
      return { u: 1 - v, v: u }
    case 180:
      return { u: 1 - u, v: 1 - v }
    case 270:
      return { u: v, v: 1 - u }
  }
}

/**
 * Converte coordenada de textura UV (`[0..1]`, com `u` da esquerda para direita e `v` de norte para sul)
 * para posição no mundo 3D relativa ao centro de uma peça.
 */
export function textureUVToWorld(
  uv: TextureUV,
  tileCenter: WorldVec3,
  tileSize = TILE_SIZE_DEFAULT,
  rotation: QuarterTurn = 0,
  y = tileCenter[1],
): WorldVec3 {
  const rotated = rotateTextureUV(uv, rotation)
  const x = tileCenter[0] + (rotated.u - 0.5) * tileSize
  const z = tileCenter[2] + (rotated.v - 0.5) * tileSize
  return [x, y, z]
}

/**
 * Converte uma posição no mundo 3D para coordenada de textura UV `[0..1]` da peça.
 * Aplica a rotação inversa para recuperar o UV no espaço original da textura da peça.
 */
export function worldToTextureUV(
  world: WorldVec3,
  tileCenter: WorldVec3,
  tileSize = TILE_SIZE_DEFAULT,
  rotation: QuarterTurn = 0,
): TextureUV {
  const rawU = clampUnit((world[0] - tileCenter[0]) / tileSize + 0.5)
  const rawV = clampUnit((world[2] - tileCenter[2]) / tileSize + 0.5)
  const inverseRotation: QuarterTurn =
    rotation === 0 ? 0 : ((360 - rotation) as QuarterTurn)
  return rotateTextureUV({ u: rawU, v: rawV }, inverseRotation)
}

/**
 * Converte coordenadas de ponteiro em pixels na tela para NDC (`[-1..1]`) do Three.js.
 */
export function screenToPointerNDC(
  point: ScreenPoint,
  viewport: ViewportRect,
): PointerNDC {
  if (viewport.width <= 0 || viewport.height <= 0) {
    return { x: 0, y: 0 }
  }
  const rawNx = ((point.x - viewport.left) / viewport.width) * 2 - 1
  const rawNy = -(((point.y - viewport.top) / viewport.height) * 2 - 1)
  return {
    x: rawNx === 0 ? 0 : rawNx,
    y: rawNy === 0 ? 0 : rawNy,
  }
}

/**
 * Converte coordenadas NDC (`[-1..1]`) do Three.js de volta para pixels na tela.
 */
export function pointerNDCToScreen(
  ndc: PointerNDC,
  viewport: ViewportRect,
): ScreenPoint {
  const x = viewport.left + ((ndc.x + 1) / 2) * viewport.width
  const y = viewport.top + ((1 - ndc.y) / 2) * viewport.height
  return { x, y }
}

/**
 * Determina se um gesto de ponteiro ultrapassou o limiar de arraste da câmera (C02).
 * Usado para ignorar cliques acidentais ao fazer pan/órbita da câmera.
 */
export function isPointerDrag(
  start: ScreenPoint,
  end: ScreenPoint,
  thresholdPx = DRAG_THRESHOLD_DEFAULT_PX,
): boolean {
  const dx = end.x - start.x
  const dy = end.y - start.y
  return Math.hypot(dx, dy) >= thresholdPx
}

/**
 * Verifica se um ponto 3D (projetado no plano XZ) está contido nos limites de uma zona.
 * Usa ray-casting 2D quando `bounds.polygon` possui 3+ vértices; caso contrário usa AABB.
 */
export function pointInZoneBounds(
  world: WorldVec3,
  bounds: ZoneWorldBounds,
): boolean {
  const px = world[0]
  const pz = world[2]

  if (bounds.polygon && bounds.polygon.length >= 3) {
    let inside = false
    const poly = bounds.polygon
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0]
      const zi = poly[i][2]
      const xj = poly[j][0]
      const zj = poly[j][2]

      const intersects =
        zi > pz !== zj > pz &&
        px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi
      if (intersects) inside = !inside
    }
    return inside
  }

  const halfW = bounds.width / 2
  const halfD = bounds.depth / 2
  return (
    px >= bounds.center[0] - halfW &&
    px <= bounds.center[0] + halfW &&
    pz >= bounds.center[2] - halfD &&
    pz <= bounds.center[2] + halfD
  )
}
