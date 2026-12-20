import { Html } from '../HtmlOverlay'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { getEnvironmentAsset, getPieceAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import { ObjectiveSealAura } from './ObjectiveSealAura'
import type { ObjectiveSealKind } from './objectiveSealConfig'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { getBeaconVisualState } from './stateMapping'
import { DEFAULT_TILE_SIZE, TABLETOP_SURFACE_Y, type ObjectiveBeacon3DProps } from './types'

export type ObjectiveKind = 'token' | 'black_book' | 'beacon'

export interface ObjectiveBeacon3DExtendedProps extends ObjectiveBeacon3DProps {
  readonly objectiveColor?: 'red' | 'blue' | 'green'
  readonly objectiveKind?: ObjectiveKind
  readonly tileSize?: number
}

const OBJECTIVE_RING_COLOR: Readonly<Record<'red' | 'blue' | 'green', string>> = {
  red: '#f06256',
  blue: '#4ea3ff',
  green: '#4ade80',
}

export function ObjectiveBeacon3D({
  id,
  zone,
  status,
  variant = 'beacon',
  objectiveColor = 'red',
  objectiveKind,
  tileSize = DEFAULT_TILE_SIZE,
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
  const [hovered, setHovered] = useState(false)
  const flameRef = useRef<THREE.Group>(null)
  const bookRef = useRef<THREE.Group>(null)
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

  const resolvedKind: ObjectiveKind = useMemo(() => {
    if (objectiveKind) return objectiveKind
    if (id === 'q2-black-book') return 'black_book'
    return 'token'
  }, [objectiveKind, id])

  const visual = useMemo(() => getBeaconVisualState(status, variant), [status, variant])
  const displayLabel = label ?? visual.label
  const ringColor =
    variant === 'exit'
      ? '#f4c862'
      : resolvedKind === 'black_book'
        ? '#ff5240'
        : resolvedKind === 'beacon'
          ? '#f4c862'
          : OBJECTIVE_RING_COLOR[objectiveColor]

  const sealKind: ObjectiveSealKind | null = useMemo(() => {
    if (variant === 'cart') return null
    if (variant === 'exit') return 'exit'
    if (resolvedKind === 'black_book') return 'black_book'
    if (resolvedKind === 'beacon') return 'beacon'
    return objectiveColor
  }, [variant, resolvedKind, objectiveColor])

  const glbAsset = useMemo(() => {
    if (variant === 'cart') return getEnvironmentAsset('carroca')
    if (variant === 'exit') return undefined
    if (resolvedKind === 'black_book') return getPieceAsset('objetivo-livro-negro')
    if (resolvedKind === 'beacon') return getPieceAsset('farol-vigilia')
    // Tokens coletáveis padrão (red/blue/green) usam exclusivamente o selo rúnico SVG no piso
    return undefined
  }, [variant, resolvedKind])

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

  const bookCoverMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: '#2d201c',
        emissive: '#3d0e0a',
        emissiveIntensity: hovered ? 0.55 : 0.25,
        roughness: 0.72,
        metalness: 0.2,
      }),
    [pool, hovered],
  )

  const bookClaspMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: '#7a7270',
        emissive: '#ff5240',
        emissiveIntensity: hovered ? 0.45 : 0.18,
        roughness: 0.38,
        metalness: 0.75,
      }),
    [pool, hovered],
  )

  const bookPagesMaterial = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: '#c9b896',
        roughness: 0.88,
        metalness: 0.05,
      }),
    [pool],
  )

  useEffect(() => {
    invalidate()
  }, [status, variant, objectiveColor, resolvedKind, enablePointLight, hovered, invalidate])

  const shouldAnimateFlame =
    animate && resolvedKind === 'beacon' && variant === 'beacon' && visual.hasFlame && visual.pulseSpeed > 0
  const shouldAnimateBook = animate && resolvedKind === 'black_book' && variant === 'beacon'

  useFrame((_, delta) => {
    if (!shouldAnimateFlame && !shouldAnimateBook) {
      return
    }
    phaseRef.current += delta * (shouldAnimateFlame ? visual.pulseSpeed : 1.6)
    if (shouldAnimateFlame) {
      const pulse = 1 + Math.sin(phaseRef.current) * 0.09
      if (flameRef.current) {
        flameRef.current.scale.set(pulse, 1 + Math.cos(phaseRef.current * 1.4) * 0.12, pulse)
        flameRef.current.rotation.y += delta * 0.9
      }
      if (lightRef.current && enablePointLight) {
        lightRef.current.intensity =
          visual.lightIntensity * (0.9 + Math.sin(phaseRef.current * 1.3) * 0.12)
      }
    }
    if (shouldAnimateBook && bookRef.current) {
      bookRef.current.position.y = 0.26 + Math.sin(phaseRef.current) * 0.045
      bookRef.current.rotation.y += delta * 0.35
    }
    invalidate()
  })

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onSelect) {
      onSelect(id, zone.zoneId)
    }
  }

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (onSelect) {
      setHovered(true)
    }
  }

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (hovered) {
      setHovered(false)
    }
  }

  const proceduralBeaconFallback = (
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

  const proceduralBlackBookFallback = (
    <group ref={bookRef} position={[0, 0.26, 0]} rotation={[0.16, 0.45, -0.08]}>
      {/* Capa principal do grimório */}
      <mesh material={bookCoverMaterial} castShadow receiveShadow>
        <boxGeometry args={[0.38, 0.09, 0.48]} />
      </mesh>
      {/* Bloco de páginas envelhecidas */}
      <mesh material={bookPagesMaterial} position={[0.02, 0, 0]}>
        <boxGeometry args={[0.35, 0.068, 0.44]} />
      </mesh>
      {/* Fechos metálicos forjados */}
      <mesh material={bookClaspMaterial} position={[0.18, 0, -0.13]} castShadow>
        <boxGeometry args={[0.06, 0.105, 0.07]} />
      </mesh>
      <mesh material={bookClaspMaterial} position={[0.18, 0, 0.13]} castShadow>
        <boxGeometry args={[0.06, 0.105, 0.07]} />
      </mesh>
      {/* Lombada reforçada */}
      <mesh material={bookClaspMaterial} position={[-0.19, 0, 0]} castShadow>
        <boxGeometry args={[0.04, 0.105, 0.5]} />
      </mesh>
    </group>
  )

  const highlighted = hovered || status === 'lit' || status === 'completed'
  const sealActive = resolvedKind === 'beacon' ? status !== 'unlit' || hovered : true
  const showBeaconFlame = resolvedKind === 'beacon' && variant === 'beacon' && visual.hasFlame

  return (
    <group
      name={`objective-${variant}-${id}`}
      position={position}
      onClick={onSelect ? handleClick : undefined}
    >
      {/* Selo rúnico SVG no piso (substitui disco vermelho plano, anel genérico e letreiro EXIT>) */}
      {sealKind && (
        <ObjectiveSealAura
          kind={sealKind}
          active={sealActive}
          highlighted={highlighted}
          tileSize={tileSize}
          zoneBounds={{ width: zone.width, depth: zone.depth }}
          enablePointLight={enablePointLight && !showBeaconFlame}
          animate={animate}
        />
      )}

      {/* Prop 3D apenas para variantes com modelo físico (Livro Negro, Farol, Carroça) */}
      {glbAsset && (
        <GltfPieceModel
          previewPath={glbAsset.path}
          scale={glbAsset.scale}
          yOffset={glbAsset.yOffset}
          fallback={
            resolvedKind === 'black_book'
              ? proceduralBlackBookFallback
              : proceduralBeaconFallback
          }
        />
      )}

      {/* Hitbox clicável generosa para coletar/selecionar objetivos com facilidade */}
      {onSelect && (
        <mesh
          position={[0, 0.28, 0]}
          material={pool.hitboxMaterial}
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <cylinderGeometry args={[0.64, 0.64, 0.64, 16]} />
        </mesh>
      )}

      {showBeaconFlame && (
        <group ref={flameRef} position={[0, 0.48, 0]}>
          <mesh geometry={pool.geometries.beaconFlame} material={flameMaterial} />
          <mesh
            geometry={pool.geometries.beaconInnerFlame}
            material={flameMaterial}
            position={[0, 0.1, 0]}
          />
        </group>
      )}

      {enablePointLight && showBeaconFlame && visual.lightIntensity > 0 && (
        <pointLight
          ref={lightRef}
          position={[0, 0.95, 0]}
          color={visual.lightColor}
          intensity={visual.lightIntensity}
          distance={visual.lightDistance}
          decay={2}
        />
      )}

      {(showLabel || hovered) && (
        <Html position={[0, 1.22, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              background: 'rgba(20, 15, 11, 0.92)',
              border: `1px solid ${ringColor}`,
              color: '#f7ebd5',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
            }}
          >
            {displayLabel}
          </div>
        </Html>
      )}
    </group>
  )
}
