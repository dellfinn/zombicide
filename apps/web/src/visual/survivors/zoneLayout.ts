import type {
  AssignedZoneLayoutResult,
  AssignedZoneSlot,
  WorldVec3,
  ZoneCrowdSummary,
  ZoneSlotLayoutOptions,
  ZoneSlotLayoutResult,
  ZoneSlotOffset,
  ZoneWorldBounds,
} from './types'

const DEFAULT_BASE_RADIUS = 0.42
const DEFAULT_EDGE_MARGIN = 0.08
const DEFAULT_MIN_GAP = 0.05
const DEFAULT_MIN_SCALE = 0.65
const DEFAULT_MAX_VISIBLE_SLOTS = 8
const DEFAULT_CROWD_THRESHOLD = 5
const EPSILON = 1e-6

interface CandidateLayout {
  readonly offsets: readonly (readonly [number, number])[]
  readonly scaleFactor: number
  readonly minCenterDistance: number
}

function pointInPolygonXZ(
  x: number,
  z: number,
  polygon: readonly WorldVec3[],
): boolean {
  if (polygon.length < 3) return true
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0]
    const zi = polygon[i][2]
    const xj = polygon[j][0]
    const zj = polygon[j][2]
    const intersect =
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi + EPSILON) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function clampToZoneBounds(
  dx: number,
  dz: number,
  halfW: number,
  halfD: number,
  center: WorldVec3,
  polygon?: readonly WorldVec3[],
): readonly [number, number] {
  const cx = Math.max(-halfW, Math.min(halfW, dx))
  const cz = Math.max(-halfD, Math.min(halfD, dz))
  if (!polygon || polygon.length < 3) {
    return [cx, cz]
  }
  if (pointInPolygonXZ(center[0] + cx, center[2] + cz, polygon)) {
    return [cx, cz]
  }
  // Contrai radialmente em direção ao centro da zona até entrar no polígono.
  let lo = 0
  let hi = 1
  for (let iter = 0; iter < 12; iter++) {
    const mid = (lo + hi) * 0.5
    if (pointInPolygonXZ(center[0] + cx * mid, center[2] + cz * mid, polygon)) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return [cx * lo, cz * lo]
}

function computeMinPairDistance(
  points: readonly (readonly [number, number])[],
): number {
  if (points.length <= 1) return Infinity
  let minDist = Infinity
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dx = points[i][0] - points[j][0]
      const dz = points[i][1] - points[j][1]
      const d = Math.hypot(dx, dz)
      if (d < minDist) minDist = d
    }
  }
  return minDist
}

/**
 * Gera pontos em anéis concêntricos dentro de (halfW, halfD) para N entidades.
 * Padrão estético de tabuleiro: centro + anel(is) equilibrados.
 */
function buildRingCandidate(
  count: number,
  halfW: number,
  halfD: number,
  effectiveRadius: number,
  minGap: number,
  center: WorldVec3,
  polygon?: readonly WorldVec3[],
): readonly (readonly [number, number])[] {
  if (count <= 0) return []
  if (count === 1) return [[0, 0]]

  const requiredDist = 2 * effectiveRadius + minGap
  const raw: [number, number][] = []

  if (count === 2) {
    const spread = Math.min(halfW, Math.max(requiredDist * 0.65, halfW * 0.55))
    raw.push([-spread, 0], [spread, 0])
  } else if (count === 3) {
    const rx = Math.min(halfW, Math.max(requiredDist * 0.65, halfW * 0.58))
    const rz = Math.min(halfD, Math.max(requiredDist * 0.65, halfD * 0.58))
    for (let i = 0; i < 3; i++) {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 3
      raw.push([Math.cos(angle) * rx, Math.sin(angle) * rz])
    }
  } else if (count === 4) {
    const rx = Math.min(halfW, Math.max(requiredDist * 0.62, halfW * 0.58))
    const rz = Math.min(halfD, Math.max(requiredDist * 0.62, halfD * 0.58))
    const corners: readonly (readonly [number, number])[] = [
      [-rx, -rz],
      [rx, -rz],
      [-rx, rz],
      [rx, rz],
    ]
    for (const [x, z] of corners) raw.push([x, z])
  } else if (count <= 7) {
    // 1 no centro + anel externo com (count - 1) pontos
    raw.push([0, 0])
    const outer = count - 1
    const rx = Math.min(halfW, Math.max(requiredDist * 1.05, halfW * 0.85))
    const rz = Math.min(halfD, Math.max(requiredDist * 1.05, halfD * 0.85))
    for (let i = 0; i < outer; i++) {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / outer
      raw.push([Math.cos(angle) * rx, Math.sin(angle) * rz])
    }
  } else {
    // Grade balanceada para alta densidade (8+ miniaturas)
    const aspect = halfW > EPSILON && halfD > EPSILON ? halfW / halfD : 1
    const cols = Math.max(2, Math.ceil(Math.sqrt(count * aspect)))
    const rows = Math.max(2, Math.ceil(count / cols))
    const stepX = cols > 1 ? (2 * halfW) / (cols - 1) : 0
    const stepZ = rows > 1 ? (2 * halfD) / (rows - 1) : 0

    let remaining = count
    for (let r = 0; r < rows && remaining > 0; r++) {
      const inRow = Math.min(cols, remaining)
      const rowWidth = (inRow - 1) * stepX
      const z = rows > 1 ? -halfD + r * stepZ : 0
      for (let c = 0; c < inRow; c++) {
        const x = inRow > 1 ? -rowWidth * 0.5 + c * stepX : 0
        raw.push([x, z])
      }
      remaining -= inRow
    }
  }

  return raw.map(([dx, dz]) =>
    clampToZoneBounds(dx, dz, halfW, halfD, center, polygon),
  )
}

