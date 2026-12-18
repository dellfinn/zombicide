import type {
  ComputeEnemySlotOffsetsOptions,
  EnemyAnimationSample,
  EnemyArchetype,
  EnemyCrowdSummary,
  EnemyCrowdTypeCount,
  EnemyDefinitionLike,
  EnemyLayoutInput,
  EnemySlotPlacement,
  EnemyVisualInstance,
  EnemyVisualSpec,
  EnemyVisualState,
  EnemyZoneLayoutResult,
  OccupiedSlot,
  QuarterTurn,
  ReservedZoneArea,
  WorldVec3,
  ZoneWorldBounds,
} from './types'

export const CORE_DEFAULT_TILE_SIZE = 5
export const CORE_DEFAULT_TILE_THICKNESS = 0.16
export const CORE_MINIATURE_BASE_Y = 0

export const DEFAULT_MAX_VISIBLE_MINIATURES = 8
export const DEFAULT_CROWD_THRESHOLD = 6
export const DEFAULT_ZONE_MARGIN = 0.24
export const DEFAULT_SLOT_PADDING = 0.06

const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5))

/**
 * Converte QuarterTurn (graus horários olhando de +Y para baixo) para radianos Three.js.
 */
export function quarterTurnToRadians(rotation: QuarterTurn): number {
  const rad = -(rotation * Math.PI) / 180
  return Object.is(rad, -0) ? 0 : rad
}

/**
 * Especificações visuais por arquétipo de inimigo (estética medieval sombria).
 * Todas as dimensões são em unidades Three.js compatíveis com DEFAULT_TILE_SIZE = 5.
 */
export const ENEMY_ARCHETYPE_SPECS: Readonly<Record<EnemyArchetype, EnemyVisualSpec>> = {
  walker: {
    archetype: 'walker',
    label: 'Caminhante',
    shortLabel: 'Cam',
    scale: 1.0,
    baseRadius: 0.34,
    baseHeight: 0.12,
    bodyHeight: 1.18,
    shoulderWidth: 0.44,
    priority: 10,
    palette: {
      baseRing: '#9e2a2b',
      plinth: '#23262b',
      skin: '#8b9970',
      garment: '#5a242b',
      accent: '#4a3a2f',
      eyeGlow: '#ff4b2b',
      targetHighlight: '#ffb703',
    },
  },
  runner: {
    archetype: 'runner',
    label: 'Corredor',
    shortLabel: 'Cor',
    scale: 0.92,
    baseRadius: 0.29,
    baseHeight: 0.11,
    bodyHeight: 1.04,
    shoulderWidth: 0.38,
    priority: 20,
    palette: {
      baseRing: '#d97706',
      plinth: '#252320',
      skin: '#9ca876',
      garment: '#4d3321',
      accent: '#8a5228',
      eyeGlow: '#ffbe0b',
      targetHighlight: '#ffe066',
    },
  },
  fatty: {
    archetype: 'fatty',
    label: 'Balofo',
    shortLabel: 'Bal',
    scale: 1.24,
    baseRadius: 0.46,
    baseHeight: 0.14,
    bodyHeight: 1.38,
    shoulderWidth: 0.68,
    priority: 30,
    palette: {
      baseRing: '#6b705c',
      plinth: '#272622',
      skin: '#7b8a65',
      garment: '#3d332a',
      accent: '#7f5539',
      eyeGlow: '#c9e265',
      targetHighlight: '#ffb703',
    },
  },
  necromancer: {
    archetype: 'necromancer',
    label: 'Necromante',
    shortLabel: 'Nec',
    scale: 1.15,
    baseRadius: 0.38,
    baseHeight: 0.14,
    bodyHeight: 1.56,
    shoulderWidth: 0.48,
    priority: 40,
    palette: {
      baseRing: '#7c3aed',
      plinth: '#241e2e',
      skin: '#b3bcc4',
      garment: '#2b1c3f',
      accent: '#a855f7',
      eyeGlow: '#c084fc',
      targetHighlight: '#f5d0fe',
    },
  },
  abomination: {
    archetype: 'abomination',
    label: 'Abominação',
    shortLabel: 'Abo',
    scale: 1.62,
    baseRadius: 0.64,
    baseHeight: 0.18,
    bodyHeight: 1.96,
    shoulderWidth: 0.94,
    priority: 50,
    palette: {
      baseRing: '#7a1026',
      plinth: '#1c181d',
      skin: '#4a353c',
      garment: '#2c1b22',
      accent: '#cfc5b4',
      eyeGlow: '#ff1e42',
      targetHighlight: '#ff758f',
    },
  },
  generic: {
    archetype: 'generic',
    label: 'Inimigo',
    shortLabel: 'Ini',
    scale: 0.98,
    baseRadius: 0.33,
    baseHeight: 0.12,
    bodyHeight: 1.14,
    shoulderWidth: 0.42,
    priority: 5,
    palette: {
      baseRing: '#64748b',
      plinth: '#252930',
      skin: '#8e968a',
      garment: '#3b424d',
      accent: '#6b7280',
      eyeGlow: '#f97316',
      targetHighlight: '#fbbf24',
    },
  },
}

