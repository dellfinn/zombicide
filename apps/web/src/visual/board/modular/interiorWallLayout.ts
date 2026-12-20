import type {
  BoardGridMetrics,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  WorldVec3,
} from './contractTypes.ts'
import { globalZoneCoordToWorldXZ } from './layoutMath.ts'

export const INTERIOR_WALL_MODEL_BASE_URL = '/models/interior-walls' as const

export const INTERIOR_WALL_REFERENCE_CELL_SIZE = 1.6667 as const

export const INTERIOR_WALL_MODELS = {
  straight: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_straight.glb`,
  doorway: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_doorway.glb`,
  arch: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_arch.glb`,
  corner: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_corner.glb`,
  window: `${INTERIOR_WALL_MODEL_BASE_URL}/interior_wall_window.glb`,
} as const

export type InteriorWallKind = keyof typeof INTERIOR_WALL_MODELS

export interface InteriorWallPlacement {
  readonly id: string
  readonly kind: InteriorWallKind
  readonly modelUrl: string
  readonly position: WorldVec3
  readonly rotationY: number
  readonly scale: readonly [number, number, number]
  readonly scaleX: number
  readonly sourceEdgeKey?: string
  readonly sourceTransitionKind?: EdgeTransitionKind
}

type CardinalAxisDir = '+X' | '-X' | '+Z' | '-Z'

interface VertexAccumulator {
  readonly globalX: number
  readonly globalY: number
  readonly directions: Set<CardinalAxisDir>
}

const CUTAWAY_WINDOW_THRESHOLD_PERCENT = 30

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value
}

/**
 * Hash determinístico FNV-1a (32 bits) com suporte a seed opcional.
 */