/**
 * Tenta encontrar o maior scaleFactor em [minScale, 1] que acomoda `visibleCount`
 * miniaturas dentro de `zoneBounds` sem sobreposição visual.
 */
function solveLayoutForCount(
  visibleCount: number,
  zoneBounds: ZoneWorldBounds,
  baseRadius: number,
  edgeMargin: number,
  minGap: number,
  minScale: number,
  leaveRoomForEnemies: boolean,
): CandidateLayout | null {
  if (visibleCount <= 0) {
    return { offsets: [], scaleFactor: 1, minCenterDistance: Infinity }
  }

  // Avalia escalas decrescentes de forma determinística (1.00 até minScale).
  const steps = 16
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const scaleFactor = Number((1 - t * (1 - minScale)).toFixed(4))
    const effectiveRadius = baseRadius * scaleFactor
    const halfW = Math.max(0, zoneBounds.width * 0.5 - effectiveRadius - edgeMargin)
    const halfD = Math.max(0, zoneBounds.depth * 0.5 - effectiveRadius - edgeMargin)

    if (visibleCount === 1) {
      if (leaveRoomForEnemies && (halfW > EPSILON || halfD > EPSILON)) {
        const shifted = clampToZoneBounds(
          -halfW * 0.72,
          halfD * 0.72,
          halfW,
          halfD,
          zoneBounds.center,
          zoneBounds.polygon,
        )
        return {
          offsets: [shifted],
          scaleFactor,
          minCenterDistance: Infinity,
        }
      }
      return {
        offsets: [[0, 0]],
        scaleFactor,
        minCenterDistance: Infinity,
      }
    }

    if (halfW <= EPSILON && halfD <= EPSILON) {
      continue
    }

    const offsets = buildRingCandidate(
      visibleCount,
      halfW,
      halfD,
      effectiveRadius,
      minGap * scaleFactor,
      zoneBounds.center,
      zoneBounds.polygon,
    )
    const minDist = computeMinPairDistance(offsets)
    const requiredDist = 2 * effectiveRadius + minGap * scaleFactor * 0.5

    if (minDist + EPSILON >= requiredDist) {
      return {
        offsets,
        scaleFactor,
        minCenterDistance: minDist,
      }
    }
  }

  return null
}

/**
 * Função pura determinística que distribui `count` miniaturas dentro de `zoneBounds`
 * sem sobreposição visual e retorna resumo de aglomeração quando o limite é atingido (C02).
 *
 * Todas as posições retornadas respeitam `Y = 0` (base da miniatura apoiada no tabuleiro).
 */
export function computeZoneSlotOffsets(
  count: number,
  zoneBounds: ZoneWorldBounds,
  baseRadius: number = DEFAULT_BASE_RADIUS,
  options: ZoneSlotLayoutOptions = {},
): ZoneSlotLayoutResult {
  const safeCount = Math.max(0, Math.floor(count))
  const safeRadius = Math.max(0.05, baseRadius)
  const edgeMargin = Math.max(0, options.edgeMargin ?? DEFAULT_EDGE_MARGIN)
  const minGap = Math.max(0, options.minGap ?? DEFAULT_MIN_GAP)
  const minScale = Math.max(0.35, Math.min(1, options.minScaleFactor ?? DEFAULT_MIN_SCALE))
  const maxVisibleSlots = Math.max(1, Math.floor(options.maxVisibleSlots ?? DEFAULT_MAX_VISIBLE_SLOTS))
  const crowdThreshold = Math.max(2, Math.floor(options.crowdThreshold ?? DEFAULT_CROWD_THRESHOLD))
  const leaveRoomForEnemies = Boolean(options.leaveRoomForEnemies)

  if (safeCount === 0) {
    return {
      slots: [],
      summary: {
        zoneId: zoneBounds.zoneId,
        totalCount: 0,
        visibleCount: 0,
        overflowCount: 0,
        isCrowded: false,
        badgeText: null,
        effectiveBaseRadius: safeRadius,
        minCenterDistance: Infinity,
      },
    }
  }

  let visibleCount = Math.min(safeCount, maxVisibleSlots)
  let solved: CandidateLayout | null = null

  while (visibleCount >= 1) {
    solved = solveLayoutForCount(
      visibleCount,
      zoneBounds,
      safeRadius,
      edgeMargin,
      minGap,
      minScale,
      leaveRoomForEnemies,
    )
    if (solved !== null) break
    visibleCount -= 1
  }

  // Fallback seguro para zonas extremamente estreitas: 1 miniatura centralizada.
  if (solved === null) {
    visibleCount = 1
    solved = {
      offsets: [[0, 0]],
      scaleFactor: minScale,
      minCenterDistance: Infinity,
    }
  }

  const effectiveBaseRadius = Number((safeRadius * solved.scaleFactor).toFixed(4))
  const overflowCount = safeCount - visibleCount
  const isCrowded = safeCount >= crowdThreshold || overflowCount > 0
  const badgeText = isCrowded ? String(safeCount) : null

  const slots: ZoneSlotOffset[] = []
  for (let i = 0; i < safeCount; i++) {
    const isVisible = i < visibleCount
    const [dx, dz] = isVisible ? solved.offsets[i] : [0, 0]
    const offset: WorldVec3 = [
      Number(dx.toFixed(4)),
      0,
      Number(dz.toFixed(4)),
    ]
    const worldPosition: WorldVec3 = [
      Number((zoneBounds.center[0] + offset[0]).toFixed(4)),
      0,
      Number((zoneBounds.center[2] + offset[2]).toFixed(4)),
    ]
    slots.push({
      slotIndex: i,
      offset,
      worldPosition,
      scaleFactor: solved.scaleFactor,
      visible: isVisible,
    })
  }

  const summary: ZoneCrowdSummary = {
    zoneId: zoneBounds.zoneId,
    totalCount: safeCount,
    visibleCount,
    overflowCount,
    isCrowded,
    badgeText,
    effectiveBaseRadius,
    minCenterDistance:
      Number.isFinite(solved.minCenterDistance)
        ? Number(solved.minCenterDistance.toFixed(4))
        : Infinity,
  }

  return { slots, summary }
}