const ARCHETYPE_ALIAS_PATTERNS: ReadonlyArray<{
  readonly archetype: EnemyArchetype
  readonly tokens: readonly string[]
}> = [
  {
    archetype: 'abomination',
    tokens: ['abomination', 'abominacao', 'abominação', 'boss', 'monstro', 'titan'],
  },
  {
    archetype: 'necromancer',
    tokens: ['necromancer', 'necromante', 'necro', 'cultist', 'warlock', 'ritualist'],
  },
  {
    archetype: 'fatty',
    tokens: ['fatty', 'balofo', 'bruto', 'brute', 'heavy', 'hulk', 'gordo'],
  },
  {
    archetype: 'runner',
    tokens: ['runner', 'corredor', 'sprinter', 'fast', 'wolfz', 'hound', 'stalker'],
  },
  {
    archetype: 'walker',
    tokens: ['walker', 'caminhante', 'lerdo', 'zombie', 'zumbi', 'shambler', 'dead'],
  },
]

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Resolve o arquétipo visual a partir de um `typeId` de `EnemyState`/`EnemyDefinition`.
 * Retorna `'generic'` como fallback determinístico para tipos desconhecidos.
 */
export function resolveEnemyArchetype(typeId: string): EnemyArchetype {
  const normalized = normalizeToken(typeId)
  if (normalized.length === 0) {
    return 'generic'
  }

  for (const entry of ARCHETYPE_ALIAS_PATTERNS) {
    for (const token of entry.tokens) {
      if (normalized === token || normalized.includes(token)) {
        return entry.archetype
      }
    }
  }

  return 'generic'
}

/**
 * Obtém a especificação visual completa para um `typeId` de inimigo.
 */
export function getEnemyVisualSpec(typeId: string): EnemyVisualSpec {
  const archetype = resolveEnemyArchetype(typeId)
  return ENEMY_ARCHETYPE_SPECS[archetype]
}

function compareIdsDeterministically(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function deterministicHash(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function pointInPolygonXZ(
  x: number,
  z: number,
  polygon: readonly WorldVec3[],
): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0]
    const zi = polygon[i][2]
    const xj = polygon[j][0]
    const zj = polygon[j][2]

    const intersect =
      zi > z !== zj > z &&
      x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi
    if (intersect) {
      inside = !inside
    }
  }
  return inside
}

function fitsWithinZoneBounds(
  x: number,
  z: number,
  radius: number,
  bounds: ZoneWorldBounds,
  margin: number,
): boolean {
  const halfW = Math.max(0, bounds.width / 2 - margin - radius)
  const halfD = Math.max(0, bounds.depth / 2 - margin - radius)

  const dx = Math.abs(x - bounds.center[0])
  const dz = Math.abs(z - bounds.center[2])

  if (dx > halfW + 1e-6 || dz > halfD + 1e-6) {
    return false
  }

  if (bounds.polygon && bounds.polygon.length >= 3) {
    return pointInPolygonXZ(x, z, bounds.polygon)
  }

  return true
}

function collidesWithOccupied(
  x: number,
  z: number,
  radius: number,
  occupied: readonly OccupiedSlot[],
  padding: number,
): boolean {
  for (const slot of occupied) {
    const dx = x - slot.position[0]
    const dz = z - slot.position[2]
    const minDist = radius + slot.radius + padding
    if (dx * dx + dz * dz < minDist * minDist - 1e-6) {
      return true
    }
  }
  return false
}

