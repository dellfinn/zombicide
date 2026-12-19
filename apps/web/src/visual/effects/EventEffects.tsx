import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdditiveBlending, PointLight, ShaderMaterial, QuadraticBezierCurve3, Vector3 } from 'three'
import type { PlayableMatchState } from '../../../../../packages/engine/scenarios'
import type { SoloCommandResult } from '../../../../../packages/engine/singleplayer'
import { computeEnemySlotOffsets } from '../enemies/layout'
import type { WorldVec3, ZoneWorldBounds } from '../board'
import { useReducedMotion } from './Atmosphere'
import { boardEvents } from './boardEvents'
import { computeMarkerOffset } from './positioning'
import styles from './EventEffects.module.css'

type Cue = {
  id: number
  points: WorldVec3[]
  xp?: number
}

export function useBoardEffects(before: PlayableMatchState, bounds: Record<string, ZoneWorldBounds>) {
  const [cues, setCues] = useState<Cue[]>([])
  const serial = useRef(0)
  const showEffects = useCallback((result: SoloCommandResult) => {
    for (const event of boardEvents(result)) {
      const id = ++serial.current
      if (event.kind === 'wave') {
        const points = event.zones.flatMap(zone => {
          if (!bounds[zone]) return []
          const slot = result.state.match.necromancerSpawnZones?.includes(zone) &&
            !result.state.match.spawnZones.includes(zone) ? 'northeast' : 'northwest'
          return [computeMarkerOffset(bounds[zone], slot, {elevationY: .2})]
        })
        if (points.length) setCues(prev => [...prev, { id, points }])
      } else {
        // Locate the miniature before the horde reflows into the empty slot.
        const target = before.enemies.find(item => item.id === event.enemy)
        if (!target || !bounds[target.zoneId]) continue
        const zone = bounds[target.zoneId]
        const group = before.enemies.filter(e => e.health > 0 && e.zoneId === target.zoneId)
        const layout = computeEnemySlotOffsets(zone, group, { definitions: before.enemyDefinitions })
        const point = layout.placements.find(p => p.enemyId === event.enemy)?.worldPosition ?? zone.center
        setCues(prev => [...prev, { id, points: [point], xp: event.amount }])
      }
    }
  }, [before, bounds])
  const finish = useCallback((id: number) => setCues(prev => prev.filter(c => c.id !== id)), [])
  return { showEffects, cues, finish }
}

const trailVertex = `
  varying float along;
  varying float face;
  void main() {
    along = uv.x;
    face = abs((normalMatrix*normal).z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`
const trailFragment = `
  uniform float head;
  varying float along;
  varying float face;
  void main() {
    float d = head-along;
    float alpha = smoothstep(-.04,.03,d)*(1.-smoothstep(.12,1.,d));
    float core = pow(face,24.);
    float spark = exp(-abs(d)*32.);
    vec3 light = vec3(1.,.17,.055)*pow(face,3.)*.58 + vec3(1.,.72,.32)*(core+spark);
    gl_FragColor = vec4(light*alpha,1.);
  }`

function Arc({ curve, start, elapsed }: {
  curve: QuadraticBezierCurve3; start: number; elapsed: {current: number}
}) {
  const material = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ head: {value: 0} }), [])
  useFrame(() => {
    const t = (elapsed.current-start)/1.12
    if (material.current) material.current.uniforms.head.value = t > 1 ? 1 + (t-1)*1.7 : t
  })
  return (
    <mesh>
      <tubeGeometry args={[curve, 64, .093, 16, false]} />
      <shaderMaterial ref={material} transparent depthWrite={false} blending={AdditiveBlending}
        uniforms={uniforms} vertexShader={trailVertex} fragmentShader={trailFragment} />
    </mesh>
  )
}

export function EventEffects({ cue, finish }: {cue: Cue; finish: (id: number) => void}) {
  const light = useRef<PointLight>(null)
  const elapsed = useRef(0)
  const label = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (!reduced) return
    const timer = window.setTimeout(() => finish(cue.id), 1800)
    return () => window.clearTimeout(timer)
  }, [cue, finish, reduced])
  const curves = useMemo(() => cue.points.slice(1).map((to, i) => {
    const a = new Vector3(...cue.points[i])
    const b = new Vector3(...to)
    const mid = a.clone().lerp(b,.5)
    mid.y += Math.min(4, a.distanceTo(b)*.68)
    return new QuadraticBezierCurve3(a,mid,b)
  }), [cue])
  useFrame((_, delta) => {
    if (reduced || !light.current) return
    const t = elapsed.current += Math.min(delta,.1)
    const duration = cue.xp ? 2.15 : 1.55 + curves.length*1.12
    if (t >= duration) {
      finish(cue.id)
      return
    }
    if (label.current) {
      label.current.style.opacity = String(Math.min(1, (duration-t)*2))
      label.current.style.transform = 'translateY(-' + (t*25) + 'px)'
    }
    const travel = Math.max(0,t-.32)/1.12
    const index = Math.floor(travel)
    if (curves[index]) curves[index].getPoint(travel-index,light.current.position)
    else light.current.position.set(...cue.points[cue.points.length-1])
    light.current.position.y += .55
    const fade = Math.min(1,(duration-t)*1.5)
    light.current.intensity = fade*(cue.xp ? 3.5 : 8)
  })
  return (
    <group name={cue.xp ? 'xp-reward' : 'portal-wave'}>
      <pointLight ref={light} color={cue.xp ? '#ffbd4d' : '#ff4214'} distance={3.2} intensity={0} />
      {!reduced && curves.map((curve,i) =>
        <Arc key={i} curve={curve} elapsed={elapsed} start={.32+1.12*i} />)}
      {cue.xp && (
        <Html position={[cue.points[0][0],1.23,cue.points[0][2]]} center
          zIndexRange={[110,90]} style={{pointerEvents:'none'}}>
          <span ref={label} className={styles.xp}>+{cue.xp} XP</span>
        </Html>
      )}
    </group>
  )
}
