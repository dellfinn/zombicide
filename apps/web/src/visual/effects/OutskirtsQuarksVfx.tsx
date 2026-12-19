import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  BatchedRenderer,
  Bezier,
  ColorOverLife,
  ColorRange,
  ConeEmitter,
  ConstantValue,
  Gradient,
  IntervalValue,
  Noise,
  ParticleSystem,
  PiecewiseBezier,
  RandomColor,
  RenderMode,
  RotationOverLife,
  SizeOverLife,
  Vector3 as QuarksVector3,
  Vector4 as QuarksVector4,
} from 'three.quarks'
import { extractOutskirtsLights, type OutskirtsPlacement } from './outskirtsLayout'
import { OUTSKIRTS_GROUND_Y } from './outskirtsMaterials'

export interface OutskirtsQuarksVfxProps {
  readonly placements: readonly OutskirtsPlacement[]
  readonly reducedMotion?: boolean
}

function createSmokeTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, size, size)
    // Soft multi-lobe cloud puff for organic charcoal smoke
    const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
      [0.5, 0.5, 0.44, 0.65],
      [0.39, 0.45, 0.30, 0.45],
      [0.62, 0.47, 0.29, 0.42],
      [0.50, 0.38, 0.28, 0.38],
      [0.48, 0.61, 0.27, 0.36],
    ]
    for (const [cx, cy, r, alpha] of lobes) {
      const grad = ctx.createRadialGradient(
        cx * size,
        cy * size,
        0,
        cx * size,
        cy * size,
        r * size,
      )
      grad.addColorStop(0.0, `rgba(210, 218, 228, ${alpha})`)
      grad.addColorStop(0.45, `rgba(170, 180, 195, ${alpha * 0.55})`)
      grad.addColorStop(1.0, 'rgba(120, 130, 145, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, size, size)
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

function createEmberTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.clearRect(0, 0, size, size)
    const half = size / 2
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half)
    grad.addColorStop(0.0, 'rgba(255, 250, 225, 1.0)')
    grad.addColorStop(0.28, 'rgba(255, 185, 78, 0.92)')
    grad.addColorStop(0.62, 'rgba(235, 92, 22, 0.38)')
    grad.addColorStop(1.0, 'rgba(180, 40, 8, 0.0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, size, size)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

interface QuarksVfxBundle {
  readonly batchRenderer: BatchedRenderer
  readonly emittersGroup: THREE.Group
  readonly systems: ParticleSystem[]
  readonly smokeMaterial: THREE.MeshBasicMaterial
  readonly emberMaterial: THREE.MeshBasicMaterial
  readonly smokeTexture: THREE.CanvasTexture
  readonly emberTexture: THREE.CanvasTexture
}

/**
 * Volumetric dark smoke + live HDR glowing embers rising from the outskirts
 * torches and braziers (up to 4 points from extractOutskirtsLights) powered by three.quarks.
 */
export function OutskirtsQuarksVfx({
  placements,
  reducedMotion = false,
}: OutskirtsQuarksVfxProps) {
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements])

  const bundle = useMemo<QuarksVfxBundle | null>(() => {
    if (reducedMotion || lights.length === 0 || typeof document === 'undefined') {
      return null
    }

    const batchRenderer = new BatchedRenderer()
    batchRenderer.name = 'outskirts-quarks-batch'
    const emittersGroup = new THREE.Group()
    emittersGroup.name = 'outskirts-quarks-emitters'

    const smokeTexture = createSmokeTexture()
    const emberTexture = createEmberTexture()

    const smokeMaterial = new THREE.MeshBasicMaterial({
      map: smokeTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })

    const emberMaterial = new THREE.MeshBasicMaterial({
      map: emberTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })

    const systems: ParticleSystem[] = []

    for (const light of lights) {
      const isBrazier = light.id.includes('brazier')
      const baseX = light.position[0]
      const baseY = light.position[1] + OUTSKIRTS_GROUND_Y
      const baseZ = light.position[2]

      // 1. Dark charcoal-slate volumetric smoke rising with soft turbulence
      const smokeSystem = new ParticleSystem({
        duration: 4.0,
        looping: true,
        prewarm: true,
        worldSpace: true,
        startLife: new IntervalValue(2.4, 3.8),
        startSpeed: new IntervalValue(0.42, 0.72),
        startSize: new IntervalValue(isBrazier ? 0.30 : 0.20, isBrazier ? 0.48 : 0.34),
        startRotation: new IntervalValue(0, Math.PI * 2),
        startColor: new RandomColor(
          new QuarksVector4(0.10, 0.12, 0.15, 0.30),
          new QuarksVector4(0.17, 0.19, 0.23, 0.42),
        ),
        emissionOverTime: new ConstantValue(isBrazier ? 6.5 : 4.5),
        shape: new ConeEmitter({
          radius: isBrazier ? 0.16 : 0.08,
          angle: 0.28,
          thickness: 1,
        }),
        material: smokeMaterial,
        renderMode: RenderMode.BillBoard,
        renderOrder: 14,
        behaviors: [
          new SizeOverLife(
            new PiecewiseBezier([[new Bezier(0.65, 1.35, 2.05, 2.55), 0]]),
          ),
          new ColorOverLife(
            new Gradient(
              [
                [new QuarksVector3(0.15, 0.17, 0.20), 0],
                [new QuarksVector3(0.08, 0.10, 0.13), 1],
              ],
              [
                [0.0, 0.0],
                [0.85, 0.18],
                [0.52, 0.65],
                [0.0, 1.0],
              ],
            ),
          ),
          new Noise(
            new ConstantValue(0.36),
            new ConstantValue(0.28),
            new ConstantValue(0.42),
            new ConstantValue(0.18),
          ),
          new RotationOverLife(new IntervalValue(-0.35, 0.35)),
        ],
      })

      smokeSystem.emitter.name = `smoke-${light.id}`
      smokeSystem.emitter.position.set(baseX, baseY + 0.08, baseZ)
      // ConeEmitter emits along +Z; rotate -PI/2 around X to emit straight up (+Y)
      smokeSystem.emitter.rotation.x = -Math.PI / 2
      emittersGroup.add(smokeSystem.emitter)
      batchRenderer.addSystem(smokeSystem)
      systems.push(smokeSystem)

      // 2. Live HDR glowing embers/sparks rising into the night drizzle
      const emberSystem = new ParticleSystem({
        duration: 3.0,
        looping: true,
        prewarm: true,
        worldSpace: true,
        startLife: new IntervalValue(1.4, 2.7),
        startSpeed: new IntervalValue(0.62, 1.32),
        startSize: new IntervalValue(0.045, 0.095),
        startColor: new ColorRange(
          new QuarksVector4(1.85, 0.70, 0.18, 1.0),
          new QuarksVector4(2.45, 1.35, 0.38, 1.0),
        ),
        emissionOverTime: new ConstantValue(isBrazier ? 8.5 : 5.5),
        shape: new ConeEmitter({
          radius: isBrazier ? 0.14 : 0.06,
          angle: 0.42,
          thickness: 1,
        }),
        material: emberMaterial,
        renderMode: RenderMode.BillBoard,
        renderOrder: 15,
        behaviors: [
          new SizeOverLife(
            new PiecewiseBezier([[new Bezier(1.0, 0.88, 0.52, 0.0), 0]]),
          ),
          new ColorOverLife(
            new Gradient(
              [
                [new QuarksVector3(2.25, 1.25, 0.35), 0.0],
                [new QuarksVector3(1.65, 0.44, 0.09), 0.68],
                [new QuarksVector3(0.48, 0.12, 0.04), 1.0],
              ],
              [
                [0.0, 0.0],
                [1.0, 0.12],
                [0.85, 0.72],
                [0.0, 1.0],
              ],
            ),
          ),
          new Noise(
            new ConstantValue(0.75),
            new ConstantValue(0.45),
            new ConstantValue(0.62),
            new ConstantValue(0.0),
          ),
        ],
      })

      emberSystem.emitter.name = `embers-${light.id}`
      emberSystem.emitter.position.set(baseX, baseY + 0.04, baseZ)
      emberSystem.emitter.rotation.x = -Math.PI / 2
      emittersGroup.add(emberSystem.emitter)
      batchRenderer.addSystem(emberSystem)
      systems.push(emberSystem)
    }

    return {
      batchRenderer,
      emittersGroup,
      systems,
      smokeMaterial,
      emberMaterial,
      smokeTexture,
      emberTexture,
    }
  }, [lights, reducedMotion])

  useEffect(() => {
    if (!bundle) return
    return () => {
      for (const ps of bundle.systems) {
        bundle.batchRenderer.deleteSystem(ps)
        ps.dispose()
      }
      for (const batch of bundle.batchRenderer.batches) {
        batch.dispose()
      }
      bundle.batchRenderer.batches.length = 0
      bundle.batchRenderer.clear()
      bundle.emittersGroup.clear()
      bundle.smokeMaterial.dispose()
      bundle.emberMaterial.dispose()
      bundle.smokeTexture.dispose()
      bundle.emberTexture.dispose()
    }
  }, [bundle])

  useFrame((_, delta) => {
    if (reducedMotion || !bundle) return
    bundle.batchRenderer.update(Math.min(delta, 0.05))
  })

  if (!bundle) return null

  return (
    <group name="outskirts-quarks-vfx">
      <primitive object={bundle.batchRenderer} />
      <primitive object={bundle.emittersGroup} />
    </group>
  )
}
