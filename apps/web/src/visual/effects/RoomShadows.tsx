import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, ShaderMaterial, Shape } from 'three'
import { computeBoardGridMetrics, DEFAULT_TILE_SIZE, quarterTurnToRadians, tileCoordToWorldCenter,
  type BoardTileData } from '../board'
import { useReducedMotion } from './Atmosphere'

// Floor silhouettes in local coordinates from the 170px proofs of BP-tile-*.
// The navigation quadrants are too coarse for shadows along crooked walls.
const floors: Partial<Record<string, number[][]>> = {
  '1R': [[111,3,166,3,166,99,108,99]],
  '1V': [[61,5,136,5,132,23,143,29,165,21,165,131,145,129,134,141,140,165,61,165]],
  '2R': [[3,62,57,62,60,103,60,165,3,165]],
  '2V': [[4,5,55,5,61,110,104,110,104,165,4,165]],
  '3R': [[106,4,166,4,166,161,117,161,117,106,105,106]],
  '3V': [[4,4,58,4,58,104,44,112,4,104]],
  '4R': [[111,5,164,5,164,105,106,102]],
  '4V': [[112,4,166,4,166,59,113,59]],
  '5R': [[116,113,164,113,164,164,111,164,111,124]],
  '5V': [[112,112,166,112,166,165,112,165]],
  '6R': [[58,57,109,57,109,106,58,106]],
  '6V': [[5,108,93,108,106,119,106,165,5,165]],
  '7R': [[4,5,164,5,164,57,81,57,55,85,55,104,4,104]],
  '7V': [[114,5,165,5,165,58,114,58]],
  '8R': [[4,5,164,5,164,57,4,57]],
  '8V': [[111,112,165,112,165,165,111,165],[58,114,106,114,106,165,58,165]],
  '9R': [[4,5,103,5,103,57,56,57,56,117,4,117]],
  '9V': [[64,112,165,112,165,164,64,164]],
}

const vertex = `
  varying vec2 floorPos;
  void main() {
    floorPos = position.xy;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
const shade = `
  uniform float darkness;
  uniform float time;
  varying vec2 floorPos;
  void main() {
    vec2 q = floorPos*4.;
    float wisp = .5+.5*sin(q.x+time*.25+sin(q.y*1.4-time*.17));
    float cloud = wisp*(.5+.5*cos(q.y*2.+sin(q.x*2.4)+time*.33));
    vec3 cool = mix(vec3(.017,.029,.058),vec3(.105,.165,.213),cloud*.72);
    gl_FragColor = vec4(cool,darkness*(.76+.09*wisp));
  }`

function Shadow({ face, dark, reduced, tileSize }: { face:string; dark:boolean; reduced:boolean; tileSize:number }) {
  const material = useRef<ShaderMaterial>(null)
  const shapes = useMemo(() => (floors[face] ?? []).map(points => {
    const shape = new Shape()
    for (let i=0; i<points.length; i+=2) {
      const x = (points[i]/170-.5)*tileSize
      const y = (.5-points[i+1]/170)*tileSize
      if (!i) shape.moveTo(x,y)
      else shape.lineTo(x,y)
    }
    shape.closePath()
    return shape
  }), [face, tileSize])
  const amount = useRef(dark ? 1 : 0)
  const uniforms = useMemo(() => ({darkness:{value:0},time:{value:0}}), [])
  useFrame(({clock},dt) => {
    if (!material.current) return
    const goal = dark ? 1 : 0
    amount.current = reduced ? goal : MathUtils.damp(amount.current,goal,3,Math.min(dt,.1))
    material.current.uniforms.darkness.value = amount.current
    material.current.uniforms.time.value = reduced ? 0 : clock.elapsedTime
  })
  return (
    <mesh position={[0,.012,0]} rotation={[-Math.PI/2,0,0]} renderOrder={-2}>
      <shapeGeometry args={[shapes]} />
      <shaderMaterial ref={material} uniforms={uniforms} transparent depthWrite={false}
        vertexShader={vertex} fragmentShader={shade} />
    </mesh>
  )
}

export function RoomShadows({tiles, dark, tileSize = DEFAULT_TILE_SIZE}: {tiles: readonly BoardTileData[]; dark: Set<string>; tileSize?: number}) {
  const reduced = useReducedMotion()
  const grid = computeBoardGridMetrics(tiles, tileSize)
  return <group name="room-shadows">
    {tiles.map(tile => floors[tile.face] && !tile.isPartialReference && (
      <group key={tile.id} position={tileCoordToWorldCenter(tile.coord,grid)}
        rotation={[0,quarterTurnToRadians(tile.orientation),0]}>
        <Shadow face={tile.face} dark={dark.has(tile.id)} reduced={reduced} tileSize={tile.size ?? tile.dimension ?? grid.tileSize} />
      </group>
    ))}
  </group>
}
