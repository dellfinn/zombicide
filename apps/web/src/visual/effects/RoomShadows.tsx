import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MathUtils, ShaderMaterial, Shape } from 'three'
import {
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  type BoardTileData,
} from '../board'
import { useReducedMotion } from './Atmosphere'
import { TILE_ARCHITECTURE, WALL_EDGE_INSET_UV } from './tileArchitecture'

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

function Shadow({ face, zone, dark, reduced, tileSize }: { zone: string; face: string; dark: boolean; reduced: boolean; tileSize: number }) {
  const material = useRef<ShaderMaterial>(null)
  const shapes = useMemo(() => {
    const spec = TILE_ARCHITECTURE[face]
    if (!spec || spec.buildingZones.length === 0) return []
    const inset = WALL_EDGE_INSET_UV
    return spec.buildingZones.filter(id => id === zone).map(quadrant => {
      const rect = spec.zoneRegions[quadrant]
      const u0 = Math.max(inset, rect.u0)
      const v0 = Math.max(inset, rect.v0)
      const u1 = Math.min(1 - inset, rect.u1)
      const v1 = Math.min(1 - inset, rect.v1)

      const x0 = (u0 - 0.5) * tileSize
      const x1 = (u1 - 0.5) * tileSize
      const y0 = (0.5 - v0) * tileSize
      const y1 = (0.5 - v1) * tileSize

      const shape = new Shape()
      shape.moveTo(x0, y0)
      shape.lineTo(x1, y0)
      shape.lineTo(x1, y1)
      shape.lineTo(x0, y1)
      shape.closePath()
      return shape
    })
  }, [face, zone, tileSize])
  const amount = useRef(dark ? 1 : 0)
  const uniforms = useMemo(() => ({ darkness: { value: 0 }, time: { value: 0 } }), [])
  useFrame(({ clock }, dt) => {
    if (!material.current) return
    const goal = dark ? 1 : 0
    amount.current = reduced ? goal : MathUtils.damp(amount.current, goal, 3, Math.min(dt, 0.1))
    material.current.uniforms.darkness.value = amount.current
    material.current.uniforms.time.value = reduced ? 0 : clock.elapsedTime
  })
  if (shapes.length === 0) return null
  return (
    <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-2}>
      <shapeGeometry args={[shapes]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        vertexShader={vertex}
        fragmentShader={shade}
      />
    </mesh>
  )
}

export function RoomShadows({
  tiles,
  dark,
  tileSize = DEFAULT_TILE_SIZE,
}: {
  tiles: readonly BoardTileData[]
  dark: Set<string>
  tileSize?: number
}) {
  const reduced = useReducedMotion()
  const grid = computeBoardGridMetrics(tiles, tileSize)
  return (
    <group name="room-shadows">
      {tiles.map(tile => {
        const spec = TILE_ARCHITECTURE[tile.face]
        if (!spec || spec.buildingZones.length === 0 || tile.isPartialReference) return null
        return (
          <group
            key={tile.id}
            position={tileCoordToWorldCenter(tile.coord, grid)}
            rotation={[0, quarterTurnToRadians(tile.orientation), 0]}
          >
            {spec.buildingZones.map(zone => (
              <Shadow
                key={zone}
                zone={zone}
                face={tile.face}
                dark={dark.has(`${tile.id}:${zone}`)}
                reduced={reduced}
                tileSize={tile.size ?? tile.dimension ?? grid.tileSize}
              />
            ))}
          </group>
        )
      })}
    </group>
  )
}
