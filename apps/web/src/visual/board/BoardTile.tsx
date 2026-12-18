import { useEffect, useMemo, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeTextureSurfaceLayout,
  quarterTurnToRadians,
  resolveTileSize,
} from './coordinates'
import type { PlaceholderTextureStore } from './placeholderTextures'
import type { BoardTextureCache } from './textureCache'
import type {
  BoardTileData,
  BoardTileInteractionEvent,
  BoardTileLoadingChangeEvent,
  TextureCacheEntry,
  TileTextureLoadingState,
  WorldVec3,
} from './types'

export interface BoardTileProps {
  readonly tile: BoardTileData
  readonly worldCenter: WorldVec3
  readonly tileSize?: number
  readonly tileThickness?: number
  readonly textureCache: BoardTextureCache<THREE.Texture>
  readonly placeholderStore: PlaceholderTextureStore
  readonly sharedUnitPlane: THREE.PlaneGeometry
  readonly sharedUnitBox: THREE.BoxGeometry
  readonly sharedBodyMaterial: THREE.MeshStandardMaterial
  readonly receiveShadow?: boolean
  readonly castShadow?: boolean
  readonly onTileClick?: (event: BoardTileInteractionEvent) => void
  readonly onTileHover?: (event: BoardTileInteractionEvent | null) => void
  readonly onLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void
}

const BODY_TOP_CLEARANCE = 0.002
const GAP_LAYER_Y = -0.001

/**
 * Renderiza uma peça modular do tabuleiro 3D.
 * - Topo da superfície exatamente em `Y = 0` e espessura física em `Y ∈ [-tileThickness, 0]`.
 * - Rotação horária (`0 | 90 | 180 | 270`) em torno de Y via `quarterTurnToRadians`.
 * - Preserva proporções originais de imagens parciais sem esticar nem inventar áreas ausentes.
 */
