import type {
  BoardFloorPlan,
  EdgeTransitionKind,
  FloorCategory,
  ZoneFloorSpec,
} from './types.ts'

export const ROAD_TEXTURE_BASE_URL = '/textures/floor/roads' as const

export const ROAD_VARIANT_IDS = [
  'road_cobble_straight',
  'road_cobble_curve',
  'road_cobble_tee',
  'road_cobble_cross',
  'road_cobble_to_dirt',
  'road_cobble_moss_alley',
] as const

export type RoadVariantId = (typeof ROAD_VARIANT_IDS)[number]

export const MASK_NORTH = 1 as const
export const MASK_EAST = 2 as const
export const MASK_SOUTH = 4 as const
export const MASK_WEST = 8 as const

export type RoadRotationDeg = 0 | 90 | 180 | 270

export interface RoadTilePlacement {
  readonly zoneId: string
  readonly globalX: number
  readonly globalY: number
  readonly mask: number
  readonly variantId: RoadVariantId
  readonly rotationDeg: RoadRotationDeg
  readonly albedoUrl: string
  readonly normalUrl: string
  readonly roughnessUrl: string
}

const FNV1A_32_OFFSET_BASIS = 0x811c9dc5
const FNV1A_32_PRIME = 0x01000193
const MOSS_ALLEY_THRESHOLD = 0.2

const ELIGIBLE_ROAD_CATEGORIES: ReadonlySet<FloorCategory> = new Set([
  'street',
  'spawn',
  'exit',
])

const BLOCKING_TRANSITION_KINDS: ReadonlySet<EdgeTransitionKind> = new Set([
  'cutaway-wall-trim',
  'interior-wall-trim',
])

const CARDINAL_NEIGHBORS: readonly {
  readonly bit: number
  readonly dx: number
  readonly dy: number
}[] = [
  { bit: MASK_NORTH, dx: 0, dy: -1 },
  { bit: MASK_EAST, dx: 1, dy: 0 },
  { bit: MASK_SOUTH, dx: 0, dy: 1 },
  { bit: MASK_WEST, dx: -1, dy: 0 },
]

function fnv1a32(input: string, seed: number = FNV1A_32_OFFSET_BASIS): number {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, FNV1A_32_PRIME) >>> 0
  }
  return hash >>> 0
}

