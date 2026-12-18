import type {
  EdgeAxis,
  EdgeMidpointResult,
  MarkerOffsetOptions,
  MarkerSlot,
  WorldVec3,
  ZoneWorldBounds,
} from './types'

const DEFAULT_TABLETOP_Y = 0

const SLOT_VECTORS: Readonly<Record<MarkerSlot, readonly [number, number]>> = {
  center: [0, 0],
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
  northeast: [0.85, -0.85],
  northwest: [-0.85, -0.85],
  southeast: [0.85, 0.85],
  southwest: [-0.85, 0.85],
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Calcula o ponto médio exato na fronteira entre duas zonas adjacentes no plano XZ
 * e a rotação Y necessária para alinhar um marcador de porta paralelo à aresta compartilhada.
 *
 * Convenção da geometria local da porta:
 * - largura da porta ao longo de X, espessura ao longo de Z.
 * - Zonas separadas em Z (Norte/Sul, eixo vertical) -> rotationY = 0.
 * - Zonas separadas em X (Oeste/Leste, eixo horizontal) -> rotationY = Math.PI / 2.
 */
export function computeEdgeMidpoint(
  fromZone: ZoneWorldBounds,
  toZone: ZoneWorldBounds,
  elevationY: number = DEFAULT_TABLETOP_Y,
): EdgeMidpointResult {
  const dx = toZone.center[0] - fromZone.center[0]
  const dz = toZone.center[2] - fromZone.center[2]
  const absDx = Math.abs(dx)
  const absDz = Math.abs(dz)
  const epsilon = 1e-6

  if (absDx < epsilon && absDz < epsilon) {
    return {
      position: [fromZone.center[0], elevationY, fromZone.center[2]],
      rotationY: 0,
      axis: 'horizontal',
      normal: [0, 0, 1],
      span: Math.min(fromZone.width, fromZone.depth),
    }
  }

  let axis: EdgeAxis
  let midX: number
  let midZ: number
  let rotationY: number
  let normal: WorldVec3
  let span: number

  if (absDx > absDz + epsilon) {
    // Zonas adjacentes horizontalmente (eixo X): parede corre ao longo do eixo Z
    axis = 'horizontal'
    const signX = dx >= 0 ? 1 : -1
    const fromEdgeX = fromZone.center[0] + signX * (fromZone.width / 2)
    const toEdgeX = toZone.center[0] - signX * (toZone.width / 2)
    midX = (fromEdgeX + toEdgeX) / 2

    const overlapMinZ = Math.max(
      fromZone.center[2] - fromZone.depth / 2,
      toZone.center[2] - toZone.depth / 2,
    )
    const overlapMaxZ = Math.min(
      fromZone.center[2] + fromZone.depth / 2,
      toZone.center[2] + toZone.depth / 2,
    )
    if (overlapMaxZ > overlapMinZ + epsilon) {
      midZ = (overlapMinZ + overlapMaxZ) / 2
      span = overlapMaxZ - overlapMinZ
    } else {
      midZ = (fromZone.center[2] + toZone.center[2]) / 2
      span = Math.min(fromZone.depth, toZone.depth)
    }

    rotationY = Math.PI / 2
    normal = [signX, 0, 0]
  } else if (absDz > absDx + epsilon) {
    // Zonas adjacentes verticalmente (eixo Z): parede corre ao longo do eixo X
    axis = 'vertical'
    const signZ = dz >= 0 ? 1 : -1
    const fromEdgeZ = fromZone.center[2] + signZ * (fromZone.depth / 2)
    const toEdgeZ = toZone.center[2] - signZ * (toZone.depth / 2)
    midZ = (fromEdgeZ + toEdgeZ) / 2

    const overlapMinX = Math.max(
      fromZone.center[0] - fromZone.width / 2,
      toZone.center[0] - toZone.width / 2,
    )
    const overlapMaxX = Math.min(
      fromZone.center[0] + fromZone.width / 2,
      toZone.center[0] + toZone.width / 2,
    )
    if (overlapMaxX > overlapMinX + epsilon) {
      midX = (overlapMinX + overlapMaxX) / 2
      span = overlapMaxX - overlapMinX
    } else {
      midX = (fromZone.center[0] + toZone.center[0]) / 2
      span = Math.min(fromZone.width, toZone.width)
    }

    rotationY = 0
    normal = [0, 0, signZ]
  } else {
    // Separação diagonal exata
    axis = 'diagonal'
    midX = (fromZone.center[0] + toZone.center[0]) / 2
    midZ = (fromZone.center[2] + toZone.center[2]) / 2
    const length = Math.hypot(dx, dz)
    normal = [dx / length, 0, dz / length]
    rotationY = Math.atan2(dx, dz)
    span = Math.min(fromZone.width, fromZone.depth)
  }

  return {
    position: [midX, elevationY, midZ],
    rotationY,
    axis,
    normal,
    span,
  }
}

/**
 * Calcula uma posição determinística dentro de uma zona para apoiar marcadores de mesa
 * (faróis, carroça, saída, ruído, zona de invasão) sem colidir com o centro ocupado por miniaturas.
 */
export function computeMarkerOffset(
  zone: ZoneWorldBounds,
  slot: MarkerSlot = 'center',
  options: MarkerOffsetOptions = {},
): WorldVec3 {
  const elevationY = options.elevationY ?? DEFAULT_TABLETOP_Y
  const marginRatio = clamp(options.marginRatio ?? 0.32, 0, 0.45)

  if (
    options.ringCount !== undefined &&
    options.ringCount > 1 &&
    options.ringIndex !== undefined
  ) {
    const safeCount = Math.max(1, Math.floor(options.ringCount))
    const safeIndex = ((Math.floor(options.ringIndex) % safeCount) + safeCount) % safeCount
    const angle = (2 * Math.PI * safeIndex) / safeCount - Math.PI / 2
    const offsetX = Math.cos(angle) * zone.width * marginRatio
    const offsetZ = Math.sin(angle) * zone.depth * marginRatio
    return [zone.center[0] + offsetX, elevationY, zone.center[2] + offsetZ]
  }

  const [dirX, dirZ] = SLOT_VECTORS[slot]
  const offsetX = dirX * zone.width * marginRatio
  const offsetZ = dirZ * zone.depth * marginRatio

  return [zone.center[0] + offsetX, elevationY, zone.center[2] + offsetZ]
}
