import { PortalAura } from './PortalAura'
import { Html } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { getNecromancerPortalAsset, getSpawnPieceAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getSpawnZoneVisualState } from './stateMapping'
import { FLAT_TOKEN_BASE_Y, type SpawnZoneMarker3DProps } from './types'

export interface SpawnZoneMarker3DExtendedProps extends SpawnZoneMarker3DProps {
  readonly color?: 'red' | 'blue' | 'green'
  readonly matchSeed?: string
}

export function SpawnZoneMarker3D({
  id,
  zone,
  active,
  variant = 'standard',
  color = 'red',
  matchSeed = 'vigilia',
  slot = 'northwest',
  offsetOptions,
  label,
  showLabel = false,
  onSelect,
}: SpawnZoneMarker3DExtendedProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)

  const visual = useMemo(() => getSpawnZoneVisualState(active, variant), [active, variant])
  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? FLAT_TOKEN_BASE_Y,
      }),
    [zone, slot, offsetOptions],
  )

  const pieceAsset = useMemo(
    () =>
      variant === 'necromancer'
        ? getNecromancerPortalAsset(id ?? zone.zoneId, matchSeed)
        : getSpawnPieceAsset(color),
    [variant, id, zone.zoneId, matchSeed, color],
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
  }, [active, variant, color, invalidate])

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onSelect) {
      onSelect(zone.zoneId)
    }
  }

  const proceduralFallback = (
    <group>
      <mesh
        geometry={pool.geometries.spawnBase}
        material={baseMaterial}
        position={[0, 0.03, 0]}
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.spawnOuterRing}
        material={runeMaterial}
        position={[0, 0.072, 0]}
        rotation={[Math.PI / 2, 0, 0]}
      />
    </group>
  )

  return (
    <group
      name={`spawn-zone-${id ?? zone.zoneId}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      <GltfPieceModel
        previewPath={pieceAsset.path}
        scale={active ? pieceAsset.scale : pieceAsset.scale * 0.88}
        yOffset={pieceAsset.yOffset}
        fallback={proceduralFallback}
      />

      {active && <PortalAura purple={variant === 'necromancer'} />}
      {showLabel && (
        <Html position={[0, 0.42, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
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
