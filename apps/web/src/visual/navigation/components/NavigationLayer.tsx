import { useEffect, useMemo } from 'react'
import { projectNavigationOverlays } from '../projection'
import { NavigationResourcePool } from '../resources'
import { DEFAULT_NAVIGATION_THEME, mergeNavigationTheme } from '../theme'
import type {
  BoardViewModel,
  DoorId,
  EntityId,
  LineOfSightResult,
  PartialNavigationTheme,
  PathResult,
  ZoneId,
  ZoneWorldBounds,
} from '../types'
import { DoorAndObstacleOverlay } from './DoorAndObstacleOverlay'
import { PathAndLosOverlay } from './PathAndLosOverlay'
import { ZoneOverlays } from './ZoneOverlays'

export interface NavigationLayerProps {
  readonly boardView: BoardViewModel
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>
  readonly hoveredZoneId?: ZoneId | null
  readonly selectedEntityId?: EntityId | null
  readonly blockedZoneIds?: readonly ZoneId[]
  readonly shroudedZoneIds?: readonly ZoneId[]
  readonly rangeZoneIds?: readonly ZoneId[]
  readonly movementCosts?: Readonly<Record<ZoneId, number>>
  readonly pathPreview?: PathResult | null
  readonly lineOfSight?: LineOfSightResult | null
  readonly themeOverrides?: PartialNavigationTheme
  readonly dragThresholdPx?: number
  readonly showInlineBadges?: boolean
  readonly showDoorOverlays?: boolean
  readonly allowMoveOnClick?: boolean
  readonly onHoverZone?: (zoneId: ZoneId | null) => void
  readonly onSelectZone?: (zoneId: ZoneId) => void
  readonly onRequestMove?: (targetZoneId: ZoneId) => void
  readonly onRequestOpenDoor?: (doorId: DoorId) => void
}

/**
 * Camada composta de navegação 3D para encaixe direto dentro de `<Canvas>` React Three Fiber.
 * Opera estritamente em `Y ∈ [0.02, 0.06]`, gerencia cache/dispose WebGL e nunca muta o domínio localmente.
 */
export function NavigationLayer({
  boardView,
  zoneBounds,
  hoveredZoneId = null,
  selectedEntityId = null,
  blockedZoneIds,
  shroudedZoneIds,
  rangeZoneIds,
  movementCosts,
  pathPreview = null,
  lineOfSight = null,
  themeOverrides,
  dragThresholdPx,
  showInlineBadges = true,
  showDoorOverlays = true,
  allowMoveOnClick = true,
  onHoverZone,
  onSelectZone,
  onRequestMove,
  onRequestOpenDoor,
}: NavigationLayerProps) {
  const pool = useMemo(() => new NavigationResourcePool(), [])

  useEffect(() => {
    return () => {
      pool.dispose()
    }
  }, [pool])

  const theme = useMemo(
    () => mergeNavigationTheme(themeOverrides, DEFAULT_NAVIGATION_THEME),
    [themeOverrides],
  )

  const visualModel = useMemo(
    () =>
      projectNavigationOverlays({
        boardView,
        zoneBounds,
        hoveredZoneId,
        selectedEntityId,
        blockedZoneIds,
        shroudedZoneIds,
        rangeZoneIds,
        movementCosts,
        pathPreview,
        lineOfSight,
        theme,
      }),
    [
      boardView,
      zoneBounds,
      hoveredZoneId,
      selectedEntityId,
      blockedZoneIds,
      shroudedZoneIds,
      rangeZoneIds,
      movementCosts,
      pathPreview,
      lineOfSight,
      theme,
    ],
  )

  const pathDestinationZoneId =
    visualModel.path && visualModel.path.zoneIds.length > 0
      ? visualModel.path.zoneIds[visualModel.path.zoneIds.length - 1]
      : null

  return (
    <group name="navigation-layer">
      <ZoneOverlays
        zones={visualModel.zones}
        pool={pool}
        theme={theme}
        dragThresholdPx={dragThresholdPx}
        showInlineBadges={showInlineBadges}
        pathDestinationZoneId={pathDestinationZoneId}
        allowMoveOnClick={allowMoveOnClick}
        onHoverZone={onHoverZone}
        onSelectZone={onSelectZone}
        onRequestMove={onRequestMove}
      />
      <PathAndLosOverlay
        path={visualModel.path}
        lineOfSight={visualModel.lineOfSight}
        pool={pool}
        theme={theme}
        showCostBadge={showInlineBadges}
      />
      {showDoorOverlays && (
        <DoorAndObstacleOverlay
          doors={visualModel.doors}
          pool={pool}
          theme={theme}
          dragThresholdPx={dragThresholdPx}
          showDoorLabels={showInlineBadges}
          onRequestOpenDoor={onRequestOpenDoor}
        />
      )}
    </group>
  )
}
