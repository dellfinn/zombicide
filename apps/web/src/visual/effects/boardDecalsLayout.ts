import type { BoardBounds, ZoneWorldBounds } from '../board'

export type BoardDecalKind =
  | 'blood_stain'
  | 'soot_scorch'
  | 'moss_patch'
  | 'stone_crack'

export interface BoardDecalPlacement {
  readonly id: string
  readonly kind: BoardDecalKind
  readonly zoneId: string
  readonly position: readonly [number, number, number]
  readonly rotationY: number
  readonly scale: readonly [number, number]
  readonly opacity: number
}

export interface ComputeBoardDecalsInput {
  readonly bounds: BoardBounds
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>
  readonly spawnZones: readonly string[]
  readonly beaconZones?: readonly string[]
  readonly seed?: number | string
}

export const MAX_BOARD_DECALS = 36
export const BOARD_DECAL_Y_OFFSET = 0.005

const STREET_ZONE_HINT_RE =
  /(?:street|rua|yard|courtyard|alley|road|square|plaza|patio|pátio|exterior|ext|outside|lane)/i

/**
 * Pure FNV-1a 32-bit hash for deterministic decal placement (zero Math.random).
 */
export function fnv1a32(input: string, seed = 2166136261): number {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash >>> 0
}

function hashUnit(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000
}

