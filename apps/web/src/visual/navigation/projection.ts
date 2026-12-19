import type {
  AccessibilityCue,
  DoorOverlayVisual,
  DoorState,
  LineOfSightOverlayVisual,
  NavigationTheme,
  NavigationVisualInput,
  NavigationVisualModel,
  NavigationVisualRole,
  PathOverlayVisual,
  WorldVec3,
  ZoneId,
  ZoneVisualState,
} from './types.ts'

const LAYER_Y_PATH_AND_LOS = 0.046
const LAYER_Y_MARKER_AND_DOOR = 0.056

const FALLBACK_THEME: NavigationTheme = {
  colors: {
    allowed: '#3fa35b',
    blocked: '#d64545',
    interaction: '#e8b931',
    selected: '#3b82f6',
    inspect: '#f5f2eb',
    neutral: '#5a5246',
    path: '#58c477',
    range: '#60a5fa',
    losClear: '#7dd3fc',
    losBlocked: '#ef4444',
    textPrimary: '#f7f1e3',
    panelBg: 'rgba(20, 16, 13, 0.92)',
    panelBorder: '#8a6b3e',
  },
  opacity: {
    zoneFill: 0.24,
    zoneFillHover: 0.34,
    zoneFillSelected: 0.38,
    pattern: 0.55,
    border: 0.92,
    path: 0.92,
    los: 0.88,
  },
  showAccessibilitySymbols: true,
  showAccessibilityPatterns: true,
}

const ROLE_CUE_MAP: Readonly<Record<NavigationVisualRole, AccessibilityCue>> = {
  neutral: { symbol: 'none', glyph: '', pattern: 'solid', ariaLabel: 'Zona neutra' },
  allowed: { symbol: 'check', glyph: '✓', pattern: 'diagonal-stripes', ariaLabel: 'Destino permitido' },
  blocked: { symbol: 'cross', glyph: '✕', pattern: 'crosshatch', ariaLabel: 'Zona bloqueada ou obstáculo' },
  interaction: { symbol: 'gate', glyph: '⊞', pattern: 'dashed-border', ariaLabel: 'Interação disponível' },
  selected: { symbol: 'diamond', glyph: '◆', pattern: 'double-border', ariaLabel: 'Zona selecionada' },
  inspect: { symbol: 'ring', glyph: '○', pattern: 'dotted-border', ariaLabel: 'Zona em inspeção' },
  path: { symbol: 'chevron', glyph: '»', pattern: 'step-nodes', ariaLabel: 'Rota planejada' },
  range: { symbol: 'bullseye', glyph: '◎', pattern: 'radial-ring', ariaLabel: 'Dentro do alcance' },
  'los-clear': { symbol: 'eye', glyph: '◉', pattern: 'solid-beam', ariaLabel: 'Linha de visão livre' },
  'los-blocked': { symbol: 'eye-off', glyph: '⊗', pattern: 'broken-beam', ariaLabel: 'Linha de visão bloqueada' },
}

const DOOR_CUE_MAP: Readonly<Record<DoorState, AccessibilityCue>> = {
  closed: { symbol: 'gate', glyph: '⊞', pattern: 'dashed-border', ariaLabel: 'Porta fechada — clique para abrir' },
  locked: { symbol: 'lock', glyph: '⊘', pattern: 'crosshatch', ariaLabel: 'Porta trancada' },
  open: { symbol: 'arch', glyph: '⊔', pattern: 'solid', ariaLabel: 'Porta aberta' },
}

function colorForRole(role: NavigationVisualRole, theme: NavigationTheme): string {
  switch (role) {
    case 'allowed':
      return theme.colors.allowed
    case 'blocked':
      return theme.colors.blocked
    case 'interaction':
      return theme.colors.interaction
    case 'selected':
      return theme.colors.selected
    case 'inspect':
      return theme.colors.inspect
    case 'path':
      return theme.colors.path
    case 'range':
      return theme.colors.range
    case 'los-clear':
      return theme.colors.losClear
    case 'los-blocked':
      return theme.colors.losBlocked
    case 'neutral':
      return theme.colors.neutral
  }
}