export function BoardTile({
  tile,
  worldCenter,
  tileSize = DEFAULT_TILE_SIZE,
  tileThickness = DEFAULT_TILE_THICKNESS,
  textureCache,
  placeholderStore,
  sharedUnitPlane,
  sharedUnitBox,
  sharedBodyMaterial,
  receiveShadow = true,
  castShadow = true,
  onTileClick,
  onTileHover,
  onLoadingStateChange,
}: BoardTileProps) {
  const invalidate = useThree(state => state.invalidate)
  const resolvedSize = resolveTileSize(tile, tileSize)
  const rotationY = quarterTurnToRadians(tile.orientation)
  const faceLabel = tile.label ?? tile.face

  const [entry, setEntry] = useState<TextureCacheEntry<THREE.Texture>>(() => {
    const existing = textureCache.get(tile.textureRef)
    if (existing) return existing
    return {
      ref: tile.textureRef ?? '',
      state: tile.textureRef ? 'idle' : 'missing',
      asset: null,
      error: null,
      refCount: 0,
    }
  })

  useEffect(() => {
    const acquired = textureCache.acquire(tile.textureRef)
    setEntry(acquired)
    invalidate()

    const unsubscribe = textureCache.subscribe(updated => {
      if (tile.textureRef !== null && updated.ref === tile.textureRef.trim()) {
        setEntry(updated)
        invalidate()
      }
    })

    return () => {
      unsubscribe()
      textureCache.release(tile.textureRef)
    }
  }, [textureCache, tile.textureRef, invalidate])

  const effectiveState: TileTextureLoadingState =
    tile.textureRef === null || tile.textureRef.trim() === ''
      ? 'missing'
      : entry.state

  useEffect(() => {
    onLoadingStateChange?.({
      tileId: tile.id,
      face: tile.face,
      textureRef: tile.textureRef,
      state: effectiveState,
      ...(entry.error ? { error: entry.error } : {}),
    })
  }, [
    onLoadingStateChange,
    tile.id,
    tile.face,
    tile.textureRef,
    effectiveState,
    entry.error,
  ])

  const surfaceLayout = useMemo(() => {
    if (effectiveState === 'loaded' && entry.asset) {
      return computeTextureSurfaceLayout(
        entry.asset.naturalWidth,
        entry.asset.naturalHeight,
        resolvedSize,
      )
    }
    return computeTextureSurfaceLayout(1, 1, resolvedSize)
  }, [effectiveState, entry.asset, resolvedSize])

  const loadedTexture = effectiveState === 'loaded' ? entry.asset?.texture ?? null : null

  const fallbackTexture = useMemo(() => {
    if (effectiveState === 'loaded') {
      return surfaceLayout.isPartial
        ? placeholderStore.getTexture('partial-gap', faceLabel)
        : null
    }
    const kind =
      effectiveState === 'error'
        ? 'error'
        : effectiveState === 'missing'
          ? 'missing'
          : 'loading'
    return placeholderStore.getTexture(kind, faceLabel)
  }, [effectiveState, surfaceLayout.isPartial, placeholderStore, faceLabel])

  const surfaceMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: loadedTexture ?? fallbackTexture,
      color: loadedTexture
        ? '#ffffff'
        : effectiveState === 'error'
          ? '#6b2824'
          : effectiveState === 'missing'
            ? '#3b2e22'
            : '#2c2824',
      roughness: 0.88,
      metalness: 0.04,
    })
    return mat
  }, [loadedTexture, fallbackTexture, effectiveState])

  const gapMaterial = useMemo(() => {
    if (!loadedTexture || !surfaceLayout.isPartial) return null
    return new THREE.MeshStandardMaterial({
      map: fallbackTexture,
      color: fallbackTexture ? '#ffffff' : '#211c18',
      roughness: 0.94,
      metalness: 0.02,
    })
  }, [loadedTexture, surfaceLayout.isPartial, fallbackTexture])

  useEffect(() => {
    return () => {
      surfaceMaterial.dispose()
    }
  }, [surfaceMaterial])

  useEffect(() => {
    return () => {
      gapMaterial?.dispose()
    }
  }, [gapMaterial])

  useEffect(() => {
    invalidate()
  }, [invalidate, surfaceMaterial, gapMaterial, worldCenter, rotationY])

  const bodyHeight = Math.max(0.01, tileThickness - BODY_TOP_CLEARANCE)
  const bodyCenterY = -(tileThickness + BODY_TOP_CLEARANCE) / 2

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!onTileClick || event.delta >= 5) return
    event.stopPropagation()
    onTileClick({
      tileId: tile.id,
      face: tile.face,
      coord: tile.coord,
      orientation: tile.orientation,
      worldPoint: [event.point.x, event.point.y, event.point.z],
    })
  }

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    if (!onTileHover) return
    event.stopPropagation()
    onTileHover({
      tileId: tile.id,
      face: tile.face,
      coord: tile.coord,
      orientation: tile.orientation,
      worldPoint: [event.point.x, event.point.y, event.point.z],
    })
  }

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    if (!onTileHover) return
    event.stopPropagation()
    onTileHover(null)
  }

  return (
    <group
      name={`board-tile-${tile.id}`}
      position={[worldCenter[0], 0, worldCenter[2]]}
      rotation={[0, rotationY, 0]}
    >
      {/* Corpo físico da peça: Y ∈ [-tileThickness, -BODY_TOP_CLEARANCE] */}
      <mesh
        geometry={sharedUnitBox}
        material={sharedBodyMaterial}
        position={[0, bodyCenterY, 0]}
        scale={[resolvedSize, bodyHeight, resolvedSize]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
      />

      {/* Camada de substrato para recortes parciais (faixa sem referência) */}
      {gapMaterial ? (
        <mesh
          geometry={sharedUnitPlane}
          material={gapMaterial}
          position={[0, GAP_LAYER_Y, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[resolvedSize, resolvedSize, 1]}
          receiveShadow={receiveShadow}
        />
      ) : null}

      {/* Superfície principal da face exatamente em Y = 0 */}
      <mesh
        geometry={sharedUnitPlane}
        material={surfaceMaterial}
        position={[surfaceLayout.offsetX, 0, surfaceLayout.offsetZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[surfaceLayout.width, surfaceLayout.depth, 1]}
        receiveShadow={receiveShadow}
        onClick={onTileClick ? handleClick : undefined}
        onPointerOver={onTileHover ? handlePointerOver : undefined}
        onPointerOut={onTileHover ? handlePointerOut : undefined}
      />
    </group>
  )
}
