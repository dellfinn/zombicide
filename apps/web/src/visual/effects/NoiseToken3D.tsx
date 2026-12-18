import { Html } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getNoiseTokenVisualState } from './stateMapping'
import { FLAT_TOKEN_BASE_Y, FLAT_TOKEN_HEIGHT, type NoiseToken3DProps } from './types'

export function NoiseToken3D({
  zone,
  count,
  slot = 'southeast',
  offsetOptions,
  showZero = false,
  showBadge = true,
  onSelect,
}: NoiseToken3DProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)

  const visual = useMemo(() => getNoiseTokenVisualState(count), [count])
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
        roughness: 0.72,
        metalness: 0.35,
        polygonOffset: true,
      }),
    [pool, visual.baseColor],
  )

  const ringMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.ringColor,
        emissive: visual.ringColor,
        emissiveIntensity: visual.emissiveIntensity,
        roughness: 0.38,
        metalness: 0.55,
      }),
    [pool, visual.ringColor, visual.emissiveIntensity],
  )

  const accentMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.accentColor,
        emissive: visual.accentColor,
        emissiveIntensity: visual.emissiveIntensity * 0.85,
        roughness: 0.35,
        metalness: 0.6,
      }),
    [pool, visual.accentColor, visual.emissiveIntensity],
  )

  useEffect(() => {
    invalidate()
  }, [visual.count, showZero, invalidate])

  if (!visual.visible && !showZero) {
    return null
  }

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onSelect) {
      onSelect(zone.zoneId)
    }
  }

  const halfHeight = FLAT_TOKEN_HEIGHT / 2

  return (
    <group
      name={`noise-token-${zone.zoneId}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      {/* Disco metálico apoiado em Y = FLAT_TOKEN_BASE_Y */}
      <mesh
        geometry={pool.geometries.noiseDisc}
        material={baseMaterial}
        position={[0, halfHeight, 0]}
        castShadow
        receiveShadow
      />

      {/* Ondas sonoras em relevo acima do disco */}
      <mesh
        geometry={pool.geometries.noiseWaveOuter}
        material={ringMaterial}
        position={[0, FLAT_TOKEN_HEIGHT + 0.012, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={pool.geometries.noiseWaveInner}
        material={accentMaterial}
        position={[0, FLAT_TOKEN_HEIGHT + 0.014, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
      <mesh
        geometry={pool.geometries.noiseCenterPip}
        material={accentMaterial}
        position={[0, halfHeight + 0.018, 0]}
      />

      {showBadge && (
        <Html position={[0, 0.32, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
          <div
            aria-label={`Ruído: ${visual.count}`}
            style={{
              minWidth: '22px',
              height: '22px',
              padding: '0 6px',
              borderRadius: '999px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(22, 16, 12, 0.92)',
              border: `1.5px solid ${visual.accentColor}`,
              color: '#fdf3de',
              fontSize: '11px',
              fontWeight: 800,
              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.5)',
            }}
          >
            {visual.badgeText}
          </div>
        </Html>
      )}
    </group>
  )
}