function collidesWithReservedArea(
  x: number,
  z: number,
  radius: number,
  reservedAreas: readonly ReservedZoneArea[],
  padding: number,
): boolean {
  for (const area of reservedAreas) {
    if (area.kind === 'circle') {
      const dx = x - area.center[0]
      const dz = z - area.center[2]
      const minDist = radius + area.radius + padding
      if (dx * dx + dz * dz < minDist * minDist - 1e-6) {
        return true
      }
    } else {
      const halfW = area.width / 2 + radius + padding
      const halfD = area.depth / 2 + radius + padding
      if (
        Math.abs(x - area.center[0]) < halfW - 1e-6 &&
        Math.abs(z - area.center[2]) < halfD - 1e-6
      ) {
        return true
      }
    }
  }
  return false
}

/**
 * Contabiliza inimigos de uma zona por tipo/arquétipo de forma determinística
 * e gera um rótulo compacto para badge de aglomeração (C02, C09, C10).
 */
export function summarizeEnemyCrowd(
  enemies: readonly Pick<EnemyLayoutInput, 'id' | 'typeId'>[],
  definitions?: Readonly<Record<string, EnemyDefinitionLike>>,
  crowdThreshold: number = DEFAULT_CROWD_THRESHOLD,
): EnemyCrowdSummary {
  const countsByType = new Map<string, number>()

  for (const enemy of enemies) {
    countsByType.set(enemy.typeId, (countsByType.get(enemy.typeId) ?? 0) + 1)
  }

  const byType: EnemyCrowdTypeCount[] = [...countsByType.entries()]
    .map(([typeId, count]) => {
      const spec = getEnemyVisualSpec(typeId)
      const def = definitions?.[typeId]
      return {
        typeId,
        archetype: spec.archetype,
        label: def?.name ?? spec.label,
        shortLabel: spec.shortLabel,
        count,
        color: spec.palette.baseRing,
      }
    })
    .sort((a, b) => {
      const specA = getEnemyVisualSpec(a.typeId)
      const specB = getEnemyVisualSpec(b.typeId)
      if (specA.priority !== specB.priority) {
        return specB.priority - specA.priority
      }
      return compareIdsDeterministically(a.typeId, b.typeId)
    })

  const totalCount = enemies.length
  const isCrowded = totalCount > crowdThreshold

  let badgeLabel = ''
  if (totalCount > 0) {
    const breakdown = byType
      .map(entry => `${entry.count}${entry.shortLabel}`)
      .join(' · ')
    badgeLabel = `×${totalCount} (${breakdown})`
  }

  return {
    totalCount,
    byType,
    isCrowded,
    badgeLabel,
  }
}

/**
 * Distribui miniaturas de inimigos em uma zona de forma determinística, sem sobrepor
 * sobreviventes (`occupiedSlots` / `reservedAreas`) nem colidir bases entre si,
 * respeitando `ZoneWorldBounds` e apoiando todas as bases exatamente em `Y = 0`.
 */
