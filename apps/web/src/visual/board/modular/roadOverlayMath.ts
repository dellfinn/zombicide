import type {
  BoardFloorPlan,
  BoardGridMetrics,
  FloorCategory,
  WorldVec3,
} from './contractTypes.ts'
import { globalZoneCoordToWorldXZ } from './layoutMath.ts'

/** Cota vertical da camada de estradas interconectadas (acima de Y=0 e abaixo dos decalques Y=0.004). */
export const ROAD_NETWORK_Y = 0.0015 as const

/** Base URL pública das texturas PBR das estradas modulares. */
export const ROAD_TEXTURE_BASE_URL = '/textures/floor/roads' as const

/** Os 6 identificadores reservados de estrada modular (contrato compartilhado). */
export const ROAD_VARIANT_IDS = [
  'road_cobble_straight',
  'road_cobble_curve',
  'road_cobble_tee',
  'road_cobble_cross',
  'road_cobble_to_dirt',
  'road_cobble_moss_alley',
] as const

export type RoadVariantId = (typeof ROAD_VARIANT_IDS)[number]

export type RoadExteriorCategory = 'street' | 'spawn' | 'exit'

/** Máscaras de bits de adjacência cardeal (N=-Z, E=+X, S=+Z, W=-X). */
export const ROAD_MASK_NORTH = 1 as const
export const ROAD_MASK_EAST = 2 as const
export const ROAD_MASK_SOUTH = 4 as const
export const ROAD_MASK_WEST = 8 as const

export interface RoadPbrUrls {
  readonly albedo: string
  readonly normal: string
  readonly roughness: string
}

export interface RoadVariantResolution {
  readonly variantId: RoadVariantId
  readonly rotationY: number
}

export interface RoadNetworkPlacement {
  readonly zoneId: string
  readonly globalX: number
  readonly globalY: number
  readonly category: RoadExteriorCategory
  readonly adjacencyMask: number
  readonly variantId: RoadVariantId
  readonly position: WorldVec3
  readonly rotationY: number
  readonly width: number
  readonly depth: number
  readonly textures: RoadPbrUrls
}

const EXTERIOR_ROAD_CATEGORIES: ReadonlySet<FloorCategory> = new Set([
  'street',
  'spawn',
  'exit',
])

const MOSS_ALLEY_THRESHOLD_PERCENT = 25

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value
}