function compareEntityId(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

/**
 * Atribui slots determinísticos por `entityId` dentro da zona, ordenando IDs de forma
 * estável e independente da ordem do array de entrada para evitar saltos ao re-renderizar.
 */
export function assignEntitiesToZoneSlots(
  entityIds: readonly string[],
  zoneBounds: ZoneWorldBounds,
  baseRadius: number = DEFAULT_BASE_RADIUS,
  options: ZoneSlotLayoutOptions = {},
): AssignedZoneLayoutResult {
  const uniqueSorted = Array.from(new Set(entityIds)).sort(compareEntityId)
  const layout = computeZoneSlotOffsets(
    uniqueSorted.length,
    zoneBounds,
    baseRadius,
    options,
  )

  const assignments: AssignedZoneSlot[] = []
  const byEntityId: Record<string, AssignedZoneSlot> = {}

  for (let i = 0; i < uniqueSorted.length; i++) {
    const entityId = uniqueSorted[i]
    const slot = layout.slots[i]
    const assigned: AssignedZoneSlot = {
      entityId,
      slotIndex: slot.slotIndex,
      offset: slot.offset,
      worldPosition: slot.worldPosition,
      scaleFactor: slot.scaleFactor,
      visible: slot.visible,
    }
    assignments.push(assigned)
    byEntityId[entityId] = assigned
  }

  return {
    assignments,
    byEntityId,
    summary: layout.summary,
  }
}

export interface SurvivorOccupiedSlot {
  readonly id: string
  readonly position: WorldVec3
  readonly radius: number
}

/**
 * Calcula exatamente os slots ocupados pelos sobreviventes em cada zona para que
 * `EnemyHordeGroup` posicione zumbis sem sobrepor nenhum personagem.
 */
export function buildSurvivorOccupiedSlotsByZone(
  survivors: readonly { readonly state: { readonly entityId: string; readonly zoneId: string } }[],
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
  contestedZoneIds?: ReadonlySet<string>,
  baseRadius: number = 0.28,
  layoutOptions?: ZoneSlotLayoutOptions,
): Readonly<Record<string, readonly SurvivorOccupiedSlot[]>> {
  const idsByZone = new Map<string, string[]>()
  for (const entry of survivors) {
    const zoneId = entry.state.zoneId
    if (!zoneBoundsById[zoneId]) continue
    const list = idsByZone.get(zoneId)
    if (list) {
      list.push(entry.state.entityId)
    } else {
      idsByZone.set(zoneId, [entry.state.entityId])
    }
  }

  const occupiedByZone: Record<string, SurvivorOccupiedSlot[]> = {}
  for (const [zoneId, ids] of idsByZone.entries()) {
    const zoneBounds = zoneBoundsById[zoneId]
    const effectiveOptions: ZoneSlotLayoutOptions | undefined = contestedZoneIds?.has(zoneId)
      ? { ...layoutOptions, leaveRoomForEnemies: true }
      : layoutOptions
    const layout = assignEntitiesToZoneSlots(ids, zoneBounds, baseRadius, effectiveOptions)
    occupiedByZone[zoneId] = layout.assignments
      .filter((slot) => slot.visible)
      .map((slot) => ({
        id: slot.entityId,
        position: slot.worldPosition,
        radius: Math.max(0.22, Number((baseRadius * slot.scaleFactor).toFixed(4))),
      }))
  }

  return occupiedByZone
}
