import { useEffect, useMemo, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { BoardLighting } from './BoardLighting'
import { BoardTile } from './BoardTile'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  tileCoordToWorldCenter,
} from './coordinates'
import type {
  BoardFloorPlan,
  FloorRenderMode,
  FloorTextureManifest,
} from './floor/types'
import { ModularFloorRenderer } from './modular/ModularFloorRenderer'
import type { ModularTextureStateEvent } from './modular/contractTypes'
import { createPlaceholderTextureStore } from './placeholderTextures'
import type { BoardTextureCache } from './textureCache'
import { createThreeBoardTextureCache } from './threeTextureLoader'
import type {
  BoardBounds,
  BoardLightingConfig,
  BoardTileData,
  BoardTileInteractionEvent,
  BoardTileLoadingChangeEvent,
} from './types'

export interface BoardRendererProps {
  readonly tiles: readonly BoardTileData[]
  readonly tileSize?: number
  readonly tileThickness?: number
  /**
   * Modo de renderização do piso:
   * - `'reference-scan'` (padrão quando `floorPlan` é omitido): renderiza as texturas oficiais digitalizadas via `BoardTile`.
   * - `'modular-pbr'` (padrão quando `floorPlan` é fornecido): renderiza o piso PBR em 3 camadas via `ModularFloorRenderer`.
   */
  readonly renderMode?: FloorRenderMode
  /** Plano determinístico de piso produzido por `resolveBoardFloorPlan`. */
  readonly floorPlan?: BoardFloorPlan
  /** Manifesto PBR opcional (por padrão usa o catálogo público em `/textures/floor/manifest.json`). */
  readonly floorManifest?: FloorTextureManifest
  /** Cache compartilhado opcional; se omitido, o BoardRenderer cria e descarta um cache próprio. */
  readonly textureCache?: BoardTextureCache<THREE.Texture>
  /** Iluminação medieval configurável; passe `false` para controlar iluminação externamente. */
  readonly lighting?: BoardLightingConfig | false
  /** Exibe uma moldura medieval sob as peças (estritamente em Y <= -0.02, sem invadir Y = 0). */
  readonly showTableFrame?: boolean
  readonly receiveShadow?: boolean
  readonly castShadow?: boolean
  readonly onBoundsChange?: (bounds: BoardBounds) => void
  readonly onTileClick?: (event: BoardTileInteractionEvent) => void
  readonly onTileHover?: (event: BoardTileInteractionEvent | null) => void
  readonly onTileLoadingStateChange?: (event: BoardTileLoadingChangeEvent) => void
  readonly onModularTextureStateChange?: (event: ModularTextureStateEvent) => void
  /** Permite montar overlays de navegação, miniaturas e efeitos no mesmo espaço do tabuleiro. */
  readonly children?: ReactNode
}

const FRAME_MARGIN = 0.07
const FRAME_THICKNESS = 0.22

/**
 * Renderizador tridimensional modular do tabuleiro em React Three Fiber.
 * - Centraliza qualquer dimensão (1×2, 2×2, 2×3, 3×3, ...) em (0, 0, 0) com topo em Y = 0.
 * - Suporta modo duplo: `'reference-scan'` (padrão retrocompatível) e `'modular-pbr'` (3 camadas PBR).
 * - Gerencia cache de texturas e descarte (`dispose`) ao desmontar ou trocar configuração.
 * - Aceita `children` para composição direta com os demais agentes no mesmo `<Canvas>`.
 */
