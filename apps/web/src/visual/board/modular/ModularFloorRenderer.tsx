import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  computeBoardGridMetrics,
  resolveTileSize,
  tileCoordToWorldCenter,
} from '../coordinates'
import type {
  BoardFloorPlan,
  BoardTileData,
  FloorTextureManifest,
  ModularTextureStateEvent,
} from './contractTypes.ts'
import { EdgeTransitionLayer } from './EdgeTransitionLayer'
import { FloorDecalLayer } from './FloorDecalLayer'
import { InteriorWallLayer } from './InteriorWallLayer'
import { ModularZoneMesh } from './ModularZoneMesh'
import { RoadNetworkLayer } from './RoadNetworkLayer'
import { createThreePbrMaterialPool } from './pbrMaterialPool.ts'

export interface ModularFloorRendererProps {
  readonly plan: BoardFloorPlan
  readonly tiles: readonly BoardTileData[]
  readonly manifest?: FloorTextureManifest
  readonly tileSize?: number
  readonly tileThickness?: number
  readonly gridSize?: number
  readonly receiveShadow?: boolean
  readonly castShadow?: boolean
  readonly onTextureStateChange?: (event: ModularTextureStateEvent) => void
}

const BODY_TOP_CLEARANCE = 0.002
const DEFAULT_GRID_SIZE = 3

/**
 * Orquestrador 3D do piso modular PBR em 3 camadas:
 * - Corpo físico escuro das peças em `Y ∈ [-tileThickness, -0.002]` (contrato `BoardTile`).
 * - Camada 1: `ModularZoneMesh` em `Y = 0` (texturas PBR + simetria D4 + seamless-blend).
 * - Camada 2: `FloorDecalLayer` em `Y = 0.004` (decalques alpha sem Z-fighting).
 * - Camada 3: `EdgeTransitionLayer` em `Y ∈ [0, 0.016]` (soleiras, degraus, pilastras e frisos).
 * Compatível com `frameloop="demand"` e descarte completo (`disposeAll`) ao desmontar.
 */
export function ModularFloorRenderer({
  plan,
  tiles,
  manifest,
  tileSize = DEFAULT_TILE_SIZE,
  tileThickness = DEFAULT_TILE_THICKNESS,
  gridSize: explicitGridSize,
  receiveShadow = true,
  castShadow = true,
  onTextureStateChange,
}: ModularFloorRendererProps) {
  const invalidate = useThree(state => state.invalidate)

  const onStateChangeRef = useRef(onTextureStateChange)
  onStateChangeRef.current = onTextureStateChange

  const resolvedGridSize = useMemo(() => {
    if (explicitGridSize && Number.isInteger(explicitGridSize) && explicitGridSize >= 1) {
      return explicitGridSize
    }
    const firstTileGrid = tiles.find(
      t => typeof t.gridSize === 'number' && Number.isInteger(t.gridSize) && t.gridSize >= 1,
    )?.gridSize
    return firstTileGrid ?? DEFAULT_GRID_SIZE
  }, [explicitGridSize, tiles])

  const boardMetrics = useMemo(
    () => computeBoardGridMetrics(tiles, tileSize, tileThickness),
    [tiles, tileSize, tileThickness],
  )

  const sharedResources = useMemo(() => {
    const unitPlane = new THREE.PlaneGeometry(1, 1)
    const unitBox = new THREE.BoxGeometry(1, 1, 1)
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: '#2b2019',
      roughness: 0.9,
      metalness: 0.08,
    })
    return {
      unitPlane,
      unitBox,
      bodyMaterial,
    }
  }, [])

  useEffect(() => {
    return () => {
      sharedResources.unitPlane.dispose()
      sharedResources.unitBox.dispose()
      sharedResources.bodyMaterial.dispose()
    }
  }, [sharedResources])

  const materialPool = useMemo(
    () =>
      createThreePbrMaterialPool({
        manifest,
        onInvalidate: invalidate,
        onStateChange: event => {
          onStateChangeRef.current?.(event)
        },
      }),
    [manifest, invalidate],
  )

  useEffect(() => {
    return () => {
      materialPool.disposeAll()
    }
  }, [materialPool])

  useEffect(() => {
    invalidate()
  }, [invalidate, plan, tiles, boardMetrics, resolvedGridSize, materialPool])

  const tileBodies = useMemo(
    () =>
      tiles.map(tile => ({
        id: tile.id,
        worldCenter: tileCoordToWorldCenter(tile.coord, boardMetrics),
        size: resolveTileSize(tile, tileSize),
      })),
    [tiles, boardMetrics, tileSize],
  )

  const bodyHeight = Math.max(0.01, tileThickness - BODY_TOP_CLEARANCE)
  const bodyCenterY = -(tileThickness + BODY_TOP_CLEARANCE) / 2

  return (
    <group name="modular-floor-renderer-root">
      {/* Corpo físico das peças em Y ∈ [-tileThickness, -0.002] */}
      <group name="modular-floor-tile-bodies">
        {tileBodies.map(body => (
          <mesh
            key={body.id}
            name={`modular-tile-body-${body.id}`}
            geometry={sharedResources.unitBox}
            material={sharedResources.bodyMaterial}
            position={[body.worldCenter[0], bodyCenterY, body.worldCenter[2]]}
            scale={[body.size, bodyHeight, body.size]}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
          />
        ))}
      </group>

      {/* Camada 1: Superfície PBR + UVs D4 + seamless-blend */}
      <ModularZoneMesh
        zones={plan.zones}
        seamlessTransitions={plan.transitions}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        materialPool={materialPool}
        sharedUnitPlane={sharedResources.unitPlane}
        receiveShadow={receiveShadow}
      />

      {/* Camada 1.5: Estradas interconectadas em Y = 0.0015 */}
      <RoadNetworkLayer
        plan={plan}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        sharedUnitPlane={sharedResources.unitPlane}
        receiveShadow={receiveShadow}
      />

      {/* Camada 2: Decalques em Y = 0.004 */}
      <FloorDecalLayer
        decals={plan.decals}
        zones={plan.zones}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        materialPool={materialPool}
        sharedUnitPlane={sharedResources.unitPlane}
        receiveShadow={receiveShadow}
      />

      {/* Camada 3: Transições arquitetônicas em Y ∈ [0, 0.016] */}
      <EdgeTransitionLayer
        transitions={plan.transitions}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        sharedUnitBox={sharedResources.unitBox}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />

      {/* Camada 4: Paredes internas 3D modulares */}
      <InteriorWallLayer
        transitions={plan.transitions}
        boardMetrics={boardMetrics}
        gridSize={resolvedGridSize}
        receiveShadow={receiveShadow}
        castShadow={castShadow}
      />
    </group>
  )
}
