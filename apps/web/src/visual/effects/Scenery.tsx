import { memo } from 'react'
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardTileData,
} from '../board'
import { getEnvironmentAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import {
  collectBoardWallsWorld,
  resolvePropPlacementLocal,
  TILE_ARCHITECTURE,
} from './tileArchitecture'

export interface SceneryProps {
  readonly tiles: readonly BoardTileData[]
  readonly tileSize?: number
}

export const Scenery = memo(function Scenery({
  tiles,
  tileSize = DEFAULT_TILE_SIZE,
}: SceneryProps) {
  const activeTiles = tiles.filter(t => !t.isPartialReference)
  const grid = computeBoardGridMetrics(tiles, tileSize)
  const worldWalls = collectBoardWallsWorld(activeTiles, tileSize)

  return (
    <group name="scenery">
      <group name="scenery-walls">
        {worldWalls.map((wall, i) => (
          <group
            key={`${wall.tileId}-${i}`}
            position={wall.center}
            rotation={[0, wall.rotationY, 0]}
            scale={wall.scale}
          >
            <GltfPieceModel
              previewPath={getEnvironmentAsset('muralha').path}
              fallback={null}
            />
          </group>
        ))}
      </group>
      {activeTiles.map(tile => {
        const layout = TILE_ARCHITECTURE[tile.face]
        if (!layout || layout.props.length === 0) return null
        const effectiveSize = tile.size ?? tile.dimension ?? grid.tileSize
        return (
          <group
            key={tile.id}
            position={tileCoordToWorldCenter(tile.coord, grid)}
            rotation={[0, quarterTurnToRadians(tile.orientation), 0]}
          >
            {layout.props.map((prop, i) => {
              const resolved = resolvePropPlacementLocal(prop, effectiveSize)
              return (
                <group key={`${resolved.asset}-${i}`} position={resolved.localPosition}>
                  <GltfPieceModel
                    previewPath={getEnvironmentAsset(resolved.asset).path}
                    rotationY={resolved.rotationY}
                    scale={resolved.scale}
                    fallback={null}
                  />
                </group>
              )
            })}
          </group>
        )
      })}
    </group>
  )
})