export function computeEnemySlotOffsets(
  zoneBounds: ZoneWorldBounds,
  enemies: readonly EnemyLayoutInput[],
  options: ComputeEnemySlotOffsetsOptions = {},
): EnemyZoneLayoutResult {
  const maxVisible = Math.max(
    1,
    options.maxVisibleMiniatures ?? DEFAULT_MAX_VISIBLE_MINIATURES,
  )
  const crowdThreshold = Math.max(
    1,
    options.crowdThreshold ?? DEFAULT_CROWD_THRESHOLD,
  )
  const margin = Math.max(0, options.margin ?? DEFAULT_ZONE_MARGIN)
  const padding = Math.max(0, options.padding ?? DEFAULT_SLOT_PADDING)
  const initialOccupied = options.occupiedSlots ?? []
  const reservedAreas = options.reservedAreas ?? []

  const crowdSummary = summarizeEnemyCrowd(
    enemies,
    options.definitions,
    crowdThreshold,
  )

  if (enemies.length === 0) {
    return {
      zoneId: zoneBounds.zoneId,
      placements: [],
      hiddenEnemyIds: [],
      crowdSummary,
      showCrowdBadge: false,
      badgeAnchor: [zoneBounds.center[0], 1.85, zoneBounds.center[2]],
    }
  }

  const sortedEnemies = [...enemies].sort((a, b) => {
    const specA = getEnemyVisualSpec(a.typeId)
    const specB = getEnemyVisualSpec(b.typeId)
    if (specA.priority !== specB.priority) {
      return specB.priority - specA.priority
    }
    return compareIdsDeterministically(a.id, b.id)
  })

  const placements: EnemySlotPlacement[] = []
  const hiddenEnemyIds: string[] = []
  const placedOccupied: OccupiedSlot[] = [...initialOccupied]

  const maxSearchRadius = Math.hypot(zoneBounds.width / 2, zoneBounds.depth / 2)
  const zoneAngleSeed =
    (deterministicHash(zoneBounds.zoneId) % 360) * (Math.PI / 180)

  for (const enemy of sortedEnemies) {
    if (placements.length >= maxVisible) {
      hiddenEnemyIds.push(enemy.id)
      continue
    }

    const spec = getEnemyVisualSpec(enemy.typeId)
    const radius = enemy.baseRadius ?? spec.baseRadius
    const archetype = resolveEnemyArchetype(enemy.typeId)

    let foundX: number | null = null
    let foundZ: number | null = null

    const candidateCenters: Array<readonly [number, number]> = [
      [zoneBounds.center[0], zoneBounds.center[2]],
    ]

    const radialStep = Math.max(0.14, radius * 0.45)
    for (let ring = 1; ring <= 14; ring++) {
      const dist = ring * radialStep
      if (dist > maxSearchRadius) break
      const samples = Math.max(8, ring * 8)
      for (let s = 0; s < samples; s++) {
        const angle =
          zoneAngleSeed +
          (s / samples) * Math.PI * 2 +
          ring * GOLDEN_ANGLE_RAD
        const cx = zoneBounds.center[0] + Math.cos(angle) * dist
        const cz = zoneBounds.center[2] + Math.sin(angle) * dist
        candidateCenters.push([cx, cz])
      }
    }

    const usableHalfW = Math.max(0, zoneBounds.width / 2 - margin - radius)
    const usableHalfD = Math.max(0, zoneBounds.depth / 2 - margin - radius)
    if (usableHalfW > 0 && usableHalfD > 0) {
      const gridStep = Math.max(0.18, radius * 0.6)
      for (let gx = -usableHalfW; gx <= usableHalfW + 1e-6; gx += gridStep) {
        for (let gz = -usableHalfD; gz <= usableHalfD + 1e-6; gz += gridStep) {
          candidateCenters.push([
            zoneBounds.center[0] + gx,
            zoneBounds.center[2] + gz,
          ])
        }
      }
    }

    for (const [cx, cz] of candidateCenters) {
      if (!fitsWithinZoneBounds(cx, cz, radius, zoneBounds, margin)) {
        continue
      }
      if (collidesWithReservedArea(cx, cz, radius, reservedAreas, padding)) {
        continue
      }
      if (collidesWithOccupied(cx, cz, radius, placedOccupied, padding)) {
        continue
      }
      foundX = cx
      foundZ = cz
      break
    }

    if (foundX === null || foundZ === null) {
      hiddenEnemyIds.push(enemy.id)
      continue
    }

    const localDx = Number((foundX - zoneBounds.center[0]).toFixed(4))
    const localDz = Number((foundZ - zoneBounds.center[2]).toFixed(4))
    const worldX = Number((zoneBounds.center[0] + localDx).toFixed(4))
    const worldZ = Number((zoneBounds.center[2] + localDz).toFixed(4))

    const facingRadians = Number(
      (((deterministicHash(enemy.id) % 12) / 12) * Math.PI * 2).toFixed(4),
    )

    const placement: EnemySlotPlacement = {
      enemyId: enemy.id,
      typeId: enemy.typeId,
      archetype,
      worldPosition: [worldX, CORE_MINIATURE_BASE_Y, worldZ],
      localOffset: [localDx, localDz],
      baseRadius: radius,
      facingRadians,
      slotIndex: placements.length,
    }

    placements.push(placement)
    placedOccupied.push({
      id: enemy.id,
      position: placement.worldPosition,
      radius,
    })
  }

  const showCrowdBadge =
    hiddenEnemyIds.length > 0 || crowdSummary.isCrowded

  const maxBodyHeight = placements.reduce((acc, p) => {
    const spec = getEnemyVisualSpec(p.typeId)
    return Math.max(acc, spec.bodyHeight)
  }, 1.2)

  return {
    zoneId: zoneBounds.zoneId,
    placements,
    hiddenEnemyIds,
    crowdSummary,
    showCrowdBadge,
    badgeAnchor: [
      zoneBounds.center[0],
      Number((maxBodyHeight + 0.55).toFixed(3)),
      zoneBounds.center[2],
    ],
  }
}