function hashFnv1a32(input: string, seed = 0): number {
  let hash = (0x811c9dc5 ^ (seed >>> 0)) >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`
}

function quantizedMidpointKey(midpointGlobalX: number, midpointGlobalY: number): string {
  return `${Math.round(midpointGlobalX * 2)},${Math.round(midpointGlobalY * 2)}`
}

function canonicalPairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function isExteriorRoadCategory(category: FloorCategory): category is RoadExteriorCategory {
  return EXTERIOR_ROAD_CATEGORIES.has(category)
}

/**
 * Resolve as URLs PBR (`albedo`, `normal`, `roughness`) de uma variante de estrada modular.
 */
export function getRoadVariantPbrUrls(
  variantId: RoadVariantId,
  baseUrl: string = ROAD_TEXTURE_BASE_URL,
): RoadPbrUrls {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl
  return {
    albedo: `${normalizedBase}/${variantId}_albedo.webp`,
    normal: `${normalizedBase}/${variantId}_normal.webp`,
    roughness: `${normalizedBase}/${variantId}_roughness.webp`,
  }
}

/**
 * Resolve a variante de estrada e a rotação `rotationY` em radianos (compatível com
 * `PlaneGeometry` em `rotation={[-Math.PI / 2, 0, rotationY]}`) a partir da máscara
 * de adjacência cardeal N/E/S/W.
 *
 * Convenção de rotação do plano `[-Math.PI / 2, 0, θ]` (visto de cima, +Y):
 * - `θ = 0`         : topo da imagem -> N (-Z), direita -> E (+X), base -> S (+Z), esquerda -> W (-X)
 * - `θ = +Math.PI/2`: gira 90° anti-horário (N→W, E→N, S→E, W→S)
 * - `θ = -Math.PI/2`: gira 90° horário      (N→E, E→S, S→W, W→N)
 * - `θ = Math.PI`   : gira 180°             (N↔S, E↔W)
 */
export function resolveRoadVariantAndRotation(
  adjacencyMask: number,
  zoneId: string,
  seed = 0,
  baseVariantId?: string,
): RoadVariantResolution {
  const mask = adjacencyMask & 0b1111

  // 4 vizinhos: cruzamento completo (N | E | S | W)
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_cross', rotationY: 0 }
  }

  // 3 vizinhos: junção em T (textura base: E | W | S, fechado em N)
  if (mask === (ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_tee', rotationY: 0 }
  }
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_SOUTH | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_tee', rotationY: -Math.PI / 2 }
  }
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_tee', rotationY: Math.PI }
  }
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_SOUTH)) {
    return { variantId: 'road_cobble_tee', rotationY: Math.PI / 2 }
  }

  // 2 vizinhos opostos: reta (textura base: N | S)
  if (
    mask === (ROAD_MASK_NORTH | ROAD_MASK_SOUTH) ||
    mask === (ROAD_MASK_EAST | ROAD_MASK_WEST)
  ) {
    const useMossAlley =
      baseVariantId === 'street_cobble_moss' ||
      hashFnv1a32(zoneId, seed) % 100 < MOSS_ALLEY_THRESHOLD_PERCENT
    return {
      variantId: useMossAlley ? 'road_cobble_moss_alley' : 'road_cobble_straight',
      rotationY: mask === (ROAD_MASK_NORTH | ROAD_MASK_SOUTH) ? 0 : Math.PI / 2,
    }
  }

  // 2 vizinhos adjacentes: curva 90° (textura base: E | S)
  if (mask === (ROAD_MASK_EAST | ROAD_MASK_SOUTH)) {
    return { variantId: 'road_cobble_curve', rotationY: 0 }
  }
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_EAST)) {
    return { variantId: 'road_cobble_curve', rotationY: Math.PI / 2 }
  }
  if (mask === (ROAD_MASK_NORTH | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_curve', rotationY: Math.PI }
  }
  if (mask === (ROAD_MASK_SOUTH | ROAD_MASK_WEST)) {
    return { variantId: 'road_cobble_curve', rotationY: -Math.PI / 2 }
  }

  // 1 vizinho: fim de rua / transição pedra -> terra (textura base: N pedra -> S terra)
  if (mask === ROAD_MASK_NORTH) {
    return { variantId: 'road_cobble_to_dirt', rotationY: 0 }
  }
  if (mask === ROAD_MASK_EAST) {
    return { variantId: 'road_cobble_to_dirt', rotationY: -Math.PI / 2 }
  }
  if (mask === ROAD_MASK_SOUTH) {
    return { variantId: 'road_cobble_to_dirt', rotationY: Math.PI }
  }
  if (mask === ROAD_MASK_WEST) {
    return { variantId: 'road_cobble_to_dirt', rotationY: Math.PI / 2 }
  }

  // 0 vizinhos: praça isolada de paralelepípedos
  return { variantId: 'road_cobble_cross', rotationY: 0 }
}

/**
 * Calcula deterministicamente os posicionamentos 3D da camada de estradas interconectadas
 * (`RoadNetworkLayer`) para todas as zonas externas (`street`, `spawn`, `exit`) do plano,
 * respeitando paredes `cutaway-wall-trim` entre ruas adjacentes.
 *
 * Função 100% pura e testável em Node sem WebGL.
 */
export function computeRoadNetworkPlacements(
  plan: BoardFloorPlan,
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  seed?: number,
): readonly RoadNetworkPlacement[] {
  if (!Number.isFinite(boardMetrics.tileSize) || boardMetrics.tileSize <= 0) {
    throw new Error(`boardMetrics.tileSize inválido: ${String(boardMetrics.tileSize)}`)
  }
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`)
  }

  const resolvedSeed = seed ?? plan.seed ?? 0
  const cellSize = boardMetrics.tileSize / gridSize

  // Indexa apenas zonas externas (`street`, `spawn`, `exit`) por coordenada global (x, y)
  const exteriorZones = plan.zones.filter(zone => isExteriorRoadCategory(zone.category))
  if (exteriorZones.length === 0) return []

  const exteriorByCoord = new Map(
    exteriorZones.map(zone => [coordKey(zone.globalX, zone.globalY), zone]),
  )

  // Registra paredes `cutaway-wall-trim` tanto por par de zoneIds quanto por ponto médio
  const blockedPairs = new Set<string>()
  const blockedMidpoints = new Set<string>()

  for (const transition of plan.transitions) {
    if (transition.kind !== 'cutaway-wall-trim') continue

    if (transition.toZoneId) {
      blockedPairs.add(canonicalPairKey(transition.fromZoneId, transition.toZoneId))
    }
    blockedMidpoints.add(
      quantizedMidpointKey(transition.midpointGlobalX, transition.midpointGlobalY),
    )
  }

  function hasOpenConnection(
    fromZone: (typeof exteriorZones)[number],
    dx: number,
    dy: number,
  ): boolean {
    const neighbor = exteriorByCoord.get(
      coordKey(fromZone.globalX + dx, fromZone.globalY + dy),
    )
    if (!neighbor) return false

    if (blockedPairs.has(canonicalPairKey(fromZone.zoneId, neighbor.zoneId))) {
      return false
    }

    const midKey = quantizedMidpointKey(
      fromZone.globalX + dx * 0.5,
      fromZone.globalY + dy * 0.5,
    )
    if (blockedMidpoints.has(midKey)) {
      return false
    }

    return true
  }

  const placements: RoadNetworkPlacement[] = []

  for (const zone of exteriorZones) {
    if (!isExteriorRoadCategory(zone.category)) continue

    let mask = 0
    if (hasOpenConnection(zone, 0, -1)) mask |= ROAD_MASK_NORTH
    if (hasOpenConnection(zone, 1, 0)) mask |= ROAD_MASK_EAST
    if (hasOpenConnection(zone, 0, 1)) mask |= ROAD_MASK_SOUTH
    if (hasOpenConnection(zone, -1, 0)) mask |= ROAD_MASK_WEST

    const { variantId, rotationY } = resolveRoadVariantAndRotation(
      mask,
      zone.zoneId,
      resolvedSeed,
      zone.variantId,
    )

    const [worldX, worldZ] = globalZoneCoordToWorldXZ(
      zone.globalX,
      zone.globalY,
      boardMetrics,
      gridSize,
    )

    placements.push({
      zoneId: zone.zoneId,
      globalX: zone.globalX,
      globalY: zone.globalY,
      category: zone.category,
      adjacencyMask: mask,
      variantId,
      position: [worldX, ROAD_NETWORK_Y, worldZ],
      rotationY: cleanZero(rotationY),
      width: cellSize,
      depth: cellSize,
      textures: getRoadVariantPbrUrls(variantId),
    })
  }

  return placements
}
