import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  MeshBasicMaterial,
  NormalBlending,
  SRGBColorSpace,
} from 'three'
import {
  ApplyForce,
  BatchedRenderer,
  Bezier,
  ColorOverLife,
  ColorRange,
  ConeEmitter,
  ConstantValue,
  Gradient,
  IntervalValue,
  OrbitOverLife,
  ParticleSystem,
  PiecewiseBezier,
  RenderMode,
  SizeOverLife,
  SpeedOverLife,
  SphereEmitter,
  Vector3 as QuarksVector3,
  Vector4 as QuarksVector4,
  type Behavior,
} from 'three.quarks'
import type { WorldVec3 } from '../board'
import {
  resolveCombatVfxPreset,
  type CombatVfxKind,
  type CombatVfxLayerSpec,
  type CombatVfxPreset,
} from './boardEvents'

export { resolveCombatVfxPreset, type CombatVfxKind, type CombatVfxPreset }

export interface CombatQuarksEffectsProps {
  readonly kind: CombatVfxKind
  readonly points: readonly WorldVec3[]
  readonly reduced?: boolean
}

const MAX_BURST_POINTS = 8

function createProceduralSparkTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, 64, 64)
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.22, 'rgba(255, 232, 185, 0.92)')
  grad.addColorStop(0.55, 'rgba(255, 130, 60, 0.35)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createProceduralCloudTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, 64, 64)
  // Layered off-center radial lobes for an organic ash/smoke/stone-dust puff
  const lobes: readonly [number, number, number, number][] = [
    [32, 32, 28, 0.85],
    [24, 28, 18, 0.55],
    [40, 30, 17, 0.5],
    [31, 39, 19, 0.5],
  ]
  for (const [cx, cy, r, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r)
    grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`)
    grad.addColorStop(0.55, `rgba(215, 210, 205, ${alpha * 0.42})`)
    grad.addColorStop(1, 'rgba(180, 175, 170, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
  }

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function buildLayerSystem(
  layer: CombatVfxLayerSpec,
  material: MeshBasicMaterial,
  durationSec: number,
): ParticleSystem {
  const shape =
    layer.emitterShape === 'cone'
      ? new ConeEmitter({
          radius: layer.emitterRadius,
          angle: layer.coneAngle ?? 0.7,
          thickness: 0.8,
        })
      : new SphereEmitter({
          radius: layer.emitterRadius,
          thickness: 0.85,
        })

  const [sr, sg, sb] = layer.colorStart
  const [er, eg, eb] = layer.colorEnd

  const behaviors: Behavior[] = [
    new ColorOverLife(
      new Gradient(
        [
          [new QuarksVector3(sr, sg, sb), 0],
          [new QuarksVector3((sr + er) * 0.5, (sg + eg) * 0.5, (sb + eb) * 0.5), 0.45],
          [new QuarksVector3(er, eg, eb), 1],
        ],
        [
          [layer.alphaStart, 0],
          [layer.alphaStart * 0.85, 0.35],
          [0, 1],
        ],
      ),
    ),
    new SizeOverLife(
      new PiecewiseBezier([
        [
          new Bezier(
            layer.additive ? 1.0 : 0.55,
            layer.additive ? 0.72 : 1.05,
            layer.additive ? 0.32 : 1.28,
            layer.additive ? 0.05 : 1.45,
          ),
          0,
        ],
      ]),
    ),
    new SpeedOverLife(
      new PiecewiseBezier([[new Bezier(1.0, 0.65, 0.3, 0.08), 0]]),
    ),
  ]

  if (layer.gravityY !== 0) {
    behaviors.push(
      new ApplyForce(
        new QuarksVector3(0, layer.gravityY > 0 ? 1 : -1, 0),
        new ConstantValue(Math.abs(layer.gravityY)),
      ),
    )
  }

  if (layer.orbitSpeed && layer.orbitSpeed !== 0) {
    behaviors.push(
      new OrbitOverLife(new ConstantValue(layer.orbitSpeed), new QuarksVector3(0, 1, 0)),
    )
  }

  const system = new ParticleSystem({
    duration: durationSec,
    looping: false,
    autoDestroy: false,
    worldSpace: true,
    shape,
    startLife: new IntervalValue(layer.lifeMin, layer.lifeMax),
    startSpeed: new IntervalValue(layer.speedMin, layer.speedMax),
    startSize: new IntervalValue(layer.sizeMin, layer.sizeMax),
    startColor: new ColorRange(
      new QuarksVector4(sr, sg, sb, layer.alphaStart),
      new QuarksVector4(
        sr * 0.9 + er * 0.1,
        sg * 0.9 + eg * 0.1,
        sb * 0.9 + eb * 0.1,
        layer.alphaStart,
      ),
    ),
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [
      {
        time: 0,
        count: new ConstantValue(layer.count),
        cycle: 1,
        interval: 0.01,
        probability: 1,
      },
    ],
    behaviors,
    material,
    renderMode: RenderMode.BillBoard,
    renderOrder: layer.additive ? 24 : 20,
  })

  // Orient cone emitters upward (+Y) since ConeEmitter defaults to +Z
  if (layer.emitterShape === 'cone') {
    system.emitter.rotation.x = -Math.PI / 2
  }

  return system
}

export function CombatQuarksEffects({
  kind,
  points,
  reduced = false,
}: CombatQuarksEffectsProps) {
  const hostRef = useRef<Group>(null)
  const rendererRef = useRef<BatchedRenderer | null>(null)
  const elapsedRef = useRef(0)
  const durationRef = useRef(0)
  const invalidate = useThree(state => state.invalidate)

  useEffect(() => {
    if (reduced || points.length === 0 || !hostRef.current) {
      return
    }

    const host = hostRef.current
    const preset = resolveCombatVfxPreset(kind)
    durationRef.current = preset.durationSec + 0.18
    elapsedRef.current = 0

    const sparkTexture = createProceduralSparkTexture()
    const cloudTexture = createProceduralCloudTexture()

    const sparkMaterial = new MeshBasicMaterial({
      map: sparkTexture ?? undefined,
      transparent: true,
      depthWrite: false,
      blending: preset.sparks.additive ? AdditiveBlending : NormalBlending,
      toneMapped: !preset.sparks.additive,
    })

    const cloudMaterial = new MeshBasicMaterial({
      map: cloudTexture ?? undefined,
      transparent: true,
      depthWrite: false,
      blending: preset.cloud.additive ? AdditiveBlending : NormalBlending,
      toneMapped: true,
    })

    const batchRenderer = new BatchedRenderer()
    host.add(batchRenderer)
    rendererRef.current = batchRenderer

    const systems: ParticleSystem[] = []
    const activePoints = points.slice(0, MAX_BURST_POINTS)

    for (const point of activePoints) {
      const sparkSystem = buildLayerSystem(preset.sparks, sparkMaterial, preset.durationSec)
      sparkSystem.emitter.position.set(point[0], point[1] + preset.elevationY, point[2])
      host.add(sparkSystem.emitter)
      batchRenderer.addSystem(sparkSystem)
      systems.push(sparkSystem)

      const cloudSystem = buildLayerSystem(preset.cloud, cloudMaterial, preset.durationSec)
      cloudSystem.emitter.position.set(
        point[0],
        point[1] + Math.max(0.12, preset.elevationY * 0.72),
        point[2],
      )
      host.add(cloudSystem.emitter)
      batchRenderer.addSystem(cloudSystem)
      systems.push(cloudSystem)
    }

    invalidate()

    return () => {
      rendererRef.current = null
      for (const system of systems) {
        batchRenderer.deleteSystem(system)
        host.remove(system.emitter)
        system.dispose()
      }
      for (const batch of [...batchRenderer.batches]) {
        batch.dispose()
      }
      host.remove(batchRenderer)
      sparkMaterial.dispose()
      cloudMaterial.dispose()
      sparkTexture?.dispose()
      cloudTexture?.dispose()
    }
  }, [kind, points, reduced, invalidate])

  useFrame((_, delta) => {
    const renderer = rendererRef.current
    if (reduced || !renderer) return
    const dt = Math.min(delta, 0.05)
    elapsedRef.current += dt
    renderer.update(dt)
    if (elapsedRef.current < durationRef.current) {
      invalidate()
    }
  })

  if (reduced || points.length === 0) {
    return null
  }

  return <group ref={hostRef} name={`combat-quarks-${kind}`} />
}
