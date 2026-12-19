import type { AssembledZoneLayout } from '../../../../../../packages/engine/board/types.ts'
import type { Connection, Direction, Door, ZoneCategory } from '../../../../../../packages/engine/navigation/types.ts'
import { DEFAULT_FLOOR_MANIFEST, getEligibleVariantsForCategory } from './catalog.ts'
import {
  EXTERIOR_DOOR_EXCLUSION_RADIUS,
  FLOOR_DECAL_MAX_OFFSET,
  FLOOR_DECAL_Y,
  FLOOR_SURFACE_Y,
  INTERIOR_DOOR_EXCLUSION_RADIUS,
  type BoardFloorPlan,
  type DoorExclusionZone,
  type EdgeAxis,
  type EdgeCardinalDirection,
  type EdgeTransitionKind,
  type EdgeTransitionSpec,
  type FloorCategory,
  type FloorDecalPlacement,
  type FloorRotationDeg,
  type FloorTextureManifest,
  type FloorVariantSpec,
  type MaterialFamily,
  type ResolveBoardFloorPlanParams,
  type ZoneFloorSpec,
} from './types.ts'

export const FNV1A_32_OFFSET_BASIS = 0x811c9dc5
export const FNV1A_32_PRIME = 0x01000193

const ROTATIONS: readonly FloorRotationDeg[] = [0, 90, 180, 270]

const CARDINAL_OFFSETS: readonly {
  readonly direction: EdgeCardinalDirection
  readonly dx: number
  readonly dy: number
  readonly axis: EdgeAxis
}[] = [
  { direction: 'north', dx: 0, dy: -1, axis: 'horizontal' },
  { direction: 'east', dx: 1, dy: 0, axis: 'vertical' },
  { direction: 'south', dx: 0, dy: 1, axis: 'horizontal' },
  { direction: 'west', dx: -1, dy: 0, axis: 'vertical' },
]

/**
 * Hash determinístico FNV-1a 32-bit sem estado global nem aleatoriedade.
 */
export function fnv1a32(input: string, seed: number = FNV1A_32_OFFSET_BASIS): number {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, FNV1A_32_PRIME) >>> 0
  }
  return hash >>> 0
}

/**
 * Mistura determinística (finalizer estilo Murmur3) aplicada sobre o hash FNV-1a
 * para garantir avalanche uniforme nos bits baixos mesmo em chaves estruturadas.
 */
