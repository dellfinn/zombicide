import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AdditiveBlending, PointLight, QuadraticBezierCurve3, ShaderMaterial, Vector3 } from 'three'
import type { PlayableMatchState } from '../../../../../packages/engine/scenarios'
import type { SoloCommandResult } from '../../../../../packages/engine/singleplayer'
import type { WorldVec3, ZoneWorldBounds } from '../board'
import { useCamera } from '../camera/CameraContext'
import { computeEnemySlotOffsets } from '../enemies/layout'
import { useReducedMotion } from './Atmosphere'
import {
  boardEvents,
  diffMatchBoardEvents,
  resolveCombatVfxPreset,
  type BoardEvent,
  type CombatVfxKind,
} from './boardEvents'
import { CombatQuarksEffects } from './CombatQuarksEffects'
import { computeEdgeMidpoint, computeMarkerOffset } from './positioning'
import styles from './EventEffects.module.css'

type Cue = {
  id: number
  kind: CombatVfxKind
  points: WorldVec3[]
  xp?: number
}

function resolveEventToCue(
  event: BoardEvent,
  id: number,
  snapshot: PlayableMatchState,
  afterMatch: PlayableMatchState,
  bounds: Record<string, ZoneWorldBounds>,
): Cue | null {
  if (event.kind === 'wave') {
    const points = event.zones.flatMap(zone => {
      if (!bounds[zone]) return []
      const slot =
        afterMatch.necromancerSpawnZones?.includes(zone) &&
        !afterMatch.spawnZones.includes(zone)
          ? 'northeast'
          : 'northwest'
      return [computeMarkerOffset(bounds[zone], slot, { elevationY: 0.2 })]
    })
    return points.length ? { id, kind: 'wave', points } : null
  }

  if (event.kind === 'door') {
    const conn = Object.values(afterMatch.navigation.graph.connections).find(
      c => c.doorId === event.doorId,
    )
    if (!conn) return null
    const fromBounds = bounds[conn.from]
    const toBounds = bounds[conn.to]
    if (!fromBounds || !toBounds) return null
    const midpoint = computeEdgeMidpoint(fromBounds, toBounds, 0.2)
    return { id, kind: 'door', points: [midpoint.position] }
  }

  // Locate the miniature before the horde reflows into the empty slot.
  const target =
    snapshot.enemies.find(item => item.id === event.enemy) ??
    afterMatch.enemies.find(item => item.id === event.enemy)
  if (!target || !bounds[target.zoneId]) return null
  const zone = bounds[target.zoneId]
  const group = snapshot.enemies.filter(e => e.health > 0 && e.zoneId === target.zoneId)
  const layout = computeEnemySlotOffsets(zone, group, { definitions: snapshot.enemyDefinitions })
  const point = layout.placements.find(p => p.enemyId === event.enemy)?.worldPosition ?? zone.center
  if (event.kind === 'xp') {
    return { id, kind: 'kill', points: [point], xp: event.amount }
  }
  return { id, kind: 'hit', points: [point] }
}

