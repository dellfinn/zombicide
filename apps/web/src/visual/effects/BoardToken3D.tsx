import { Html } from '@react-three/drei'
import { useMemo } from 'react'
import { getPieceAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import { computeMarkerOffset } from './positioning'
import { getOrCreateStandardMaterial, useEffectsResourcePool } from './resources'
import { FLAT_TOKEN_BASE_Y, type MarkerSlot, type ZoneWorldBounds } from './types'

export type BoardTokenKind =
  | 'primeiro-jogador'
  | 'acao-gratis'
  | 'apodrecido'
  | 'bilis-derramada'
  | 'barulho'

const TOKEN_LABELS: Readonly<Record<BoardTokenKind, string>> = {
  'primeiro-jogador': 'Primeiro Jogador',
  'acao-gratis': 'Ação Grátis',
  apodrecido: 'Apodrecido',
  'bilis-derramada': 'Bílis Derramada',
  barulho: 'Barulho',
}

const TOKEN_COLORS: Readonly<Record<BoardTokenKind, string>> = {
  'primeiro-jogador': '#e0b341',
  'acao-gratis': '#4cc990',
  apodrecido: '#7a8a3e',
  'bilis-derramada': '#4fa832',
  barulho: '#e87a38',
}

export interface BoardToken3DProps {
  readonly id: string
  readonly kind: BoardTokenKind
  readonly zone: ZoneWorldBounds
  readonly slot?: MarkerSlot
  readonly showLabel?: boolean
  readonly labelOverride?: string
  readonly active?: boolean
}

/**
 * Marcadores 3D de tabuleiro usando os GLBs oficiais em `previews/pecas/`:
 * `primeiro-jogador.glb`, `acao-gratis.glb`, `apodrecido.glb`, `bilis-derramada.glb`
 * e disco procedural para fichas de `barulho`.
 */
export function BoardToken3D({
  id,
  kind,
  zone,
  slot = 'east',
  showLabel = false,
  labelOverride,
  active = true,
}: BoardToken3DProps) {
  const pool = useEffectsResourcePool()
  const asset = useMemo(
    () => (kind === 'barulho' ? null : getPieceAsset(kind)),
    [kind],
  )
  const position = useMemo(
    () => computeMarkerOffset(zone, slot, { elevationY: FLAT_TOKEN_BASE_Y }),
    [zone, slot],
  )

  const fallbackMat = useMemo(
    () =>
      getOrCreateStandardMaterial(pool, {
        color: TOKEN_COLORS[kind],
        roughness: 0.6,
        metalness: 0.35,
      }),
    [pool, kind],
  )

  if (!active || (kind !== 'barulho' && !asset)) {
    return null
  }

  return (
    <group name={`board-token-${kind}-${id}`} position={position}>
      {asset ? (
        <GltfPieceModel
          previewPath={asset.path}
          scale={asset.scale}
          yOffset={asset.yOffset}
          fallback={
            <mesh
              geometry={pool.geometries.noiseDisc}
              material={fallbackMat}
              position={[0, 0.035, 0]}
              castShadow
              receiveShadow
            />
          }
        />
      ) : (
        <mesh
          geometry={pool.geometries.noiseDisc}
          material={fallbackMat}
          position={[0, 0.035, 0]}
          castShadow
          receiveShadow
        />
      )}

      {showLabel && (
        <Html position={[0, 0.36, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              background: 'rgba(18, 15, 12, 0.9)',
              border: `1px solid ${TOKEN_COLORS[kind]}`,
              color: '#f8edd8',
              fontSize: '10px',
              fontWeight: 700,
              whiteSpace: 'nowrap',
            }}
          >
            {labelOverride ?? TOKEN_LABELS[kind]}
          </div>
        </Html>
      )}
    </group>
  )
}