export const DEFAULT_ANIMATION_DURATIONS: Readonly<Record<EnemyVisualState, number>> = {
  idle: 0,
  targeted: 1.4,
  damaged: 0.42,
  eliminated: 0.52,
  moving: 0.45,
  attacking: 0.38,
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - clamped, 3)
}

function easeInOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  return clamped < 0.5
    ? 2 * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 2) / 2
}

export interface SampleEnemyAnimationParams {
  readonly state: EnemyVisualState
  readonly elapsedSec: number
  readonly durationSec?: number
  readonly fromPosition?: WorldVec3
  readonly toPosition: WorldVec3
  readonly targetPosition?: WorldVec3
  readonly isTargeted?: boolean
}

export function sampleEnemyAnimation(
  params: SampleEnemyAnimationParams,
): EnemyAnimationSample {
  const {
    state,
    elapsedSec,
    fromPosition,
    toPosition,
    targetPosition,
    isTargeted = false,
  } = params

  const duration = Math.max(
    0.05,
    params.durationSec ?? DEFAULT_ANIMATION_DURATIONS[state],
  )
  const t = Math.max(0, elapsedSec)

  const targetPulse =
    isTargeted || state === 'targeted'
      ? 0.5 + 0.5 * Math.sin((t / DEFAULT_ANIMATION_DURATIONS.targeted) * Math.PI * 2)
      : 0

  if (state === 'idle') {
    return {
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      scale: 1,
      tiltX: 0,
      tiltZ: 0,
      emissiveIntensity: isTargeted ? 0.22 + targetPulse * 0.25 : 0,
      targetPulse,
      visible: true,
      active: isTargeted,
    }
  }

  if (state === 'targeted') {
    return {
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      scale: 1 + targetPulse * 0.03,
      tiltX: 0,
      tiltZ: 0,
      emissiveIntensity: 0.25 + targetPulse * 0.32,
      targetPulse,
      visible: true,
      active: true,
    }
  }

  const progress = Math.min(1, t / duration)

  if (state === 'damaged') {
    const decay = 1 - progress
    const shake = Math.sin(progress * Math.PI * 5) * 0.08 * decay
    return {
      offsetX: shake,
      offsetY: 0,
      offsetZ: -0.05 * Math.sin(progress * Math.PI),
      scale: 1,
      tiltX: -0.18 * Math.sin(progress * Math.PI),
      tiltZ: shake * 1.6,
      emissiveIntensity: 0.95 * decay,
      targetPulse,
      visible: true,
      active: progress < 1 || isTargeted,
    }
  }

  if (state === 'eliminated') {
    const eased = easeOutCubic(progress)
    const scale = Math.max(0, 1 - eased)
    return {
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      scale,
      tiltX: eased * 0.85,
      tiltZ: eased * 0.35,
      emissiveIntensity: 0.65 * (1 - eased),
      targetPulse: 0,
      visible: progress < 1,
      active: progress < 1,
    }
  }

  if (state === 'moving') {
    const eased = easeInOutQuad(progress)
    const start = fromPosition ?? toPosition
    const rawOffsetX = (start[0] - toPosition[0]) * (1 - eased)
    const rawOffsetZ = (start[2] - toPosition[2]) * (1 - eased)
    const offsetX = progress >= 1 || Object.is(rawOffsetX, -0) ? 0 : rawOffsetX
    const offsetZ = progress >= 1 || Object.is(rawOffsetZ, -0) ? 0 : rawOffsetZ
    const stepHop = Math.sin(progress * Math.PI * 2)
    const offsetY = Math.max(
      0,
      Math.abs(stepHop) * 0.14 * (1 - Math.abs(2 * progress - 1) * 0.2),
    )
    return {
      offsetX,
      offsetY: progress >= 1 ? 0 : offsetY,
      offsetZ,
      scale: 1,
      tiltX: progress >= 1 ? 0 : 0.1 * Math.sin(progress * Math.PI),
      tiltZ: progress >= 1 ? 0 : 0.08 * Math.sin(progress * Math.PI * 2),
      emissiveIntensity: isTargeted ? 0.22 + targetPulse * 0.25 : 0,
      targetPulse,
      visible: true,
      active: progress < 1 || isTargeted,
    }
  }

  const lungeCurve = Math.sin(progress * Math.PI)
  let dirX = 0
  let dirZ = 1
  if (targetPosition) {
    const dx = targetPosition[0] - toPosition[0]
    const dz = targetPosition[2] - toPosition[2]
    const len = Math.hypot(dx, dz)
    if (len > 1e-4) {
      dirX = dx / len
      dirZ = dz / len
    }
  }
  const lungeDist = 0.26 * lungeCurve
  return {
    offsetX: dirX * lungeDist,
    offsetY: 0.06 * lungeCurve,
    offsetZ: dirZ * lungeDist,
    scale: 1 + 0.04 * lungeCurve,
    tiltX: 0.22 * lungeCurve,
    tiltZ: 0,
    emissiveIntensity: 0.35 * lungeCurve + (isTargeted ? 0.22 : 0),
    targetPulse,
    visible: true,
    active: progress < 1 || isTargeted,
  }
}

