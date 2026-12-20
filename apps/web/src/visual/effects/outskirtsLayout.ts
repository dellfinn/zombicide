import type { BoardBounds } from '../board'

export type OutskirtsCategory = 'house' | 'wall' | 'prop' | 'light'

export interface OutskirtsPlacement {
  readonly id: string
  readonly modelFile: string
  readonly modelUrl: string
  readonly category: OutskirtsCategory
  readonly position: readonly [number, number, number]
  readonly rotationY: number
  readonly scale: number
  readonly emitsLight: boolean
}

export interface OutskirtsTorchLight {
  readonly id: string
  readonly position: readonly [number, number, number]
  readonly color: string
  readonly intensity: number
  readonly distance: number
}

export const OUTSKIRTS_MODEL_BASE_URL = '/models/outskirts'
export const OUTSKIRTS_SAFETY_MARGIN = 1.35
export const OUTSKIRTS_MAX_LIGHTS = 4
export const OUTSKIRTS_TORCH_COLOR = '#ff8b38'

const HOUSE_MODELS = [
  'outskirts_house_ruin_a.glb',
  'outskirts_house_ruin_b.glb',
  'outskirts_house_ruin_c.glb',
] as const

export const OUTSKIRTS_POE_WALL_MODELS = [
  'outskirts_wall_barricade.glb',
  'outskirts_wall_portcullis.glb',
  'outskirts_wall_ossuary.glb',
  'outskirts_wall_watchtower.glb',
  'outskirts_wall_cottage_ruin.glb',
] as const

const WALL_MODELS = [
  'outskirts_wall_broken.glb',
  'outskirts_arch_ruin.glb',
  'outskirts_pillar.glb',
  'outskirts_rubble.glb',
  ...OUTSKIRTS_POE_WALL_MODELS,
] as const

const PROP_MODELS = [
  'outskirts_tree_dead_a.glb',
  'outskirts_tree_dead_b.glb',
  'outskirts_grave_fence.glb',
] as const

const LIGHT_MODELS = [
  'outskirts_torch.glb',
  'outskirts_brazier.glb',
] as const

/**
 * Pure FNV-1a 32-bit hash for deterministic procedural placement (zero Math.random).
 */
export function fnv1a32(input: string, seed = 2166136261): number {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash >>> 0
}

/**
 * Deterministic float in [0, 1) derived from FNV-1a hash.
 */
function hashUnit(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000
}

function hashRange(key: string, seed: number, min: number, max: number): number {
  return min + (max - min) * hashUnit(key, seed)
}

/**
 * Signed Chebyshev/box clearance outside the board rectangle in XZ.
 * Positive values mean the point is outside the board by at least that distance.
 */
export function computeBoardClearance(
  x: number,
  z: number,
  bounds: BoardBounds,
): number {
  const dx = Math.max(bounds.minX - x, x - bounds.maxX)
  const dz = Math.max(bounds.minZ - z, z - bounds.maxZ)
  return Math.max(dx, dz)
}

function clampOutsideMargin(
  x: number,
  z: number,
  bounds: BoardBounds,
  minClearance: number,
): readonly [number, number] {
  const clearance = computeBoardClearance(x, z, bounds)
  if (clearance >= minClearance) {
    return [x, z]
  }
  const cx = bounds.center[0]
  const cz = bounds.center[2]
  const vx = x - cx
  const vz = z - cz
  const halfW = bounds.width / 2
  const halfD = bounds.depth / 2

  if (Math.abs(vx) / Math.max(halfW, 0.001) >= Math.abs(vz) / Math.max(halfD, 0.001)) {
    const signX = vx >= 0 ? 1 : -1
    return [signX > 0 ? bounds.maxX + minClearance : bounds.minX - minClearance, z]
  }
  const signZ = vz >= 0 ? 1 : -1
  return [x, signZ > 0 ? bounds.maxZ + minClearance : bounds.minZ - minClearance]
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000
}

function createPlacement(
  id: string,
  modelFile: string,
  category: OutskirtsCategory,
  rawX: number,
  rawZ: number,
  rotationY: number,
  scale: number,
  emitsLight: boolean,
  bounds: BoardBounds,
  minClearance: number,
): OutskirtsPlacement {
  const [safeX, safeZ] = clampOutsideMargin(rawX, rawZ, bounds, Math.max(minClearance, OUTSKIRTS_SAFETY_MARGIN))
  return {
    id,
    modelFile,
    modelUrl: `${OUTSKIRTS_MODEL_BASE_URL}/${modelFile}`,
    category,
    position: [roundCoord(safeX), 0, roundCoord(safeZ)],
    rotationY: roundCoord(rotationY),
    scale: roundCoord(scale),
    emitsLight,
  }
}

