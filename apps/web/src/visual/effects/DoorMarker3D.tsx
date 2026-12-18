import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { computeEdgeMidpoint } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getDoorVisualState } from './stateMapping'
import { TABLETOP_SURFACE_Y, type DoorMarker3DProps } from './types'

export function DoorMarker3D({
  doorId,
  state,
  fromZone,
  toZone,
  interactive = true,
  highlighted = false,
  showSymbolBadge = false,
  scale = 1,
  onOpenDoorIntent,
}: DoorMarker3DProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)
  const [hovered, setHovered] = useState(false)

  const leftLeafPivotRef = useRef<THREE.Group>(null)
  const rightLeafPivotRef = useRef<THREE.Group>(null)
  const currentAngleRef = useRef<number>(state === 'open' ? Math.PI * 0.42 : 0)

  const placement = useMemo(
    () => computeEdgeMidpoint(fromZone, toZone, TABLETOP_SURFACE_Y),
    [fromZone, toZone],
  )
  const visual = useMemo(() => getDoorVisualState(state), [state])
  const isClickable = interactive && visual.canRequestOpen && Boolean(onOpenDoorIntent)

  const frameMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.frameColor,
        roughness: 0.78,
        metalness: 0.18,
      }),
    [pool, visual.frameColor],
  )

  const leafMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.leafColor,
        emissive: highlighted || hovered ? visual.accentColor : visual.emissiveColor,
        emissiveIntensity: highlighted || hovered ? 0.45 : visual.emissiveIntensity,
        roughness: 0.68,
        metalness: 0.25,
      }),
    [pool, visual.leafColor, visual.accentColor, visual.emissiveColor, visual.emissiveIntensity, highlighted, hovered],
  )

  const accentMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.accentColor,
        emissive: visual.accentColor,
        emissiveIntensity: highlighted || hovered ? 0.65 : 0.3,
        roughness: 0.35,
        metalness: 0.65,
      }),
    [pool, visual.accentColor, highlighted, hovered],
  )

  useEffect(() => {
    invalidate()
  }, [state, highlighted, hovered, invalidate])

  useFrame((_, delta) => {
    const targetAngle = visual.leafOpenAngle
    const diff = targetAngle - currentAngleRef.current
    if (Math.abs(diff) < 0.004) {
      if (currentAngleRef.current !== targetAngle) {
        currentAngleRef.current = targetAngle
        if (leftLeafPivotRef.current) {
          leftLeafPivotRef.current.rotation.y = -targetAngle
        }
        if (rightLeafPivotRef.current) {
          rightLeafPivotRef.current.rotation.y = targetAngle
        }
      }
      return
    }

    const step = Math.min(1, delta * 9)
    currentAngleRef.current += diff * step
    if (leftLeafPivotRef.current) {
      leftLeafPivotRef.current.rotation.y = -currentAngleRef.current
    }
    if (rightLeafPivotRef.current) {
      rightLeafPivotRef.current.rotation.y = currentAngleRef.current
    }
    invalidate()
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta >= 5 || !isClickable || !onOpenDoorIntent) {
      return
    }
    onOpenDoorIntent({
      type: 'OPEN_DOOR_INTENT',
      doorId,
      zones: [fromZone.zoneId, toZone.zoneId],
      currentState: state,
    })
  }

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (isClickable) {
      setHovered(true)
    }
  }

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (hovered) {
      setHovered(false)
    }
  }

  return (
    <group
      name={`door-marker-${doorId}`}
      position={placement.position}
      rotation={[0, placement.rotationY, 0]}
      scale={[scale, scale, scale]}
    >
      {/* Soleira apoiada em Y = 0 */}
      <mesh
        geometry={pool.geometries.doorThreshold}
        material={frameMaterial}
        position={[0, 0.02, 0]}
        receiveShadow
      />

      {/* Batentes laterais e verga */}
      <mesh
        geometry={pool.geometries.doorPost}
        material={frameMaterial}
        position={[-0.51, 0.46, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.doorPost}
        material={frameMaterial}
        position={[0.51, 0.46, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.doorLintel}
        material={frameMaterial}
        position={[0, 0.96, 0]}
        castShadow
      />

      {/* Folha esquerda (dobradiça em X = -0.45) */}
      <group ref={leftLeafPivotRef} position={[-0.45, 0.44, 0]}>
        <mesh
          geometry={pool.geometries.doorLeaf}
          material={leafMaterial}
          position={[0.225, 0, 0]}
          castShadow
          receiveShadow
        />
      </group>

      {/* Folha direita (dobradiça em X = +0.45) */}
      <group ref={rightLeafPivotRef} position={[0.45, 0.44, 0]}>
        <mesh
          geometry={pool.geometries.doorLeaf}
          material={leafMaterial}
          position={[-0.225, 0, 0]}
          castShadow
          receiveShadow
        />
      </group>

      {/* Indicador geométrico e simbólico no centro da porta */}
      {state === 'closed' && (
        <mesh
          geometry={pool.geometries.doorHardware}
          material={accentMaterial}
          position={[0, 0.48, 0]}
          castShadow
        />
      )}

      {state === 'locked' && (
        <group position={[0, 0.5, 0]}>
          <mesh
            geometry={pool.geometries.doorPadlockBody}
            material={accentMaterial}
            castShadow
          />
          <mesh
            geometry={pool.geometries.doorPadlockShackle}
            material={accentMaterial}
            position={[0, 0.09, 0]}
          />
        </group>
      )}

      {state === 'open' && (
        <mesh
          geometry={pool.geometries.doorHardware}
          material={accentMaterial}
          position={[0, 0.99, 0]}
        />
      )}

      {/* Hitbox clicável para emitir intenção de abertura */}
      <mesh
        geometry={pool.geometries.doorHitbox}
        material={pool.hitboxMaterial}
        position={[0, 0.52, 0]}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />

      {showSymbolBadge && (
        <Html position={[0, 1.24, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
          <div
            aria-label={visual.label}
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'rgba(20, 15, 12, 0.88)',
              border: `1px solid ${visual.accentColor}`,
              color: '#f5ead6',
              fontSize: '11px',
              fontWeight: 700,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
            }}
          >
            {visual.symbolGlyph} {visual.label}
          </div>
        </Html>
      )}
    </group>
  )
}