function mixBits32(hash: number): number {
  let h = hash >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

function hashToUnitFloat(hash: number): number {
  return mixBits32(hash) / 0x100000000
}

function pickWeightedVariant(
  pool: readonly FloorVariantSpec[],
  hash: number,
): FloorVariantSpec {
  if (pool.length === 1) {
    return pool[0]
  }
  let totalWeight = 0
  for (const item of pool) {
    totalWeight += item.weight > 0 ? item.weight : 1
  }
  let target = hashToUnitFloat(hash) * totalWeight
  for (const item of pool) {
    const w = item.weight > 0 ? item.weight : 1
    if (target < w) {
      return item
    }
    target -= w
  }
  return pool[pool.length - 1]
}

export function normalizeFloorCategory(category: ZoneCategory): FloorCategory {
  switch (category) {
    case 'street':
      return 'street'
    case 'building':
      return 'building'
    case 'corridor':
      return 'corridor'
    case 'vault':
      return 'vault'
    case 'spawn':
      return 'spawn'
    case 'exit':
      return 'exit'
    default:
      return 'street'
  }
}

export function makeCanonicalZonePairKey(zoneA: string, zoneB: string): string {
  return zoneA < zoneB ? `${zoneA}<->${zoneB}` : `${zoneB}<->${zoneA}`
}

export function makeInternalEdgeKey(zoneA: string, zoneB: string): string {
  return `edge:${makeCanonicalZonePairKey(zoneA, zoneB)}`
}

export function makeOuterEdgeKey(zoneId: string, direction: EdgeCardinalDirection): string {
  return `outer:${zoneId}:${direction}`
}

function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`
}

function isCardinalDirection(dir: Direction | undefined): dir is EdgeCardinalDirection {
  return dir === 'north' || dir === 'east' || dir === 'south' || dir === 'west'
}

function oppositeCardinalDirection(dir: EdgeCardinalDirection): EdgeCardinalDirection {
  switch (dir) {
    case 'north':
      return 'south'
    case 'east':
      return 'west'
    case 'south':
      return 'north'
    case 'west':
      return 'east'
  }
}

interface RoomAssignment {
  readonly roomGroupId: string
  readonly materialFamily: MaterialFamily
}

/**
 * Agrupa zonas `building` conectadas por passagens `open` em componentes conexos
 * via BFS determinística e atribui uma família de material única por cômodo.
 */
function assignBuildingRooms(
  sortedLayouts: readonly AssembledZoneLayout[],
  categoryByZone: ReadonlyMap<string, FloorCategory>,
  connections: readonly Connection[],
  manifest: FloorTextureManifest,
  missionId: string,
  seedOffset: number,
  missionSeed: number,
): ReadonlyMap<string, RoomAssignment> {
  const openBuildingAdjacency = new Map<string, string[]>()

  for (const conn of connections) {
    if (conn.kind !== 'open') continue
    if (categoryByZone.get(conn.from) !== 'building') continue
    if (categoryByZone.get(conn.to) !== 'building') continue

    const listFrom = openBuildingAdjacency.get(conn.from) ?? []
    listFrom.push(conn.to)
    openBuildingAdjacency.set(conn.from, listFrom)

    const listTo = openBuildingAdjacency.get(conn.to) ?? []
    listTo.push(conn.from)
    openBuildingAdjacency.set(conn.to, listTo)
  }

  for (const neighbors of openBuildingAdjacency.values()) {
    neighbors.sort((a, b) => a.localeCompare(b))
  }

  const buildingFamilies: MaterialFamily[] = []
  const seenFamilies = new Set<MaterialFamily>()
  for (const v of manifest.variants) {
    if (v.category === 'building' && !seenFamilies.has(v.materialFamily)) {
      seenFamilies.add(v.materialFamily)
      buildingFamilies.push(v.materialFamily)
    }
  }
  const availableFamilies: readonly MaterialFamily[] =
    buildingFamilies.length > 0 ? buildingFamilies : ['wood-planks', 'interior-stone']

  const assignments = new Map<string, RoomAssignment>()
  const visited = new Set<string>()

  for (const layout of sortedLayouts) {
    const zoneId = layout.zoneId
    if (categoryByZone.get(zoneId) !== 'building' || visited.has(zoneId)) {
      continue
    }

    const component: string[] = []
    const queue: string[] = [zoneId]
    visited.add(zoneId)

    while (queue.length > 0) {
      const current = queue.shift()!
      component.push(current)
      const neighbors = openBuildingAdjacency.get(current) ?? []
      for (const next of neighbors) {
        if (!visited.has(next)) {
          visited.add(next)
          queue.push(next)
        }
      }
    }

    const roomGroupId = `room:${layout.globalX}_${layout.globalY}:${zoneId}`
    const familyHash = fnv1a32(
      `${missionId}|${seedOffset}|room-family|${roomGroupId}`,
      missionSeed,
    )
    const materialFamily = availableFamilies[familyHash % availableFamilies.length]

    for (const memberId of component) {
      assignments.set(memberId, { roomGroupId, materialFamily })
    }
  }

  return assignments
}

interface ResolvedEdgeClassification {
  readonly kind: EdgeTransitionKind
  readonly hasStep: boolean
  readonly maxElevationY: number
  readonly direction: EdgeCardinalDirection
  readonly doorId?: string
  readonly doorExclusionRadius?: number
}

function classifyInternalEdge(params: {
  readonly fromZoneId: string
  readonly toZoneId: string
  readonly fromCategory: FloorCategory
  readonly toCategory: FloorCategory
  readonly edgeDirection: EdgeCardinalDirection
  readonly edgeKey: string
  readonly connection: Connection | undefined
  readonly door: Door | undefined
}): ResolvedEdgeClassification {
  const {
    fromCategory,
    toCategory,
    edgeDirection,
    edgeKey,
    connection,
    door,
  } = params

  const linkKind = connection?.kind ?? (door ? 'door' : 'wall')
  const resolvedDoorId =
    connection?.doorId ?? door?.id ?? (linkKind === 'door' ? `door:${edgeKey}` : undefined)

  // 1. Escadas ou entrada de cofre (vault)
  const isVaultEntrance =
    (fromCategory === 'vault' || toCategory === 'vault') &&
    fromCategory !== toCategory &&
    linkKind !== 'wall'

  if (linkKind === 'stairs' || isVaultEntrance) {
    let stairsDirection: EdgeCardinalDirection = edgeDirection
    if (isCardinalDirection(connection?.direction)) {
      stairsDirection = connection.direction
    } else if (fromCategory === 'vault' && toCategory !== 'vault') {
      stairsDirection = oppositeCardinalDirection(edgeDirection)
    }

    return {
      kind: 'stairs-module',
      hasStep: true,
      maxElevationY: 0.016,
      direction: stairsDirection,
      ...(resolvedDoorId
        ? {
            doorId: resolvedDoorId,
            doorExclusionRadius: EXTERIOR_DOOR_EXCLUSION_RADIUS,
          }
        : {}),
    }
  }

  const bothBuildings = fromCategory === 'building' && toCategory === 'building'
  const oneBuilding =
    (fromCategory === 'building' || toCategory === 'building') && !bothBuildings

  // 2. Transições internas entre zonas de prédio
  if (bothBuildings) {
    if (linkKind === 'open') {
      return {
        kind: 'interior-arch',
        hasStep: false,
        maxElevationY: 0.012,
        direction: edgeDirection,
      }
    }
    if (linkKind === 'door') {
      return {
        kind: 'interior-door-threshold',
        hasStep: false,
        maxElevationY: 0.008,
        direction: edgeDirection,
        doorId: resolvedDoorId ?? `door:${edgeKey}`,
        doorExclusionRadius: INTERIOR_DOOR_EXCLUSION_RADIUS,
      }
    }
    return {
      kind: 'interior-wall-trim',
      hasStep: false,
      maxElevationY: 0.016,
      direction: edgeDirection,
    }
  }

  // 3. Portas externas (street/spawn/exit/corridor ↔ building, ou street ↔ exit)
  if (linkKind === 'door') {
    return {
      kind: 'door-threshold-step',
      hasStep: true,
      maxElevationY: 0.016,
      direction: edgeDirection,
      doorId: resolvedDoorId ?? `door:${edgeKey}`,
      doorExclusionRadius: EXTERIOR_DOOR_EXCLUSION_RADIUS,
    }
  }

  // 4. Paredes externas (street/spawn/exit ↔ building ou parede entre zonas externas)
  if (linkKind === 'wall') {
    return {
      kind: 'cutaway-wall-trim',
      hasStep: false,
      maxElevationY: 0.016,
      direction: edgeDirection,
    }
  }

  // 5. Passagens abertas
  if (oneBuilding) {
    return {
      kind: 'interior-arch',
      hasStep: false,
      maxElevationY: 0.012,
      direction: edgeDirection,
    }
  }

  return {
    kind: 'seamless-blend',
    hasStep: false,
    maxElevationY: 0,
    direction: edgeDirection,
  }
}

function isInsideAnyDoorExclusion(
  globalX: number,
  globalY: number,
  doorExclusions: readonly DoorExclusionZone[],
): boolean {
  for (const ex of doorExclusions) {
    const dx = globalX - ex.centerGlobalX
    const dy = globalY - ex.centerGlobalY
    if (Math.hypot(dx, dy) <= ex.radiusZones) {
      return true
    }
  }
  return false
}

/**
 * Transforma deterministicamente o grafo montado pelo motor (`AssembledBoardResult`)
 * em um `BoardFloorPlan` auditável com variantes anti-repetição, coerência de cômodos,
 * simetria D4, gramática rígida de transições e decalques com exclusão de portas.
 */
export function resolveBoardFloorPlan(
  params: ResolveBoardFloorPlanParams,
): BoardFloorPlan {
  const {
    missionId,
    assembledBoard,
    manifest = DEFAULT_FLOOR_MANIFEST,
    seedOffset = 0,
  } = params

  const missionSeed = fnv1a32(`${missionId}#${seedOffset}`)
  const connections = Object.values(assembledBoard.graph.connections)
  const doors = Object.values(assembledBoard.graph.doors)

  // Ordem canônica row-major por (globalY, globalX, zoneId)
  const sortedLayouts = Object.values(assembledBoard.zonesLayout).sort((a, b) =>
    a.globalY !== b.globalY
      ? a.globalY - b.globalY
      : a.globalX !== b.globalX
        ? a.globalX - b.globalX
        : a.zoneId.localeCompare(b.zoneId),
  )

  const layoutByCoord = new Map<string, AssembledZoneLayout>()
  const categoryByZone = new Map<string, FloorCategory>()

  for (const layout of sortedLayouts) {
    layoutByCoord.set(coordKey(layout.globalX, layout.globalY), layout)
    const engineZone = assembledBoard.graph.zones[layout.zoneId]
    categoryByZone.set(
      layout.zoneId,
      normalizeFloorCategory(engineZone?.category ?? 'street'),
    )
  }

  // 1. Coerência de cômodos (BFS em edifícios conectados por 'open')
  const roomAssignments = assignBuildingRooms(
    sortedLayouts,
    categoryByZone,
    connections,
    manifest,
    missionId,
    seedOffset,
    missionSeed,
  )

  // 2. Resolução de zonas (anti-repetição ortogonal + simetria D4)
  const zones: ZoneFloorSpec[] = []
  const resolvedByCoord = new Map<string, ZoneFloorSpec>()

  for (const layout of sortedLayouts) {
    const category = categoryByZone.get(layout.zoneId) ?? 'street'
    const room = roomAssignments.get(layout.zoneId)
    const eligiblePool = getEligibleVariantsForCategory(
      category,
      manifest,
      room?.materialFamily,
    )

    let candidatePool = eligiblePool
    if (eligiblePool.length >= 2) {
      const westNeighbor = resolvedByCoord.get(coordKey(layout.globalX - 1, layout.globalY))
      const northNeighbor = resolvedByCoord.get(coordKey(layout.globalX, layout.globalY - 1))
      const neighborVariantIds = new Set<string>()
      if (westNeighbor) neighborVariantIds.add(westNeighbor.variantId)
      if (northNeighbor) neighborVariantIds.add(northNeighbor.variantId)

      const filtered = eligiblePool.filter(v => !neighborVariantIds.has(v.id))
      if (filtered.length > 0) {
        candidatePool = filtered
      }
    }

    const variantHash = fnv1a32(
      `${missionId}|${seedOffset}|variant|${layout.globalX},${layout.globalY}|${layout.zoneId}`,
      missionSeed,
    )
    const chosenVariant = pickWeightedVariant(candidatePool, variantHash)

    const d4Hash = mixBits32(
      fnv1a32(
        `${missionId}|${seedOffset}|d4|${layout.globalX},${layout.globalY}|${layout.zoneId}`,
        missionSeed,
      ),
    )
    const rotationDeg = ROTATIONS[d4Hash & 3]
    const flipX = chosenVariant.allowMirror ? Boolean((d4Hash >>> 2) & 1) : false
    const flipY = chosenVariant.allowMirror ? Boolean((d4Hash >>> 3) & 1) : false

    const zoneSpec: ZoneFloorSpec = {
      zoneId: layout.zoneId,
      tileInstanceId: layout.tileInstanceId,
      globalX: layout.globalX,
      globalY: layout.globalY,
      category,
      roomGroupId: room?.roomGroupId ?? null,
      materialFamily: room?.materialFamily ?? chosenVariant.materialFamily,
      variantId: chosenVariant.id,
      rotationDeg,
      flipX,
      flipY,
      surfaceY: FLOOR_SURFACE_Y,
    }

    zones.push(zoneSpec)
    resolvedByCoord.set(coordKey(layout.globalX, layout.globalY), zoneSpec)
  }

  // 3. Indexação de conexões e portas por par canônico de zonas
  const connectionByPair = new Map<string, Connection>()
  for (const conn of connections) {
    const key = makeCanonicalZonePairKey(conn.from, conn.to)
    const existing = connectionByPair.get(key)
    // Prioriza conexões com doorId ou stairs em caso de múltiplas entradas para o mesmo par
    if (
      !existing ||
      conn.kind === 'stairs' ||
      (conn.kind === 'door' && existing.kind !== 'stairs')
    ) {
      connectionByPair.set(key, conn)
    }
  }

  const doorByPair = new Map<string, Door>()
  for (const door of doors) {
    const key = makeCanonicalZonePairKey(door.zones[0], door.zones[1])
    doorByPair.set(key, door)
  }

  // 4. Gramática de transições e zonas de exclusão de portas
  const transitions: EdgeTransitionSpec[] = []
  const doorExclusions: DoorExclusionZone[] = []

  for (const layout of sortedLayouts) {
    const fromCategory = categoryByZone.get(layout.zoneId) ?? 'street'

    for (const { direction, dx, dy, axis } of CARDINAL_OFFSETS) {
      const neighbor = layoutByCoord.get(coordKey(layout.globalX + dx, layout.globalY + dy))
      const midpointGlobalX = layout.globalX + dx * 0.5
      const midpointGlobalY = layout.globalY + dy * 0.5

      if (!neighbor) {
        transitions.push({
          edgeKey: makeOuterEdgeKey(layout.zoneId, direction),
          kind: 'outer-bevel-border',
          fromZoneId: layout.zoneId,
          toZoneId: null,
          axis,
          midpointGlobalX,
          midpointGlobalY,
          direction,
          hasStep: false,
          maxElevationY: 0,
        })
        continue
      }

      // Arestas internas são emitidas apenas para leste e sul, evitando duplicidade
      if (direction !== 'east' && direction !== 'south') {
        continue
      }

      const pairKey = makeCanonicalZonePairKey(layout.zoneId, neighbor.zoneId)
      const edgeKey = makeInternalEdgeKey(layout.zoneId, neighbor.zoneId)
      const toCategory = categoryByZone.get(neighbor.zoneId) ?? 'street'
      const classification = classifyInternalEdge({
        fromZoneId: layout.zoneId,
        toZoneId: neighbor.zoneId,
        fromCategory,
        toCategory,
        edgeDirection: direction,
        edgeKey,
        connection: connectionByPair.get(pairKey),
        door: doorByPair.get(pairKey),
      })

      transitions.push({
        edgeKey,
        kind: classification.kind,
        fromZoneId: layout.zoneId,
        toZoneId: neighbor.zoneId,
        axis,
        midpointGlobalX,
        midpointGlobalY,
        direction: classification.direction,
        ...(classification.doorId ? { doorId: classification.doorId } : {}),
        hasStep: classification.hasStep,
        maxElevationY: classification.maxElevationY,
      })

      if (classification.doorId && classification.doorExclusionRadius !== undefined) {
        doorExclusions.push({
          doorId: classification.doorId,
          edgeKey,
          centerGlobalX: midpointGlobalX,
          centerGlobalY: midpointGlobalY,
          radiusZones: classification.doorExclusionRadius,
        })
      }
    }
  }

  // 5. Posicionamento determinístico de decalques (0–2 por zona) com exclusão de portas
  const decals: FloorDecalPlacement[] = []

  for (const zone of zones) {
    const eligibleDecals = manifest.decals.filter(d =>
      d.allowedCategories.includes(zone.category),
    )
    if (eligibleDecals.length === 0) {
      continue
    }

    const countHash = mixBits32(
      fnv1a32(
        `${missionId}|${seedOffset}|decal-count|${zone.globalX},${zone.globalY}|${zone.zoneId}`,
        missionSeed,
      ),
    )
    const desiredCount = countHash % 3 // 0, 1 ou 2 decalques por zona

    for (let slot = 0; slot < desiredCount; slot++) {
      const slotSeed = `${missionId}|${seedOffset}|decal|${zone.zoneId}|${slot}`
      const pickHash = mixBits32(fnv1a32(`${slotSeed}|pick`, missionSeed))
      const decalSpec = eligibleDecals[pickHash % eligibleDecals.length]

      const uHash = fnv1a32(`${slotSeed}|u`, missionSeed)
      const vHash = fnv1a32(`${slotSeed}|v`, missionSeed)
      const scaleHash = fnv1a32(`${slotSeed}|scale`, missionSeed)
      const rotHash = fnv1a32(`${slotSeed}|rot`, missionSeed)

      const offsetU = (hashToUnitFloat(uHash) * 2 - 1) * FLOOR_DECAL_MAX_OFFSET
      const offsetV = (hashToUnitFloat(vHash) * 2 - 1) * FLOOR_DECAL_MAX_OFFSET

      const candidateGlobalX = zone.globalX + offsetU
      const candidateGlobalY = zone.globalY + offsetV

      if (isInsideAnyDoorExclusion(candidateGlobalX, candidateGlobalY, doorExclusions)) {
        continue
      }

      const scale =
        decalSpec.minScale +
        hashToUnitFloat(scaleHash) * (decalSpec.maxScale - decalSpec.minScale)
      const rotationRad = hashToUnitFloat(rotHash) * Math.PI * 2

      decals.push({
        id: `${zone.zoneId}:decal:${slot}:${decalSpec.id}`,
        decalId: decalSpec.id,
        zoneId: zone.zoneId,
        offsetU,
        offsetV,
        scale,
        rotationRad,
        opacity: decalSpec.opacity,
        elevationY: FLOOR_DECAL_Y,
      })
    }
  }

  return {
    missionId,
    seed: missionSeed,
    zones,
    transitions,
    decals,
    doorExclusions,
  }
}
