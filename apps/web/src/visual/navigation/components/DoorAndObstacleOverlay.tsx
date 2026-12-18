import { Html } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { isPointerDrag } from '../coordinates'
import type { NavigationResourcePool } from '../resources'
import {
  DEFAULT_DRAG_THRESHOLD_PX,
  type DoorId,
  type DoorOverlayVisual,
  type NavigationTheme,
  type ScreenPoint,
} from '../types'

export interface DoorAndObstacleOverlayProps {
  readonly doors: readonly DoorOverlayVisual[]
  readonly pool: NavigationResourcePool
  readonly theme: NavigationTheme
  readonly dragThresholdPx?: number
  readonly showDoorLabels?: boolean
  readonly onRequestOpenDoor?: (doorId: DoorId) => void
}

/**
 * Renderiza marcadores de portas (fechada em amarelo, trancada em vermelho, aberta em verde)
 * em `Y = 0.056`, com símbolos de acessibilidade e clique filtrado contra arraste da câmera.
 */
export function DoorAndObstacleOverlay({
  doors,
  pool,
  theme,
  dragThresholdPx = DEFAULT_DRAG_THRESHOLD_PX,
  showDoorLabels = true,
  onRequestOpenDoor,
}: DoorAndObstacleOverlayProps) {
  const invalidate = useThree(state => state.invalidate)
  const pointerDownRef = useRef<ScreenPoint | null>(null)

  useEffect(() => {
    invalidate()
  }, [doors, theme, invalidate])

  const markerGeom = pool.getUnitCircleGeometry(0.28)
  const haloGeom = pool.getUnitRingGeometry(0.3, 0.4)

  const handleClick = (door: DoorOverlayVisual, event: ThreeEvent<MouseEvent>) => {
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

    onRequestOpenDoor?.(door.doorId)
    invalidate()
  }

  return (
    <group name="navigation-door-overlays">
      {doors.map(door => (
        <group key={door.doorId} position={door.position}>
          <mesh
            geometry={markerGeom}
            material={pool.getFillMaterial(door.color, 0.85)}
            onPointerDown={event => {
              pointerDownRef.current = { x: event.clientX, y: event.clientY }
            }}
            onClick={event => handleClick(door, event)}
          />
          <mesh
            geometry={haloGeom}
            material={pool.getFillMaterial(door.color, 0.95)}
            raycast={() => {}}
          />
          {showDoorLabels && theme.showAccessibilitySymbols && (
            <Html center style={{ pointerEvents: 'none', userSelect: 'none' }}>
              <div
                aria-label={`${door.doorId}: ${door.cue.ariaLabel}`}
                style={{
                  padding: '2px 5px',
                  borderRadius: '4px',
                  background: theme.colors.panelBg,
                  border: `1px solid ${door.color}`,
                  color: theme.colors.textPrimary,
                  fontSize: '11px',
                  fontWeight: 700,
                }}
              >
                <span style={{ color: door.color }}>{door.cue.glyph}</span>
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  )
}
