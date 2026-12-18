import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getSpawnZoneVisualState } from './stateMapping'
import { FLAT_TOKEN_BASE_Y, type SpawnZoneMarker3DProps } from './types'

const SPIKE_ANGLES: readonly number[] = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]

export function SpawnZoneMarker3D({
  id,
  zone,
  active,
  variant = 'standard',
  slot = 'northwest',
  offsetOptions,
  label,
  animate = true,
  showLabel = false,
  onSelect,
}: SpawnZoneMarker3DProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)
  const runeGroupRef = useRef<THREE.Group>(null)
  const phaseRef = useRef<number>(0)

  const visual = useMemo(() => getSpawnZoneVisualState(active, variant), [active, variant])
  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? FLAT_TOKEN_BASE_Y,
      }),
    [zone, slot, offsetOptions],
  )

  const baseMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.baseColor,
        roughness: 0.82,
        metalness: 0.25,
        polygonOffset: true,
      }),
    [pool, visual.baseColor],
  )

  const runeMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.runeColor,
        emissive: visual.emissiveColor,
        emissiveIntensity: visual.emissiveIntensity,
        roughness: 0.35,
        metalness: 0.45,
      }),
    [pool, visual.runeColor, visual.emissiveColor, visual.emissiveIntensity],
  )

  useEffect(() => {
    invalidate()
  }, [active, variant, invalidate])

  useFrame((_, delta) => {
    if (!animate || !visual.active || visual.pulseSpeed <= 0) {
      return
    }
    phaseRef.current += delta * visual.pulseSpeed
    if (runeGroupRef.current) {
      const scalePulse = 1 + Math.sin(phaseRef.current) * 0.05
      runeGroupRef.current.scale.set(scalePulse, 1, scalePulse)
      runeGroupRef.current.rotation.y += delta * 0.35
    }
    invalidate()
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onSelect) {
      onSelect(zone.zoneId)
    }
  }

  return (
    <group
      name={`spawn-zone-${id ?? zone.zoneId}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      {/* Base octogonal apoiada em Y = FLAT_TOKEN_BASE_Y */}
      <mesh
        geometry={pool.geometries.spawnBase}
        material={baseMaterial}
        position={[0, 0.03, 0]}
        receiveShadow
      />

      {/* Selo rúnico e espinhos cardeais */}
      <group ref={runeGroupRef} position={[0, 0.072, 0]}>
        <mesh
          geometry={pool.geometries.spawnOuterRing}
          material={runeMaterial}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <mesh
          geometry={pool.geometries.spawnInnerRing}
          material={runeMaterial}
          rotation={[Math.PI / 2, 0, 0]}
        />
        {SPIKE_ANGLES.map((angle) => (
          <mesh
            key={angle}
            geometry={pool.geometries.spawnSpike}
            material={runeMaterial}
            position={[Math.cos(angle) * 0.42, 0.09, Math.sin(angle) * 0.42]}
            castShadow
          />
        ))}
      </group>

      {showLabel && (
        <Html position={[0, 0.42, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '2px 7px',
              borderRadius: '4px',
              background: 'rgba(24, 12, 14, 0.9)',
              border: `1px solid ${visual.runeColor}`,
              color: '#f6e7d8',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {label ?? visual.label}
          </div>
        </Html>
      )}
    </group>
  )
}
