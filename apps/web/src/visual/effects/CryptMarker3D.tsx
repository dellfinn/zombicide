import { Html } from '../HtmlOverlay'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as THREE from 'three'
import { getCryptPieceAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import { ObjectiveSealAura } from './ObjectiveSealAura'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { DEFAULT_TILE_SIZE, FLAT_TOKEN_BASE_Y, type MarkerSlot, type ZoneWorldBounds } from './types'

export type CryptColor = 'yellow' | 'violet'

export const CRYPT_LEFT_LEAF_OPEN_RAD = -1.9
export const CRYPT_RIGHT_LEAF_OPEN_RAD = 1.9

export interface CryptMarker3DProps {
  readonly cryptId: string
  readonly zone: ZoneWorldBounds
  readonly color: CryptColor
  readonly isOpen: boolean
  readonly tileSize?: number
  readonly slot?: MarkerSlot
  readonly showLabel?: boolean
  readonly onInteractCrypt?: (cryptId: string, zoneId: string) => void
}

/**
 * Entrada de cripta 3D (amarela ou violeta) usando `previews/pecas/cripta-*-fechada.glb`
 * com animação simultânea das duas folhas (`Alcapao_E` → -1.9 rad, `Alcapao_D` → +1.9 rad),
 * acompanhada do anel rúnico translúcido (`objective-seal-ring-only.svg`) sob o alçapão,
 * preservando o estado aberto em reconexões sem reproduzir novamente a abertura já concluída.
 */
export function CryptMarker3D({
  cryptId,
  zone,
  color,
  isOpen,
  tileSize = DEFAULT_TILE_SIZE,
  slot = 'southwest',
  showLabel = false,
  onInteractCrypt,
}: CryptMarker3DProps) {
  const pool = useEffectsResourcePool()
  const invalidate = useThree((store) => store.invalidate)
  const [hovered, setHovered] = useState(false)

  // Inicia já no ângulo final caso reconecte com a cripta aberta (sem re-animar abertura passada)
  const progressRef = useRef<number>(isOpen ? 1 : 0)
  const targetRef = useRef<number>(isOpen ? 1 : 0)
  const leftLeafRef = useRef<THREE.Object3D | null>(null)
  const rightLeafRef = useRef<THREE.Object3D | null>(null)

  const pieceAsset = useMemo(() => getCryptPieceAsset(color, false), [color])
  const position = useMemo(
    () => computeMarkerOffset(zone, slot, { elevationY: FLAT_TOKEN_BASE_Y }),
    [zone, slot],
  )

  useEffect(() => {
    targetRef.current = isOpen ? 1 : 0
    invalidate()
  }, [isOpen, invalidate])

  const accentColor = color === 'violet' ? '#c084fc' : '#f5b942'
  const sealKind = color === 'violet' ? 'vault_violet' : 'vault_yellow'

  const fallbackMat = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: accentColor,
        emissive: hovered ? accentColor : '#000000',
        emissiveIntensity: hovered ? 0.35 : 0,
        roughness: 0.65,
        metalness: 0.3,
      }),
    [pool, accentColor, hovered],
  )

  const handleSceneReady = useCallback((scene: THREE.Object3D) => {
    const left = scene.getObjectByName('Alcapao_E') ?? null
    const right = scene.getObjectByName('Alcapao_D') ?? null
    leftLeafRef.current = left
    rightLeafRef.current = right
    const p = progressRef.current
    if (left) left.rotation.y = p * CRYPT_LEFT_LEAF_OPEN_RAD
    if (right) right.rotation.y = p * CRYPT_RIGHT_LEAF_OPEN_RAD
  }, [])

  const handleFrameUpdate = useCallback((_scene: THREE.Object3D, delta: number) => {
    const diff = targetRef.current - progressRef.current
    if (Math.abs(diff) < 0.004) {
      if (progressRef.current !== targetRef.current) {
        progressRef.current = targetRef.current
        if (leftLeafRef.current) {
          leftLeafRef.current.rotation.y = progressRef.current * CRYPT_LEFT_LEAF_OPEN_RAD
        }
        if (rightLeafRef.current) {
          rightLeafRef.current.rotation.y = progressRef.current * CRYPT_RIGHT_LEAF_OPEN_RAD
        }
      }
      return false
    }
    progressRef.current += diff * Math.min(1, delta * 8)
    if (leftLeafRef.current) {
      leftLeafRef.current.rotation.y = progressRef.current * CRYPT_LEFT_LEAF_OPEN_RAD
    }
    if (rightLeafRef.current) {
      rightLeafRef.current.rotation.y = progressRef.current * CRYPT_RIGHT_LEAF_OPEN_RAD
    }
    return true
  }, [])

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < 5 && onInteractCrypt) {
      onInteractCrypt(cryptId, zone.zoneId)
    }
  }

  const fallback = (
    <mesh
      geometry={pool.geometries.spawnBase}
      material={fallbackMat}
      position={[0, 0.03, 0]}
      receiveShadow
    />
  )

  return (
    <group
      name={`crypt-marker-${cryptId}`}
      position={position}
      onClick={onInteractCrypt ? handleClick : undefined}
      onPointerOver={(e) => {
        e.stopPropagation()
        if (onInteractCrypt) setHovered(true)
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        if (hovered) setHovered(false)
      }}
    >
      {/* Anel rúnico translúcido sob o alçapão da cripta (amarelo ou violeta) */}
      <group position={[0, -FLAT_TOKEN_BASE_Y, 0]}>
        <ObjectiveSealAura
          kind={sealKind}
          active
          highlighted={hovered || isOpen}
          tileSize={tileSize}
          zoneBounds={{ width: zone.width, depth: zone.depth }}
          diameterScale={1.08}
          enablePointLight
        />
      </group>

      <GltfPieceModel
        previewPath={pieceAsset.path}
        scale={pieceAsset.scale}
        yOffset={pieceAsset.yOffset}
        onSceneReady={handleSceneReady}
        onFrameUpdate={handleFrameUpdate}
        fallback={fallback}
      />

      {showLabel && (
        <Html position={[0, 0.45, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'rgba(18, 13, 20, 0.9)',
              border: `1px solid ${accentColor}`,
              color: '#f7ecda',
              fontSize: '11px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            Cripta {color === 'violet' ? 'Violeta' : 'Amarela'} ({isOpen ? 'Aberta' : 'Fechada'})
          </div>
        </Html>
      )}
    </group>
  )
}