function hashRange(key: string, seed: number, min: number, max: number): number {
  return min + (max - min) * hashUnit(key, seed)
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

function clamp(value: number, min: number, max: number): number {
  if (min > max) return (min + max) * 0.5
  return Math.max(min, Math.min(max, value))
}

function createDecalInZone(
  id: string,
  kind: BoardDecalKind,
  zone: ZoneWorldBounds,
  bounds: BoardBounds,
  baseSeed: number,
  options: {
    readonly radiusMin: number
    readonly radiusMax: number
    readonly scaleFactorMin: number
    readonly scaleFactorMax: number
    readonly aspectJitter: number
    readonly opacityMin: number
    readonly opacityMax: number
  },
): BoardDecalPlacement {
  const minDim = Math.max(0.5, Math.min(zone.width, zone.depth))
  const baseSize = clamp(
    minDim * hashRange(`${id}:s`, baseSeed, options.scaleFactorMin, options.scaleFactorMax),
    0.32,
    1.35,
  )
  const aspect = hashRange(
    `${id}:a`,
    baseSeed,
    1 - options.aspectJitter,
    1 + options.aspectJitter,
  )
  const scaleW = round3(baseSize)
  const scaleD = round3(clamp(baseSize * aspect, 0.28, 1.45))

  const angle = hashRange(`${id}:ang`, baseSeed, 0, Math.PI * 2)
  const radial = hashRange(`${id}:rad`, baseSeed, options.radiusMin, options.radiusMax)

  const maxHalfX = Math.max(0.05, zone.width * 0.48 - scaleW * 0.35)
  const maxHalfZ = Math.max(0.05, zone.depth * 0.48 - scaleD * 0.35)

  const rawX = zone.center[0] + Math.cos(angle) * (zone.width * 0.5 * radial)
  const rawZ = zone.center[2] + Math.sin(angle) * (zone.depth * 0.5 * radial)

  const zoneClampedX = clamp(rawX, zone.center[0] - maxHalfX, zone.center[0] + maxHalfX)
  const zoneClampedZ = clamp(rawZ, zone.center[2] - maxHalfZ, zone.center[2] + maxHalfZ)

  const boardMarginX = Math.min(scaleW * 0.5, bounds.width * 0.25)
  const boardMarginZ = Math.min(scaleD * 0.5, bounds.depth * 0.25)
  const x = round3(clamp(zoneClampedX, bounds.minX + boardMarginX, bounds.maxX - boardMarginX))
  const z = round3(clamp(zoneClampedZ, bounds.minZ + boardMarginZ, bounds.maxZ - boardMarginZ))

  const rotationY = round3(hashRange(`${id}:rot`, baseSeed, 0, Math.PI * 2))
  const opacity = round3(hashRange(`${id}:op`, baseSeed, options.opacityMin, options.opacityMax))

  return {
    id,
    kind,
    zoneId: zone.zoneId,
    position: [x, BOARD_DECAL_Y_OFFSET, z],
    rotationY,
    scale: [scaleW, scaleD],
    opacity,
  }
}

/**
 * Computes a deterministic, budget-capped list of environmental storytelling decals
 * (dried blood near spawns, soot scorches near beacons, damp moss and stone cracks
 * across streets/courtyards) without polluting tactical readability.
 */
export function computeBoardDecals(
  input: ComputeBoardDecalsInput,
): readonly BoardDecalPlacement[] {
  const { bounds, zoneBoundsById, spawnZones, beaconZones = [], seed = 1337 } = input
  const allZoneIds = Object.keys(zoneBoundsById).sort()
  if (allZoneIds.length === 0) return []

  const seedStr = typeof seed === 'number' ? String(seed) : seed
  const baseSeed = fnv1a32(
    `decals:${bounds.cols}x${bounds.rows}:${bounds.width.toFixed(2)}:${bounds.depth.toFixed(2)}:${seedStr}`,
    typeof seed === 'number' ? seed : 1337,
  )

  const placements: BoardDecalPlacement[] = []

  // 1. Dried blood stains around spawn zones
  const validSpawns = [...new Set(spawnZones)]
    .filter((zoneId) => Boolean(zoneBoundsById[zoneId]))
    .sort()

  const bloodBudget = Math.min(12, Math.max(validSpawns.length, Math.floor(MAX_BOARD_DECALS * 0.34)))
  const perSpawnCount = validSpawns.length > 0 && validSpawns.length * 2 <= bloodBudget ? 2 : 1

  for (const zoneId of validSpawns) {
    if (placements.length >= MAX_BOARD_DECALS) break
    const zone = zoneBoundsById[zoneId]
    for (let idx = 0; idx < perSpawnCount; idx++) {
      if (placements.length >= MAX_BOARD_DECALS) break
      placements.push(
        createDecalInZone(
          `blood:${zoneId}:${idx}`,
          'blood_stain',
          zone,
          bounds,
          baseSeed,
          {
            radiusMin: idx === 0 ? 0.14 : 0.36,
            radiusMax: idx === 0 ? 0.42 : 0.68,
            scaleFactorMin: idx === 0 ? 0.34 : 0.24,
            scaleFactorMax: idx === 0 ? 0.56 : 0.42,
            aspectJitter: 0.22,
            opacityMin: 0.44,
            opacityMax: 0.66,
          },
        ),
      )
    }
  }

  // 2. Soot scorches around beacon / objective zones
  const validBeacons = [...new Set(beaconZones)]
    .filter((zoneId) => Boolean(zoneBoundsById[zoneId]))
    .sort()

  const sootPerBeacon = validBeacons.length > 0 && validBeacons.length <= 4 ? 2 : 1
  for (const zoneId of validBeacons) {
    if (placements.length >= MAX_BOARD_DECALS) break
    const zone = zoneBoundsById[zoneId]
    for (let idx = 0; idx < sootPerBeacon; idx++) {
      if (placements.length >= MAX_BOARD_DECALS) break
      placements.push(
        createDecalInZone(
          `soot:${zoneId}:${idx}`,
          'soot_scorch',
          zone,
          bounds,
          baseSeed,
          {
            radiusMin: idx === 0 ? 0.08 : 0.30,
            radiusMax: idx === 0 ? 0.32 : 0.60,
            scaleFactorMin: idx === 0 ? 0.36 : 0.26,
            scaleFactorMax: idx === 0 ? 0.58 : 0.44,
            aspectJitter: 0.18,
            opacityMin: 0.38,
            opacityMax: 0.58,
          },
        ),
      )
    }
  }

  // 3. Damp moss patches & stone cracks distributed across street/courtyard zones
  const remaining = MAX_BOARD_DECALS - placements.length
  if (remaining <= 0) return placements

  const streetPreferred = allZoneIds.filter((id) => STREET_ZONE_HINT_RE.test(id))
  const ambientPool = streetPreferred.length > 0 ? streetPreferred : allZoneIds

  // Deterministic shuffle of ambient pool using FNV-1a keys
  const orderedAmbient = [...ambientPool].sort((a, b) => {
    const ha = fnv1a32(`ambient:${a}`, baseSeed)
    const hb = fnv1a32(`ambient:${b}`, baseSeed)
    return ha === hb ? a.localeCompare(b) : ha - hb
  })

  const targetAmbient = Math.min(remaining, Math.max(6, Math.min(ambientPool.length * 2, 20)))

  for (let i = 0; i < targetAmbient && placements.length < MAX_BOARD_DECALS; i++) {
    const zoneId = orderedAmbient[i % orderedAmbient.length]
    const zone = zoneBoundsById[zoneId]
    const kind: BoardDecalKind = i % 2 === 0 ? 'moss_patch' : 'stone_crack'
    const passIndex = Math.floor(i / orderedAmbient.length)

    if (kind === 'moss_patch') {
      placements.push(
        createDecalInZone(
          `moss:${zoneId}:${passIndex}`,
          'moss_patch',
          zone,
          bounds,
          baseSeed,
          {
            radiusMin: 0.42,
            radiusMax: 0.78,
            scaleFactorMin: 0.28,
            scaleFactorMax: 0.52,
            aspectJitter: 0.28,
            opacityMin: 0.32,
            opacityMax: 0.54,
          },
        ),
      )
    } else {
      placements.push(
        createDecalInZone(
          `crack:${zoneId}:${passIndex}`,
          'stone_crack',
          zone,
          bounds,
          baseSeed,
          {
            radiusMin: 0.10,
            radiusMax: 0.62,
            scaleFactorMin: 0.32,
            scaleFactorMax: 0.56,
            aspectJitter: 0.24,
            opacityMin: 0.36,
            opacityMax: 0.58,
          },
        ),
      )
    }
  }

  return placements
}