/**
 * Projeta `BoardViewModel`, `PathResult`, `LineOfSightResult` e limites 3D das zonas
 * em um modelo visual puro e determinístico para renderização em `Y ∈ [0.02, 0.06]`.
 */
export function projectNavigationOverlays(
  input: NavigationVisualInput,
): NavigationVisualModel {
  const theme = input.theme ?? FALLBACK_THEME
  const hoveredZoneId = input.hoveredZoneId ?? null
  const selectedEntityId = input.selectedEntityId ?? null
  const blockedSet = new Set<ZoneId>(input.blockedZoneIds ?? [])
  const shroudedSet = new Set<ZoneId>(input.shroudedZoneIds ?? [])
  const rangeSet = new Set<ZoneId>(input.rangeZoneIds ?? [])

  const pathStepByZone = new Map<ZoneId, number>()
  if (input.pathPreview && input.pathPreview.reachable) {
    input.pathPreview.path.forEach((zId, idx) => {
      pathStepByZone.set(zId, idx)
    })
  }

  const zones: ZoneVisualState[] = []
  const seenDoors = new Map<string, DoorOverlayVisual>()

  for (const zoneVm of input.boardView.zones) {
    const bounds = input.zoneBounds[zoneVm.zoneId]
    if (!bounds) continue

    const hovered = hoveredZoneId === zoneVm.zoneId
    const isBlocked = blockedSet.has(zoneVm.zoneId)
    const isInRange = rangeSet.has(zoneVm.zoneId)
    const pathStepIndex = pathStepByZone.has(zoneVm.zoneId)
      ? (pathStepByZone.get(zoneVm.zoneId) ?? null)
      : null
    const isOnPath = pathStepIndex !== null
    const hasClosedDoor = zoneVm.doors.some(d => d.state === 'closed')
    const hasLockedDoor = zoneVm.doors.some(d => d.state === 'locked')
    const isShrouded = shroudedSet.has(zoneVm.zoneId)

    let role: NavigationVisualRole = 'neutral'
    if (isBlocked) {
      role = 'blocked'
    } else if (zoneVm.selected) {
      role = 'selected'
    } else if (hovered) {
      role = 'inspect'
    } else if (isOnPath) {
      role = 'path'
    } else if (zoneVm.isAccessibleDestination) {
      role = 'allowed'
    } else if (isInRange) {
      role = 'range'
    }

    const isShroudedNeutral = isShrouded && role === 'neutral'
    const fillOpacity = zoneVm.selected
      ? theme.opacity.zoneFillSelected
      : hovered
        ? theme.opacity.zoneFillHover
        : isShroudedNeutral
          ? 0.38
          : role === 'neutral'
            ? 0
            : theme.opacity.zoneFill

    const movementCost =
      input.movementCosts?.[zoneVm.zoneId] ??
      (zoneVm.isAccessibleDestination ? 1 : null)

    zones.push({
      zoneId: zoneVm.zoneId,
      tileId: zoneVm.tileId,
      category: zoneVm.category,
      bounds,
      role,
      color: isShroudedNeutral ? '#09080b' : colorForRole(role, theme),
      fillOpacity,
      cue: ROLE_CUE_MAP[role],
      selected: zoneVm.selected,
      hovered,
      isAccessibleDestination: zoneVm.isAccessibleDestination,
      isBlocked,
      isInRange,
      isOnPath,
      pathStepIndex,
      movementCost,
      hasClosedDoor,
      hasLockedDoor,
      isShrouded,
      isCrowded: zoneVm.isCrowded,
      crowdBadge: zoneVm.crowdBadge,
      totalMiniatures: zoneVm.totalMiniatures,
      entityIds: zoneVm.entityIds,
      enemyIds: zoneVm.enemyIds,
      doors: zoneVm.doors,
    })

    for (const door of zoneVm.doors) {
      if (seenDoors.has(door.doorId)) continue
      const targetBounds = input.zoneBounds[door.connectsZoneId]
      const midX = targetBounds
        ? (bounds.center[0] + targetBounds.center[0]) / 2
        : bounds.center[0]
      const midZ = targetBounds
        ? (bounds.center[2] + targetBounds.center[2]) / 2
        : bounds.center[2]

      const doorColor =
        door.state === 'closed'
          ? theme.colors.interaction
          : door.state === 'locked'
            ? theme.colors.blocked
            : theme.colors.allowed

      const orderedZones: readonly [ZoneId, ZoneId] =
        zoneVm.zoneId <= door.connectsZoneId
          ? [zoneVm.zoneId, door.connectsZoneId]
          : [door.connectsZoneId, zoneVm.zoneId]

      seenDoors.set(door.doorId, {
        doorId: door.doorId,
        state: door.state,
        zones: orderedZones,
        position: [midX, LAYER_Y_MARKER_AND_DOOR, midZ],
        color: doorColor,
        cue: DOOR_CUE_MAP[door.state],
        actionable: door.state === 'closed',
      })
    }
  }

  let path: PathOverlayVisual | null = null
  if (input.pathPreview && input.pathPreview.path.length > 0) {
    const points: WorldVec3[] = []
    for (const zId of input.pathPreview.path) {
      const b = input.zoneBounds[zId]
      if (b) {
        points.push([b.center[0], LAYER_Y_PATH_AND_LOS, b.center[2]])
      }
    }
    const role: NavigationVisualRole = input.pathPreview.reachable ? 'path' : 'blocked'
    path = {
      reachable: input.pathPreview.reachable,
      zoneIds: input.pathPreview.path,
      points,
      distance: input.pathPreview.distance,
      totalCost: input.pathPreview.totalCost,
      color: colorForRole(role, theme),
      cue: ROLE_CUE_MAP[role],
    }
  }

  let lineOfSight: LineOfSightOverlayVisual | null = null
  if (input.lineOfSight) {
    const points: WorldVec3[] = []
    for (const zId of input.lineOfSight.path) {
      const b = input.zoneBounds[zId]
      if (b) {
        points.push([b.center[0], LAYER_Y_PATH_AND_LOS, b.center[2]])
      }
    }

    let blockedPoint: WorldVec3 | null = null
    if (!input.lineOfSight.visible) {
      const blockedZoneId = input.lineOfSight.blockedBy?.zoneId
      if (blockedZoneId && input.zoneBounds[blockedZoneId]) {
        const b = input.zoneBounds[blockedZoneId]
        blockedPoint = [b.center[0], LAYER_Y_MARKER_AND_DOOR, b.center[2]]
      } else if (points.length > 0) {
        const last = points[points.length - 1]
        blockedPoint = [last[0], LAYER_Y_MARKER_AND_DOOR, last[2]]
      } else if (
        input.boardView.selectedZone &&
        input.zoneBounds[input.boardView.selectedZone.zoneId]
      ) {
        const b = input.zoneBounds[input.boardView.selectedZone.zoneId]
        blockedPoint = [b.center[0], LAYER_Y_MARKER_AND_DOOR, b.center[2]]
      }
    }

    const losRole: NavigationVisualRole = input.lineOfSight.visible
      ? 'los-clear'
      : 'los-blocked'

    lineOfSight = {
      visible: input.lineOfSight.visible,
      zoneIds: input.lineOfSight.path,
      points,
      distance: input.lineOfSight.distance,
      blockedPoint,
      blockedReason: input.lineOfSight.blockedBy?.reason ?? null,
      color: colorForRole(losRole, theme),
      cue: ROLE_CUE_MAP[losRole],
    }
  }

  return {
    zones,
    doors: [...seenDoors.values()].sort((a, b) => a.doorId.localeCompare(b.doorId)),
    path,
    lineOfSight,
    rangeZoneIds: [...rangeSet],
    hoveredZoneId,
    selectedZoneId: input.boardView.selectedZone?.zoneId ?? null,
    selectedEntityId,
  }
}
