import { Mesh, MeshStandardMaterial, type Object3D } from 'three'
import type { NavigationGraph } from '../../../../../packages/engine/navigation/types.ts'
import { memo, useEffect, useMemo } from 'react'
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardTileData,
} from '../board'
import { roomStyles, styledWalls } from './wallStyles'
import { getEnvironmentAsset } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'
import {
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  TILE_ARCHITECTURE,
} from './tileArchitecture'

export interface SceneryProps {
  readonly connections: NavigationGraph['connections']
  readonly tiles: readonly BoardTileData[]
  readonly tileSize?: number
}

export const Scenery = memo(function Scenery({
  tiles,
  connections,
  tileSize = DEFAULT_TILE_SIZE,
}: SceneryProps) {
  const styles = useMemo(
    () => roomStyles(tiles.filter(t => !t.isPartialReference), Object.values(connections)),
    [tiles, connections],
  )
  // O loader compartilha materiais entre clones. Reutilize uma cópia por material e tom.
  const shades = useMemo(() => new Map<string, MeshStandardMaterial>(), [])
  useEffect(() => () => {
    for (const material of shades.values()) material.dispose()
    shades.clear()
  }, [shades])

  function tint(scene: Object3D, tone: number) {
    if (tone === 1) return
    scene.traverse(node => {
      if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
      const source = node.material
      const key = `${source.uuid}:${tone}`
      let material = shades.get(key)
      if (!material) {
        material = source.clone()
        material.color.multiplyScalar(tone)
        shades.set(key, material)
      }
      node.material = material
    })
  }
  const grid = computeBoardGridMetrics(tiles, tileSize)
  return (
    <group name="scenery">
      {tiles.map(tile => {
        const layout = TILE_ARCHITECTURE[tile.face]
        if (!layout || tile.isPartialReference) return null
        const effectiveSize = tile.size ?? tile.dimension ?? grid.tileSize
        return (
          <group
            key={tile.id}
            position={tileCoordToWorldCenter(tile.coord, grid)}
            rotation={[0, quarterTurnToRadians(tile.orientation), 0]}
          >
            {styledWalls(layout).map((wall, i) => {
              const resolved = resolveWallSegmentLocal(wall, effectiveSize)
              return (
                <group
                  key={i}
                  position={resolved.localPosition}
                  rotation={[0, resolved.localRotationY, 0]}
                  scale={resolved.scale}
                >
                  {wall.rooms.map((room, side) => {
                    const style = styles[`${tile.id}:${room}`]
                    const shared = wall.rooms.length === 2
                    return (
                      <group key={room} position-z={shared ? (side ? .07 : -.07) : 0}
                        scale-z={shared ? .5 : 1}>
                        <GltfPieceModel
                          key={style.tone}
                          previewPath={`cenario/muralha-${style.material}.glb`}
                          onSceneReady={scene => tint(scene, style.tone)}
                          fallback={null}
                        />
                      </group>
                    )
                  })}
                </group>
              )
            })}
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