export const SAMPLE_ENEMY_DEFINITIONS: Readonly<Record<string, EnemyDefinitionLike>> = {
  walker: {
    typeId: 'walker',
    name: 'Caminhante',
    actionsPerActivation: 1,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  runner: {
    typeId: 'runner',
    name: 'Corredor',
    actionsPerActivation: 2,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  fatty: {
    typeId: 'fatty',
    name: 'Balofo',
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 2,
  },
  necromancer: {
    typeId: 'necromancer',
    name: 'Necromante',
    actionsPerActivation: 1,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  abomination: {
    typeId: 'abomination',
    name: 'Abominação',
    actionsPerActivation: 1,
    damage: 2,
    armor: 2,
    maxHealth: 3,
  },
}

export const SAMPLE_ZONE_BOUNDS: Readonly<Record<string, ZoneWorldBounds>> = {
  'zone-center': {
    zoneId: 'zone-center',
    tileId: 'tile-1R',
    center: [0, CORE_MINIATURE_BASE_Y, 0],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
  'zone-north': {
    zoneId: 'zone-north',
    tileId: 'tile-2R',
    center: [0, CORE_MINIATURE_BASE_Y, -CORE_DEFAULT_TILE_SIZE],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
  'zone-east': {
    zoneId: 'zone-east',
    tileId: 'tile-3R',
    center: [CORE_DEFAULT_TILE_SIZE, CORE_MINIATURE_BASE_Y, 0],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
}

export const SAMPLE_SURVIVOR_SLOTS: Readonly<Record<string, readonly OccupiedSlot[]>> = {
  'zone-center': [
    { id: 'survivor-clovis', position: [-0.9, CORE_MINIATURE_BASE_Y, 0.9], radius: 0.42 },
    { id: 'survivor-ann', position: [0.9, CORE_MINIATURE_BASE_Y, 0.9], radius: 0.42 },
  ],
}

export function createFixtureHorde(
  zoneId: string,
  count: number,
): readonly EnemyVisualInstance[] {
  const cycle = [
    'walker',
    'walker',
    'runner',
    'fatty',
    'walker',
    'necromancer',
    'abomination',
  ] as const
  const result: EnemyVisualInstance[] = []

  for (let i = 0; i < count; i++) {
    const typeId =
      i === 0 && count >= 12
        ? 'abomination'
        : i === 1 && count >= 5
          ? 'necromancer'
          : cycle[i % cycle.length]

    result.push({
      id: `enemy-${zoneId}-${String(i + 1).padStart(2, '0')}`,
      typeId,
      zoneId,
      health: SAMPLE_ENEMY_DEFINITIONS[typeId]?.maxHealth ?? 1,
      maxHealth: SAMPLE_ENEMY_DEFINITIONS[typeId]?.maxHealth ?? 1,
      visualState: i === 0 ? 'targeted' : 'idle',
      isTargeted: i === 0,
    })
  }

  return result
}