export function fnv1aHash32(input: string, seed = 0): number {
  let hash = (0x811c9dc5 ^ (seed >>> 0)) >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

function resolveWallKindForTransition(
  transition: EdgeTransitionSpec,
  seed: number,
): Exclude<InteriorWallKind, 'corner'> | null {
  switch (transition.kind) {
    case 'cutaway-wall-trim': {
      const bucket = fnv1aHash32(transition.edgeKey, seed) % 100
      return bucket < CUTAWAY_WINDOW_THRESHOLD_PERCENT ? 'window' : 'straight'
    }
    case 'interior-wall-trim':
      return 'straight'
    case 'door-threshold-step':
    case 'interior-door-threshold':
      return 'doorway'
    case 'interior-arch':
      return 'arch'
    case 'seamless-blend':
    case 'stairs-module':
    case 'outer-bevel-border':
      return null
  }
}

function vertexKey(globalX: number, globalY: number): string {
  const qx = Math.round(globalX * 2)
  const qy = Math.round(globalY * 2)
  return `${qx},${qy}`
}

function registerVertexDirection(
  vertices: Map<string, VertexAccumulator>,
  globalX: number,
  globalY: number,
  dir: CardinalAxisDir,
): void {
  const key = vertexKey(globalX, globalY)
  let entry = vertices.get(key)
  if (!entry) {
    entry = {
      globalX: Math.round(globalX * 2) / 2,
      globalY: Math.round(globalY * 2) / 2,
      directions: new Set<CardinalAxisDir>(),
    }
    vertices.set(key, entry)
  }
  entry.directions.add(dir)
}

/**
 * Mapeia o par de direções perpendiculares de um canto em L para a rotação Y
 * exata no Three.js que alinha os braços locais (+X, -Z) de `interior_wall_corner.glb`
 * (no Blender os braços são +X e +Y; na exportação glTF Y-up, +Y vira -Z).
 *
 * Rotação em torno de +Y (mão direita: x' = x·cos θ + z·sin θ, z' = -x·sin θ + z·cos θ):
 * - 0          : (+X, -Z) -> (+X, -Z)
 * - -Math.PI/2 : (+X, -Z) -> (+Z, +X) = {+X, +Z}
 * - Math.PI    : (+X, -Z) -> (-X, +Z)
 * - +Math.PI/2 : (+X, -Z) -> (-Z, -X) = {-X, -Z}
 */
function resolveCornerRotationY(directions: ReadonlySet<CardinalAxisDir>): number | null {
  if (directions.size !== 2) return null

  const hasPosX = directions.has('+X')
  const hasNegX = directions.has('-X')
  const hasPosZ = directions.has('+Z')
  const hasNegZ = directions.has('-Z')

  // Exatamente 1 braço horizontal e 1 braço vertical (canto em L ortogonal)
  if (hasPosX && hasNegZ) return 0
  if (hasPosX && hasPosZ) return -Math.PI / 2
  if (hasNegX && hasPosZ) return Math.PI
  if (hasNegX && hasNegZ) return Math.PI / 2

  return null
}

/**
 * Calcula deterministicamente os posicionamentos 3D das paredes internas modulares
 * (retas, janelas, portas, arcos e cantos em L) sobre as arestas do tabuleiro.
 *
 * Função 100% pura e determinística (sem React, sem Three.js, sem `Math.random`).
 */
export function computeInteriorWallPlacements(
  transitions: readonly EdgeTransitionSpec[],
  boardMetrics: BoardGridMetrics,
  gridSize: number,
  seed = 0,
): readonly InteriorWallPlacement[] {
  if (!Number.isFinite(boardMetrics.tileSize) || boardMetrics.tileSize <= 0) {
    throw new Error(`boardMetrics.tileSize inválido: ${String(boardMetrics.tileSize)}`)
  }
  if (!Number.isInteger(gridSize) || gridSize < 1) {
    throw new Error(`gridSize inválido: ${String(gridSize)}`)
  }

  const cellSize = boardMetrics.tileSize / gridSize
  const scaleX = cleanZero(cellSize / INTERIOR_WALL_REFERENCE_CELL_SIZE)

  const placements: InteriorWallPlacement[] = []
  const vertices = new Map<string, VertexAccumulator>()
  const seenEdgeKeys = new Set<string>()

  for (const transition of transitions) {
    const kind = resolveWallKindForTransition(transition, seed)
    if (!kind) continue
    if (seenEdgeKeys.has(transition.edgeKey)) continue
    seenEdgeKeys.add(transition.edgeKey)

    const [worldX, worldZ] = globalZoneCoordToWorldXZ(
      transition.midpointGlobalX,
      transition.midpointGlobalY,
      boardMetrics,
      gridSize,
    )
    const rotationY = transition.axis === 'horizontal' ? 0 : Math.PI / 2

    placements.push({
      id: `wall:${transition.edgeKey}`,
      kind,
      modelUrl: INTERIOR_WALL_MODELS[kind],
      position: [worldX, 0, worldZ],
      rotationY: cleanZero(rotationY),
      scale: [scaleX, 1, 1],
      scaleX,
      sourceEdgeKey: transition.edgeKey,
      sourceTransitionKind: transition.kind,
    })

    // Registra as duas extremidades da aresta para detecção de cantos em L
    if (transition.axis === 'horizontal') {
      registerVertexDirection(
        vertices,
        transition.midpointGlobalX - 0.5,
        transition.midpointGlobalY,
        '+X',
      )
      registerVertexDirection(
        vertices,
        transition.midpointGlobalX + 0.5,
        transition.midpointGlobalY,
        '-X',
      )
    } else {
      registerVertexDirection(
        vertices,
        transition.midpointGlobalX,
        transition.midpointGlobalY - 0.5,
        '+Z',
      )
      registerVertexDirection(
        vertices,
        transition.midpointGlobalX,
        transition.midpointGlobalY + 0.5,
        '-Z',
      )
    }
  }

  // Emite cantos em L em ordem determinística de chave de vértice
  const sortedVertexKeys = Array.from(vertices.keys()).sort()
  for (const key of sortedVertexKeys) {
    const vertex = vertices.get(key)
    if (!vertex) continue

    const cornerRotationY = resolveCornerRotationY(vertex.directions)
    if (cornerRotationY === null) continue

    const [worldX, worldZ] = globalZoneCoordToWorldXZ(
      vertex.globalX,
      vertex.globalY,
      boardMetrics,
      gridSize,
    )

    placements.push({
      id: `corner:${key}`,
      kind: 'corner',
      modelUrl: INTERIOR_WALL_MODELS.corner,
      position: [worldX, 0, worldZ],
      rotationY: cleanZero(cornerRotationY),
      scale: [scaleX, 1, scaleX],
      scaleX,
    })
  }

  return placements
}
