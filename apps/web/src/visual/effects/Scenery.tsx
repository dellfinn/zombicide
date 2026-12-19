import { memo } from 'react'
import {
  computeBoardGridMetrics, DEFAULT_TILE_SIZE, quarterTurnToRadians, tileCoordToWorldCenter,
  type BoardTileData,
} from '../board'
import { getEnvironmentAsset, type EnvironmentAssetId } from '../assets'
import { GltfPieceModel } from './GltfPieceModel'

// Local coordinates measured on 430 px thumbnails of the unrotated references.
// Only trace solid runs. Leave openings, passages, beds and uncertain objects clear.
type Wall = readonly [x1:number, z1:number, x2:number, z2:number]
type Prop = readonly [asset:EnvironmentAssetId, x:number, z:number, scale:number, yaw?:number]
const scenery: Partial<Record<string, { walls: Wall[]; props: Prop[] }>> = {
  '1V': {
    walls: [
      [151,9,338,9], [151,9,151,158], [151,219,151,419],
      [152,419,337,419], [421,95,421,209], [421,209,421,335],
    ],
    props: [['mesa',353,214,.55,90]],
  },
  '2R': {
    walls: [
      [277,7,416,7], [277,8,277,88], [422,10,422,141],
      [422,155,422,260], [268,157,311,157], [353,157,421,157],
      [7,155,145,155], [8,155,8,275], [155,163,155,269],
      [8,282,97,282], [159,285,159,417],
    ],
    props: [['caixa',393,108,.56,-18], ['barril',287,255,.56], ['barril',350,235,.49]],
  },
  '8V': {
    walls: [
      [12,8,138,8], [141,14,141,119], [12,13,12,114], [15,157,98,148],
      [161,9,257,9], [272,12,272,91], [287,8,338,8], [289,150,420,150],
      [276,158,276,273], [276,277,420,277], [279,280,279,340],
      [131,300,148,411], [12,329,12,380], [293,417,412,417],
    ],
    props: [['mesa',86,77,.59,90]],
  },
  '9V': {
    walls: [
      [159,9,321,9], [321,9,419,9], [157,13,147,130], [420,14,420,147],
      [199,151,365,157], [164,276,211,276], [319,276,417,276],
      [158,287,158,414], [159,418,287,418], [287,418,398,418],
      [420,279,420,378],
    ],
    props: [['escombros',253,111,.83,34], ['escombros',304,104,.62,-12]],
  },
}

export const Scenery = memo(function Scenery({ tiles }: {tiles: readonly BoardTileData[]}) {
  const grid = computeBoardGridMetrics(tiles)
  const unit = DEFAULT_TILE_SIZE / 430
  return <group name="scenery">
    {tiles.map(tile => {
      const layout = scenery[tile.face]
      if (!layout || tile.isPartialReference) return null
      return <group key={tile.id} position={tileCoordToWorldCenter(tile.coord,grid)}
        rotation={[0,quarterTurnToRadians(tile.orientation),0]}>
        {layout.walls.map(([x,z,u,v],i) => {
          const length = Math.hypot(u-x,v-z)*unit
          return <group key={i} position={[(x+u-430)*unit/2,0,(z+v-430)*unit/2]}
            rotation={[0,-Math.atan2(v-z,u-x),0]} scale={[length/2.496,.39,.51]}>
            <GltfPieceModel previewPath={getEnvironmentAsset('muralha').path} fallback={null} />
          </group>
        })}
        {layout.props.map(([id,x,z,scale,yaw=0],i) =>
          <group key={id+i} position={[(x-215)*unit,0,(z-215)*unit]}>
            <GltfPieceModel previewPath={getEnvironmentAsset(id).path}
              rotationY={yaw*Math.PI/180} scale={scale} fallback={null} />
          </group>)}
      </group>
    })}
  </group>
})
