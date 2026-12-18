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
  onHoverZone,
  onSelectZone,
  onRequestMove,
}: ZoneOverlaysProps) {
  const invalidate = useThree(state => state.invalidate)
  const pointerDownRef = useRef<ScreenPoint | null>(null)

  useEffect(() => {
    invalidate()
  }, [zones, theme, invalidate])

  const borderBarGeom = pool.getUnitBorderBarGeometry()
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
    if (zone.isAccessibleDestination && !zone.isBlocked) {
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
        const borderInsetW = Math.max(0.2, zone.bounds.width - 0.12)
        const borderInsetD = Math.max(0.2, zone.bounds.depth - 0.12)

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

            {/* Borda de destaque (Y = 0.036) */}
            {showBorder && (
              <group position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER, 0]}>
                <mesh
                  position={[0, 0, -borderInsetD / 2]}
                  scale={[borderInsetW, 1, 1]}
                  geometry={borderBarGeom}
                  material={borderMat}
                  raycast={() => {}}
                />
                <mesh
                  position={[0, 0, borderInsetD / 2]}
                  scale={[borderInsetW, 1, 1]}
                  geometry={borderBarGeom}
                  material={borderMat}
                  raycast={() => {}}
                />
                <mesh
                  position={[-borderInsetW / 2, 0, 0]}
                  rotation={[0, Math.PI / 2, 0]}
                  scale={[borderInsetD, 1, 1]}
                  geometry={borderBarGeom}
                  material={borderMat}
                  raycast={() => {}}
                />
                <mesh
                  position={[borderInsetW / 2, 0, 0]}
                  rotation={[0, Math.PI / 2, 0]}
                  scale={[borderInsetD, 1, 1]}
                  geometry={borderBarGeom}
                  material={borderMat}
                  raycast={() => {}}
                />
              </group>
            )}

            {/* Anel de alcance (Y = 0.036) */}
            {zone.isInRange && (
              <mesh
                position={[0, NAVIGATION_LAYER_Y.ZONE_BORDER + 0.002, 0]}
                scale={[zone.bounds.width, 1, zone.bounds.depth]}
                geometry={rangeRingGeom}
                material={pool.getFillMaterial(theme.colors.range, 0.55)}
                raycast={() => {}}
              />
            )}

            {/* Etiquetas acessíveis de custo, símbolo e aglomeração (C02) */}
            {showInlineBadges &&
              (zone.movementCost !== null ||
                zone.crowdBadge !== null ||
                (theme.showAccessibilitySymbols && zone.cue.glyph !== '')) && (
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