export function useBoardEffects(before: PlayableMatchState, bounds: Record<string, ZoneWorldBounds>) {
  const [cues, setCues] = useState<Cue[]>([])
  const serial = useRef(0)
  const prevMatchRef = useRef<PlayableMatchState | null>(null)
  const handledRevisionRef = useRef<number | null>(null)

  const enqueueEvents = useCallback(
    (events: readonly BoardEvent[], snapshot: PlayableMatchState, afterMatch: PlayableMatchState) => {
      const nextCues: Cue[] = []
      for (const event of events) {
        const id = ++serial.current
        const cue = resolveEventToCue(event, id, snapshot, afterMatch, bounds)
        if (cue) nextCues.push(cue)
      }
      if (nextCues.length > 0) {
        setCues(prev => [...prev, ...nextCues])
      }
    },
    [bounds],
  )

  const showEffects = useCallback(
    (result: SoloCommandResult) => {
      handledRevisionRef.current = result.state.match.revision
      enqueueEvents(boardEvents(result), before, result.state.match)
    },
    [before, enqueueEvents],
  )

  // Automatically surface combat, door, and spawn wave cues from confirmed state diffs.
  useEffect(() => {
    const previous = prevMatchRef.current
    prevMatchRef.current = before
    if (!previous || previous === before) return
    if (handledRevisionRef.current === before.revision) return
    const events = diffMatchBoardEvents(previous, before)
    if (events.length > 0) {
      enqueueEvents(events, previous, before)
    }
  }, [before, enqueueEvents])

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
    // HDR emissive radiance (> 1.0) so selective Bloom catches the luminous arc
    vec3 light = vec3(1.85,.28,.09)*pow(face,3.)*.72 + vec3(2.4,1.55,.68)*(core+spark);
    gl_FragColor = vec4(light*alpha,1.);
  }`

function Arc({
  curve,
  start,
  elapsed,
}: {
  curve: QuadraticBezierCurve3
  start: number
  elapsed: { current: number }
}) {
  const material = useRef<ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ head: { value: 0 } }), [])
  useFrame(() => {
    const t = (elapsed.current - start) / 1.12
    if (material.current) material.current.uniforms.head.value = t > 1 ? 1 + (t - 1) * 1.7 : t
  })
  return (
    <mesh>
      <tubeGeometry args={[curve, 64, 0.093, 16, false]} />
      <shaderMaterial
        ref={material}
        transparent
        depthWrite={false}
        toneMapped={false}
        blending={AdditiveBlending}
        uniforms={uniforms}
        vertexShader={trailVertex}
        fragmentShader={trailFragment}
      />
    </mesh>
  )
}

export function EventEffects({ cue, finish }: { cue: Cue; finish: (id: number) => void }) {
  const light = useRef<PointLight>(null)
  const elapsed = useRef(0)
  const label = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()
  const cameraContext = useCamera()
  const invalidate = useThree(state => state.invalidate)

  const preset = useMemo(() => resolveCombatVfxPreset(cue.kind), [cue.kind])

  // Trigger tactical micro camera shake once when the cue mounts (respecting reduced motion).
  useEffect(() => {
    if (reduced) return
    cameraContext?.shake?.(preset.shake.intensity, preset.shake.durationMs)
    invalidate()
  }, [cue.id, preset.shake.durationMs, preset.shake.intensity, reduced, cameraContext, invalidate])

  useEffect(() => {
    if (!reduced) return
    const timer = window.setTimeout(() => finish(cue.id), cue.xp ? 1800 : 900)
    return () => window.clearTimeout(timer)
  }, [cue, finish, reduced])

  const curves = useMemo(
    () =>
      cue.points.slice(1).map((to, i) => {
        const a = new Vector3(...cue.points[i])
        const b = new Vector3(...to)
        const mid = a.clone().lerp(b, 0.5)
        mid.y += Math.min(4, a.distanceTo(b) * 0.68)
        return new QuadraticBezierCurve3(a, mid, b)
      }),
    [cue],
  )

  useFrame((_, delta) => {
    if (reduced || !light.current) return
    const t = (elapsed.current += Math.min(delta, 0.1))
    const duration =
      cue.kind === 'wave'
        ? 1.55 + curves.length * 1.12
        : cue.xp
          ? 2.15
          : Math.max(1.05, preset.durationSec + 0.15)
    if (t >= duration) {
      finish(cue.id)
      return
    }
    if (label.current) {
      label.current.style.opacity = String(Math.min(1, (duration - t) * 2))
      label.current.style.transform = 'translateY(-' + t * 25 + 'px)'
    }
    const travel = Math.max(0, t - 0.32) / 1.12
    const index = Math.floor(travel)
    if (curves[index]) curves[index].getPoint(travel - index, light.current.position)
    else light.current.position.set(...cue.points[cue.points.length - 1])
    light.current.position.y += 0.55
    const fade = Math.min(1, (duration - t) * 1.5)
    light.current.intensity = fade * preset.lightIntensity
    invalidate()
  })

  const groupName =
    cue.kind === 'wave'
      ? 'portal-wave'
      : cue.kind === 'door'
        ? 'door-dust'
        : cue.xp
          ? 'xp-reward'
          : 'combat-hit'

  return (
    <group name={groupName}>
      <pointLight
        ref={light}
        color={preset.lightColor}
        distance={preset.lightDistance}
        intensity={0}
      />
      {!reduced &&
        curves.map((curve, i) => (
          <Arc key={i} curve={curve} elapsed={elapsed} start={0.32 + 1.12 * i} />
        ))}
      {!reduced && <CombatQuarksEffects kind={cue.kind} points={cue.points} reduced={reduced} />}
      {cue.xp && (
        <Html
          position={[cue.points[0][0], 1.23, cue.points[0][2]]}
          center
          zIndexRange={[110, 90]}
          style={{ pointerEvents: 'none' }}
        >
          <span ref={label} className={styles.xp}>
            +{cue.xp} XP
          </span>
        </Html>
      )}
    </group>
  )
}