function mixBits32(hash: number): number {
  let h = hash >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

function pickStraightVariant(zoneKey: string, seed: number): RoadVariantId {
  const hash = fnv1a32(`${zoneKey}|${seed >>> 0}`, FNV1A_32_OFFSET_BASIS)
  const unitFloat = mixBits32(hash) / 0x100000000
  return unitFloat < MOSS_ALLEY_THRESHOLD
    ? 'road_cobble_moss_alley'
    : 'road_cobble_straight'
}

function makeCanonicalPairKey(zoneA: string, zoneB: string): string {
  return zoneA < zoneB ? `${zoneA}<->${zoneB}` : `${zoneB}<->${zoneA}`
}

function coordKey(globalX: number, globalY: number): string {
  return `${globalX},${globalY}`
}

/**
 * Resolve deterministicamente a variante modular de estrada e a rotação horária
 * em graus (plano top-down) a partir de uma máscara cardinal de 4 bits (N=1, E=2, S=4, W=8).
 */
export function resolveRoadTileFromMask(
  mask: number,
  zoneKey: string,
  seed: number = 0,
): { variantId: RoadVariantId; rotationDeg: RoadRotationDeg } {
  const normalizedMask = mask & 0b1111

  switch (normalizedMask) {
    // 4 vizinhos (cruzamento) ou 0 vizinhos (zona isolada)
    case 0:
    case MASK_NORTH | MASK_EAST | MASK_SOUTH | MASK_WEST:
      return { variantId: 'road_cobble_cross', rotationDeg: 0 }

    // 3 vizinhos (junção em T, base aberta em E|S|W)
    case MASK_EAST | MASK_SOUTH | MASK_WEST:
      return { variantId: 'road_cobble_tee', rotationDeg: 0 }
    case MASK_SOUTH | MASK_WEST | MASK_NORTH:
      return { variantId: 'road_cobble_tee', rotationDeg: 90 }
    case MASK_WEST | MASK_NORTH | MASK_EAST:
      return { variantId: 'road_cobble_tee', rotationDeg: 180 }
    case MASK_NORTH | MASK_EAST | MASK_SOUTH:
      return { variantId: 'road_cobble_tee', rotationDeg: 270 }

    // 2 vizinhos opostos (reta, base N|S)
    case MASK_NORTH | MASK_SOUTH:
      return { variantId: pickStraightVariant(zoneKey, seed), rotationDeg: 0 }
    case MASK_EAST | MASK_WEST:
      return { variantId: pickStraightVariant(zoneKey, seed), rotationDeg: 90 }

    // 2 vizinhos adjacentes (curva 90°, base E|S)
    case MASK_EAST | MASK_SOUTH:
      return { variantId: 'road_cobble_curve', rotationDeg: 0 }
    case MASK_SOUTH | MASK_WEST:
      return { variantId: 'road_cobble_curve', rotationDeg: 90 }
    case MASK_WEST | MASK_NORTH:
      return { variantId: 'road_cobble_curve', rotationDeg: 180 }
    case MASK_NORTH | MASK_EAST:
      return { variantId: 'road_cobble_curve', rotationDeg: 270 }

    // 1 vizinho (fim de rua: pedra em N aponta para o vizinho conectado, terra em S para fora)
    case MASK_NORTH:
      return { variantId: 'road_cobble_to_dirt', rotationDeg: 0 }
    case MASK_EAST:
      return { variantId: 'road_cobble_to_dirt', rotationDeg: 90 }
    case MASK_SOUTH:
      return { variantId: 'road_cobble_to_dirt', rotationDeg: 180 }
    case MASK_WEST:
      return { variantId: 'road_cobble_to_dirt', rotationDeg: 270 }

    default:
      return { variantId: 'road_cobble_cross', rotationDeg: 0 }
  }
}

/**
 * Calcula o auto-tiling determinístico das estradas para todas as zonas externas
 * elegíveis (`street`, `spawn`, `exit`) de um `BoardFloorPlan`, respeitando paredes
 * sólidas (`cutaway-wall-trim`) entre ruas adjacentes.
 */
export function computeRoadAutoTiles(
  plan: BoardFloorPlan,
  seed?: number,
): readonly RoadTilePlacement[] {
  const effectiveSeed = seed ?? plan.seed

  const eligibleZones: ZoneFloorSpec[] = plan.zones
    .filter(zone => ELIGIBLE_ROAD_CATEGORIES.has(zone.category))
    .sort((a, b) =>
      a.globalY !== b.globalY
        ? a.globalY - b.globalY
        : a.globalX !== b.globalX
          ? a.globalX - b.globalX
          : a.zoneId.localeCompare(b.zoneId),
    )

  const eligibleByCoord = new Map<string, ZoneFloorSpec>()
  for (const zone of eligibleZones) {
    eligibleByCoord.set(coordKey(zone.globalX, zone.globalY), zone)
  }

  const blockedPairs = new Set<string>()
  for (const transition of plan.transitions) {
    if (
      transition.toZoneId !== null &&
      BLOCKING_TRANSITION_KINDS.has(transition.kind)
    ) {
      blockedPairs.add(makeCanonicalPairKey(transition.fromZoneId, transition.toZoneId))
    }
  }

  const placements: RoadTilePlacement[] = []

  for (const zone of eligibleZones) {
    let mask = 0

    for (const { bit, dx, dy } of CARDINAL_NEIGHBORS) {
      const neighbor = eligibleByCoord.get(coordKey(zone.globalX + dx, zone.globalY + dy))
      if (!neighbor) {
        continue
      }
      if (blockedPairs.has(makeCanonicalPairKey(zone.zoneId, neighbor.zoneId))) {
        continue
      }
      mask |= bit
    }

    const zoneKey = `${zone.zoneId}@${zone.globalX},${zone.globalY}`
    const { variantId, rotationDeg } = resolveRoadTileFromMask(mask, zoneKey, effectiveSeed)

    placements.push({
      zoneId: zone.zoneId,
      globalX: zone.globalX,
      globalY: zone.globalY,
      mask,
      variantId,
      rotationDeg,
      albedoUrl: `${ROAD_TEXTURE_BASE_URL}/${variantId}_albedo.webp`,
      normalUrl: `${ROAD_TEXTURE_BASE_URL}/${variantId}_normal.webp`,
      roughnessUrl: `${ROAD_TEXTURE_BASE_URL}/${variantId}_roughness.webp`,
    })
  }

  return placements
}