export function BoardRenderer({
  tiles,
  tileSize = DEFAULT_TILE_SIZE,
  tileThickness = DEFAULT_TILE_THICKNESS,
  renderMode,
  floorPlan,
  floorManifest,
  textureCache: externalTextureCache,
  lighting,
  showTableFrame = false,
  receiveShadow = true,
  castShadow = true,
  onBoundsChange,
  onTileClick,
  onTileHover,
  onTileLoadingStateChange,
  onModularTextureStateChange,
  children,
}: BoardRendererProps) {
  const invalidate = useThree(state => state.invalidate)

  const effectiveRenderMode: FloorRenderMode =
    renderMode ?? (floorPlan ? 'modular-pbr' : 'reference-scan')
  const useModularFloor =
    effectiveRenderMode === 'modular-pbr' && floorPlan !== undefined

  const ownsTextureCache = externalTextureCache === undefined
  const textureCache = useMemo(
    () => externalTextureCache ?? createThreeBoardTextureCache(),
    [externalTextureCache],
  )

  const placeholderStore = useMemo(() => createPlaceholderTextureStore(), [])

  const sharedResources = useMemo(() => {
    const unitPlane = new THREE.PlaneGeometry(1, 1)
    const unitBox = new THREE.BoxGeometry(1, 1, 1)
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: '#2b2019',
      roughness: 0.9,
      metalness: 0.08,
    })
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: '#332319',
      roughness: 0.82,
      metalness: 0.18,
    })
    const trimMaterial = new THREE.MeshStandardMaterial({
      color: '#b88d48',
      roughness: 0.36,
      metalness: 0.72,
      emissive: '#3b290d',
      emissiveIntensity: 0.45,
    })
    return {
      unitPlane,
      unitBox,
      bodyMaterial,
      frameMaterial,
      trimMaterial,
    }
  }, [])

  // Dispose de geometrias, materiais e placeholders ao desmontar
  useEffect(() => {
    return () => {
      sharedResources.unitPlane.dispose()
      sharedResources.unitBox.dispose()
      sharedResources.bodyMaterial.dispose()
      sharedResources.frameMaterial.dispose()
      sharedResources.trimMaterial.dispose()
      placeholderStore.disposeAll()
      if (ownsTextureCache) {
        textureCache.disposeAll()
      }
    }
  }, [sharedResources, placeholderStore, ownsTextureCache, textureCache])

  const metrics = useMemo(
    () => computeBoardGridMetrics(tiles, tileSize, tileThickness),
    [tiles, tileSize, tileThickness],
  )

  const bounds = useMemo<BoardBounds>(
    () => ({
      minX: metrics.minX,
      maxX: metrics.maxX,
      minZ: metrics.minZ,
      maxZ: metrics.maxZ,
      width: metrics.width,
      depth: metrics.depth,
      center: metrics.center,
      cols: metrics.cols,
      rows: metrics.rows,
      tileSize: metrics.tileSize,
      tileThickness: metrics.tileThickness,
    }),
    [metrics],
  )

  useEffect(() => {
    onBoundsChange?.(bounds)
    invalidate()
  }, [bounds, onBoundsChange, invalidate])

  // Ao trocar a configuração do tabuleiro ou alternar para PBR modular, descarta texturas de scan não ativas
  useEffect(() => {
    const activeRefs = useModularFloor ? [] : tiles.map(tile => tile.textureRef)
    textureCache.syncActiveRefs(activeRefs)
    invalidate()
  }, [tiles, textureCache, useModularFloor, invalidate])

  const positionedTiles = useMemo(
    () =>
      tiles.map(tile => ({
        tile,
        worldCenter: tileCoordToWorldCenter(tile.coord, metrics),
      })),
    [tiles, metrics],
  )

  const frameWidth = bounds.width + FRAME_MARGIN * 2
  const frameDepth = bounds.depth + FRAME_MARGIN * 2

  return (
    <group name="board-renderer-root">
      {lighting !== false ? (
        <BoardLighting bounds={bounds} config={lighting} />
      ) : null}

      {showTableFrame && tiles.length > 0 ? (
        <group name="board-table-frame">
          {/* Base de mesa abaixo da espessura física das peças */}
          <mesh
            geometry={sharedResources.unitBox}
            material={sharedResources.frameMaterial}
            position={[0, -tileThickness - FRAME_THICKNESS / 2, 0]}
            scale={[frameWidth, FRAME_THICKNESS, frameDepth]}
            receiveShadow={receiveShadow}
          />
          {/* Filete metálico discreto nas bordas (reduzido >80%, estritamente em Y <= -0.02) */}
          <mesh
            geometry={sharedResources.unitBox}
            material={sharedResources.trimMaterial}
            position={[0, -tileThickness * 0.55, 0]}
            scale={[frameWidth + 0.02, 0.03, frameDepth + 0.02]}
            receiveShadow={receiveShadow}
          />
        </group>
      ) : null}

      {useModularFloor ? (
        <ModularFloorRenderer
          plan={floorPlan}
          tiles={tiles}
          manifest={floorManifest}
          tileSize={tileSize}
          tileThickness={tileThickness}
          receiveShadow={receiveShadow}
          castShadow={castShadow}
          onTextureStateChange={onModularTextureStateChange}
        />
      ) : (
        <group name="board-tiles">
          {positionedTiles.map(({ tile, worldCenter }) => (
            <BoardTile
              key={tile.id}
              tile={tile}
              worldCenter={worldCenter}
              tileSize={tileSize}
              tileThickness={tileThickness}
              textureCache={textureCache}
              placeholderStore={placeholderStore}
              sharedUnitPlane={sharedResources.unitPlane}
              sharedUnitBox={sharedResources.unitBox}
              sharedBodyMaterial={sharedResources.bodyMaterial}
              receiveShadow={receiveShadow}
              castShadow={castShadow}
              onTileClick={onTileClick}
              onTileHover={onTileHover}
              onLoadingStateChange={onTileLoadingStateChange}
            />
          ))}
        </group>
      )}

      {children ? <group name="board-children">{children}</group> : null}
    </group>
  )
}
