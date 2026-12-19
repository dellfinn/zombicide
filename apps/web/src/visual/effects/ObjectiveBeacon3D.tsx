import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { getEnvironmentAsset, getObjectivePieceAsset, getPieceAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getBeaconVisualState } from './stateMapping'
import { TABLETOP_SURFACE_Y, type ObjectiveBeacon3DProps } from './types'

export interface ObjectiveBeacon3DExtendedProps extends ObjectiveBeacon3DProps {
  readonly objectiveColor?: 'red' | 'blue' | 'green'
}

export function ObjectiveBeacon3D({
  id,
  zone,
  status,
  variant = 'beacon',
  objectiveColor = 'red',
  slot = 'center',
  offsetOptions,
  label,
  enablePointLight = true,
  animate = true,
  showLabel = false,
  onSelect,
}: ObjectiveBeacon3DExtendedProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)
  const flameRef = useRef<THREE.Group>(null)
  const lightRef = useRef<THREE.PointLight>(null)
  const phaseRef = useRef<number>(0)

  const position = useMemo(
    () =>
      computeMarkerOffset(zone, slot, {
        ...offsetOptions,
        elevationY: offsetOptions?.elevationY ?? TABLETOP_SURFACE_Y,
      }),
    [zone, slot, offsetOptions],
  )

  const visual = useMemo(() => getBeaconVisualState(status, variant), [status, variant])
  const displayLabel = label ?? visual.label

  const glbAsset = useMemo(() => {
    if (variant === 'exit') return getPieceAsset('saida')
    if (variant === 'cart') return getEnvironmentAsset('carroca')
    return getObjectivePieceAsset(objectiveColor)
  }, [variant, objectiveColor])

  const baseMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.baseColor,
        roughness: 0.82,
        metalness: 0.14,
      }),
    [pool, visual.baseColor],
  )

  const metalMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.metalColor,
        emissive: visual.status === 'completed' ? visual.emissiveColor : '#000000',
        emissiveIntensity: visual.status === 'completed' ? 0.35 : 0,
        roughness: 0.4,
        metalness: 0.65,
      }),
    [pool, visual.metalColor, visual.status, visual.emissiveColor],
  )

  const flameMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: visual.flameColor,
        emissive: visual.emissiveColor,
        emissiveIntensity: visual.emissiveIntensity,
        roughness: 0.28,
        metalness: 0.08,
      }),
    [pool, visual.flameColor, visual.emissiveColor, visual.emissiveIntensity],
  )

  useEffect(() => {
    invalidate()
  }, [status, variant, enablePointLight, invalidate])

  useFrame((_, delta) => {
    if (!animate || !visual.hasFlame || visual.pulseSpeed <= 0) {
      return
    }
    phaseRef.current += delta * visual.pulseSpeed
    const pulse = 1 + Math.sin(phaseRef.current) * 0.09
    if (flameRef.current) {
      flameRef.current.scale.set(pulse, 1 + Math.cos(phaseRef.current * 1.4) * 0.12, pulse)
      flameRef.current.rotation.y += delta * 0.9
    }
    if (lightRef.current && enablePointLight) {
      lightRef.current.intensity = visual.lightIntensity * (0.9 + Math.sin(phaseRef.current * 1.3) * 0.12)
    }
    invalidate()
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onSelect) {
      onSelect(id, zone.zoneId)
    }
  }

  const proceduralFallback = (
    <group>
      <mesh
        geometry={pool.geometries.beaconPedestal}
        material={baseMaterial}
        position={[0, 0.12, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={pool.geometries.beaconBowl}
        material={metalMaterial}
        position={[0, 0.34, 0]}
        castShadow
      />
    </group>
  )

  return (
    <group
      name={`objective-${variant}-${id}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      {glbAsset ? (
        <GltfPieceModel
          previewPath={glbAsset.path}
          scale={glbAsset.scale}
          yOffset={glbAsset.yOffset}
          fallback={proceduralFallback}
        />
      ) : (
        proceduralFallback
      )}

      {visual.hasFlame && (
        <group ref={flameRef} position={[0, variant === 'exit' ? 0.85 : 0.45, 0]}>
          <mesh geometry={pool.geometries.beaconFlame} material={flameMaterial} />
          <mesh
            geometry={pool.geometries.beaconInnerFlame}
            material={flameMaterial}
            position={[0, 0.1, 0]}
          />
        </group>
      )}

      {enablePointLight && visual.lightIntensity > 0 && (
        <pointLight
          ref={lightRef}
          position={[0, 1.05, 0]}
          color={visual.lightColor}
          intensity={visual.lightIntensity}
          distance={visual.lightDistance}
          decay={2}
        />
      )}

      {showLabel && (
        <Html position={[0, 1.32, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '2px 7px',
              borderRadius: '4px',
              background: 'rgba(20, 15, 11, 0.88)',
              border: `1px solid ${visual.flameColor}`,
              color: '#f7ebd5',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {displayLabel}
          </div>
        </Html>
      )}
    </group>
  )
}
