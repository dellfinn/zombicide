import { Html } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { isPointerDrag } from '../coordinates'
import type { NavigationResourcePool } from '../resources'
import {
  DEFAULT_DRAG_THRESHOLD_PX,
  NAVIGATION_LAYER_Y,
  type NavigationTheme,
  type ScreenPoint,
  type ZoneId,
  type ZoneVisualState,
} from '../types'

export interface ZoneOverlaysProps {
  readonly zones: readonly ZoneVisualState[]
  readonly pool: NavigationResourcePool
  readonly theme: NavigationTheme
  readonly dragThresholdPx?: number
  readonly showInlineBadges?: boolean
  readonly pathDestinationZoneId?: ZoneId | null
  readonly allowMoveOnClick?: boolean
  readonly onHoverZone?: (zoneId: ZoneId | null) => void
  readonly onSelectZone?: (zoneId: ZoneId) => void
  readonly onRequestMove?: (targetZoneId: ZoneId) => void
}

/**
 * Renderiza polígonos de zonas, padrões de acessibilidade, bordas de seleção/hover/alcance
 * e trata raycasting respeitando o filtro de arraste da câmera (C02).
 */
export function ZoneOverlays({
  zones,
  pool,
  theme,
  dragThresholdPx = DEFAULT_DRAG_THRESHOLD_PX,
  showInlineBadges = true,
  pathDestinationZoneId = null,
  allowMoveOnClick = true,
  onHoverZone,
  onSelectZone,
  onRequestMove,
}: ZoneOverlaysProps) {
  const invalidate = useThree(state => state.invalidate)
  const pointerDownRef = useRef<ScreenPoint | null>(null)

  useEffect(() => {
    invalidate()
  }, [zones, theme, invalidate])

  const rangeRingGeom = pool.getUnitRingGeometry(0.4, 0.48)

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: event.clientX, y: event.clientY }
  }

  const handleZoneClick = (zone: ZoneVisualState, event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    const down = pointerDownRef.current
    pointerDownRef.current = null

    if (event.delta >= dragThresholdPx) return
    if (
      down &&
      isPointerDrag(down, { x: event.clientX, y: event.clientY }, dragThresholdPx)
    ) {
      return
    }

    onSelectZone?.(zone.zoneId)
    if (allowMoveOnClick && zone.isAccessibleDestination && !zone.isBlocked) {
      onRequestMove?.(zone.zoneId)
    }
    invalidate()
  }

  return (
    <group name="navigation-zone-overlays">
      {zones.map(zone => {
        const cx = zone.bounds.center[0]
        const cz = zone.bounds.center[2]
        const hasCustomPolygon =
          Boolean(zone.bounds.polygon && zone.bounds.polygon.length >= 3)
        const fillGeom = pool.getZonePolygonGeometry(zone.bounds)
        const fillMat = pool.getFillMaterial(zone.color, zone.fillOpacity)
        const borderMat = pool.getFillMaterial(zone.color, theme.opacity.border)
        const patternMat =
          theme.showAccessibilityPatterns && zone.role !== 'neutral'
            ? pool.getPatternMaterial(zone.cue.pattern, zone.color, theme.opacity.pattern)
            : null
        const showBorder = zone.selected || zone.hovered || zone.role !== 'neutral'
        const minSide = Math.min(zone.bounds.width, zone.bounds.depth)
        const wallInset = Math.min(0.24, minSide * 0.14)
        const frameW = Math.max(0.24, zone.bounds.width - wallInset)
        const frameD = Math.max(0.24, zone.bounds.depth - wallInset)
        const frameThickness = zone.selected || zone.hovered ? 0.068 : 0.048
        const frameGeom = showBorder ? pool.getZoneFrameGeometry(frameW, frameD, frameThickness) : null
        const isPathDestination = pathDestinationZoneId === zone.zoneId
        const hasMeaningfulBadgeText =
          (zone.movementCost !== null && zone.isAccessibleDestination) ||
          zone.crowdBadge !== null
        const showZoneBadge =
          showInlineBadges &&
          !isPathDestination &&
          hasMeaningfulBadgeText &&
          zone.hovered

        return (
          <group key={zone.zoneId} position={[cx, 0, cz]}>
            {/* Camada base de preenchimento e raycasting (Y = 0.022) */}
            <mesh
              position={[0, NAVIGATION_LAYER_Y.ZONE_FILL, 0]}
              scale={hasCustomPolygon ? [1, 1, 1] : [zone.bounds.width, 1, zone.bounds.depth]}
              geometry={fillGeom}
              material={fillMat}
              onPointerOver={event => {
                event.stopPropagation()
                onHoverZone?.(zone.zoneId)
                invalidate()
              }}
              onPointerOut={event => {
                event.stopPropagation()
                onHoverZone?.(null)
                invalidate()
              }}
              onPointerDown={handlePointerDown}
              onClick={event => handleZoneClick(zone, event)}
            />

            {/* Padrão tátil/visual de acessibilidade (Y = 0.028) */}
            {patternMat && (
              <mesh
                position={[0, NAVIGATION_LAYER_Y.ZONE_PATTERN, 0]}
                scale={
                  hasCustomPolygon ? [1, 1, 1] : [zone.bounds.width * 0.96, 1, zone.bounds.depth * 0.96]
                }
                geometry={fillGeom}
                material={patternMat}
                raycast={() => {}}
              />
            )}

            {/* Moldura plana única sem sobreposição de cantos ou z-fighting (Y = 0.036) */}
            {frameGeom && (
              <mesh
                position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER, 0]}
                geometry={frameGeom}
                material={borderMat}
                raycast={() => {}}
              />
            )}

            {/* Anel de alcance (Y = 0.036) */}
            {zone.isInRange && (
              <mesh
                position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER + 0.002, 0]}
                scale={[zone.bounds.width, 1, zone.bounds.depth]}
                geometry={rangeRingGeom}
                material={pool.getFillMaterial(theme.colors.range, 0.42)}
                raycast={() => {}}
              />
            )}

            {/* Etiquetas acessíveis exibidas sob demanda (hover / rota ativa) para manter o mapa limpo */}
            {showZoneBadge && (
              <Html
                position={[0, NAVIGATION_LAYER_Y.MARKER_AND_DOOR, 0]}
                center
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                <div
                  aria-label={`${zone.zoneId}: ${zone.cue.ariaLabel}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: theme.colors.panelBg,
                    border: `1px solid ${zone.color}`,
                    color: theme.colors.textPrimary,
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {theme.showAccessibilitySymbols && zone.cue.glyph && (
                    <span style={{ color: zone.color }}>{zone.cue.glyph}</span>
                  )}
                  {zone.movementCost !== null && zone.isAccessibleDestination && (
                    <span>{zone.movementCost} PA</span>
                  )}
                  {zone.crowdBadge && <span>{zone.crowdBadge}</span>}
                </div>
              </Html>
            )}
          </group>
        )
      })}
    </group>
  )
}