/**
 * Pure deterministic layout forming a dark medieval outskirts ring around any BoardBounds.
 * - Houses on left & far/near-left corners (matching references/outskirts/crop_atmosphere.png)
 * - Broken walls, ruined arches, pillars & rubble on the right and perimeter
 * - Dead trees & grave fences on outer corners and edges
 * - Up to 4 spaced torches/braziers emitting warm amber light (#ff8b38)
 */
export function computeOutskirtsPlacements(
  bounds: BoardBounds,
  seed = 1337,
): readonly OutskirtsPlacement[] {
  const baseSeed = fnv1a32(
    `${bounds.cols}x${bounds.rows}:${bounds.width.toFixed(2)}:${bounds.depth.toFixed(2)}:${seed}`,
    seed,
  )
  const placements: OutskirtsPlacement[] = []

  const cx = bounds.center[0]
  const cz = bounds.center[2]
  const halfW = bounds.width / 2
  const halfD = bounds.depth / 2
  const scaleRef = Math.max(0.85, Math.min(1.25, bounds.tileSize / 5.0))

  // 1. Ruined houses — left flank & corners (clear of board by >= 3.2u)
  const houseAnchors: ReadonlyArray<{
    readonly key: string
    readonly x: number
    readonly z: number
    readonly baseRot: number
    readonly modelIdx: number
  }> = [
    { key: 'house_nw', x: bounds.minX - 4.1, z: bounds.minZ - 2.3, baseRot: 0.42, modelIdx: 0 },
    { key: 'house_sw', x: bounds.minX - 4.4, z: bounds.maxZ - 0.6, baseRot: -0.35, modelIdx: 1 },
    { key: 'house_w',  x: bounds.minX - 5.2, z: cz + 0.4,          baseRot: 0.12, modelIdx: 2 },
    { key: 'house_ne', x: bounds.maxX + 4.8, z: bounds.minZ - 3.6, baseRot: -2.45, modelIdx: 0 },
  ]

  for (const h of houseAnchors) {
    const jx = hashRange(`${h.key}:x`, baseSeed, -0.45, 0.45)
    const jz = hashRange(`${h.key}:z`, baseSeed, -0.45, 0.45)
    const rot = h.baseRot + hashRange(`${h.key}:r`, baseSeed, -0.18, 0.18)
    const sc = scaleRef * hashRange(`${h.key}:s`, baseSeed, 0.92, 1.08)
    placements.push(
      createPlacement(
        h.key,
        HOUSE_MODELS[h.modelIdx],
        'house',
        h.x + jx,
        h.z + jz,
        rot,
        sc,
        false,
        bounds,
        3.0,
      ),
    )
  }

  // 2. Broken walls, ruined arches, pillars & rubble — right flank & north/south perimeter
  const wallAnchors: ReadonlyArray<{
    readonly key: string
    readonly x: number
    readonly z: number
    readonly baseRot: number
    readonly modelIdx: number
  }> = [
    { key: 'arch_e',         x: bounds.maxX + 3.1, z: cz - 1.1,          baseRot: -Math.PI / 2 + 0.18, modelIdx: 5 },
    { key: 'wall_ne',        x: bounds.maxX + 2.6, z: bounds.minZ - 2.4, baseRot: 0.25,               modelIdx: 4 },
    { key: 'wall_se',        x: bounds.maxX + 3.4, z: bounds.maxZ + 1.8, baseRot: -0.42,              modelIdx: 6 },
    { key: 'wall_n',         x: cx - 1.2,          z: bounds.minZ - 3.0, baseRot: 0.08,               modelIdx: 7 },
    { key: 'wall_cottage_s', x: cx + 1.6,          z: bounds.maxZ + 3.2, baseRot: Math.PI - 0.15,     modelIdx: 8 },
    { key: 'pillar_n',       x: cx + halfW * 0.45, z: bounds.minZ - 2.2, baseRot: 0.4,                modelIdx: 2 },
    { key: 'pillar_s',       x: cx - halfW * 0.35, z: bounds.maxZ + 2.5, baseRot: -0.6,               modelIdx: 2 },
    { key: 'rubble_se',      x: bounds.maxX + 2.1, z: cz + halfD * 0.45, baseRot: 1.1,                modelIdx: 3 },
    { key: 'rubble_sw',      x: bounds.minX - 2.2, z: bounds.maxZ + 2.1, baseRot: 2.2,                modelIdx: 3 },
    { key: 'rubble_nw',      x: bounds.minX - 2.4, z: bounds.minZ - 1.9, baseRot: -1.4,               modelIdx: 3 },
  ]

  for (const w of wallAnchors) {
    const jx = hashRange(`${w.key}:x`, baseSeed, -0.35, 0.35)
    const jz = hashRange(`${w.key}:z`, baseSeed, -0.35, 0.35)
    const rot = w.baseRot + hashRange(`${w.key}:r`, baseSeed, -0.22, 0.22)
    const sc = scaleRef * hashRange(`${w.key}:s`, baseSeed, 0.88, 1.12)
    placements.push(
      createPlacement(
        w.key,
        WALL_MODELS[w.modelIdx],
        'wall',
        w.x + jx,
        w.z + jz,
        rot,
        sc,
        false,
        bounds,
        1.85,
      ),
    )
  }

  // 3. Dead trees & grave fences — outer silhouette & corners
  const propAnchors: ReadonlyArray<{
    readonly key: string
    readonly x: number
    readonly z: number
    readonly modelIdx: number
  }> = [
    { key: 'tree_nw',  x: bounds.minX - 3.3, z: bounds.minZ - 4.4, modelIdx: 0 },
    { key: 'tree_ne',  x: bounds.maxX + 4.4, z: bounds.minZ - 1.4, modelIdx: 1 },
    { key: 'tree_se',  x: bounds.maxX + 4.6, z: bounds.maxZ + 3.2, modelIdx: 0 },
    { key: 'tree_sw',  x: bounds.minX - 5.4, z: bounds.maxZ + 2.9, modelIdx: 1 },
    { key: 'tree_n',   x: cx + 1.8,          z: bounds.minZ - 4.6, modelIdx: 1 },
    { key: 'fence_w',  x: bounds.minX - 2.6, z: cz - halfD * 0.2,  modelIdx: 2 },
    { key: 'fence_e',  x: bounds.maxX + 2.5, z: cz + halfD * 0.15, modelIdx: 2 },
    { key: 'fence_s',  x: cx + halfW * 0.3,  z: bounds.maxZ + 2.9, modelIdx: 2 },
  ]

  for (const pr of propAnchors) {
    const jx = hashRange(`${pr.key}:x`, baseSeed, -0.4, 0.4)
    const jz = hashRange(`${pr.key}:z`, baseSeed, -0.4, 0.4)
    const rot = hashRange(`${pr.key}:r`, baseSeed, 0, Math.PI * 2)
    const sc = scaleRef * hashRange(`${pr.key}:s`, baseSeed, 0.85, 1.15)
    placements.push(
      createPlacement(
        pr.key,
        PROP_MODELS[pr.modelIdx],
        'prop',
        pr.x + jx,
        pr.z + jz,
        rot,
        sc,
        false,
        bounds,
        1.75,
      ),
    )
  }

  // 4. Exactly <= 4 warm amber torches/braziers framing the board perimeter
  const lightAnchors: ReadonlyArray<{
    readonly key: string
    readonly x: number
    readonly z: number
    readonly modelIdx: number
  }> = [
    { key: 'torch_sw',   x: bounds.minX - 2.35, z: bounds.maxZ - 0.85, modelIdx: 0 },
    { key: 'brazier_nw', x: bounds.minX - 2.15, z: bounds.minZ - 1.55, modelIdx: 1 },
    { key: 'brazier_ne', x: bounds.maxX + 2.05, z: bounds.minZ - 1.65, modelIdx: 1 },
    { key: 'torch_se',   x: bounds.maxX + 2.25, z: bounds.maxZ + 1.45, modelIdx: 0 },
  ]

  for (let i = 0; i < Math.min(lightAnchors.length, OUTSKIRTS_MAX_LIGHTS); i++) {
    const lt = lightAnchors[i]
    const jx = hashRange(`${lt.key}:x`, baseSeed, -0.22, 0.22)
    const jz = hashRange(`${lt.key}:z`, baseSeed, -0.22, 0.22)
    const rot = hashRange(`${lt.key}:r`, baseSeed, 0, Math.PI * 2)
    const sc = scaleRef * hashRange(`${lt.key}:s`, baseSeed, 0.94, 1.06)
    placements.push(
      createPlacement(
        lt.key,
        LIGHT_MODELS[lt.modelIdx],
        'light',
        lt.x + jx,
        lt.z + jz,
        rot,
        sc,
        true,
        bounds,
        1.65,
      ),
    )
  }

  return placements
}

/**
 * Extracts up to OUTSKIRTS_MAX_LIGHTS (4) warm amber torch/brazier point lights from placements.
 */
export function extractOutskirtsLights(
  placements: readonly OutskirtsPlacement[],
): readonly OutskirtsTorchLight[] {
  const lights: OutskirtsTorchLight[] = []
  for (const item of placements) {
    if (!item.emitsLight) continue
    if (lights.length >= OUTSKIRTS_MAX_LIGHTS) break
    const isBrazier = item.modelFile.includes('brazier')
    lights.push({
      id: `light:${item.id}`,
      position: [item.position[0], isBrazier ? 1.15 : 1.55, item.position[2]],
      color: OUTSKIRTS_TORCH_COLOR,
      intensity: isBrazier ? 14.0 : 11.0,
      distance: isBrazier ? 10.5 : 9.2,
    })
  }
  return lights
}
