import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BoardBounds, ZoneWorldBounds } from '../board'
import { TABLETOP_SURFACE_Y } from './types'
import {
  BOARD_DECAL_Y_OFFSET,
  computeBoardDecals,
  fnv1a32,
  type BoardDecalKind,
} from './boardDecalsLayout'

export interface BoardDecalsLayerProps {
  readonly bounds: BoardBounds
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>
  readonly spawnZones: readonly string[]
  readonly beaconZones?: readonly string[]
  readonly seed?: number | string
}

interface DecalMaterialProfile {
  readonly roughness: number
  readonly metalness: number
}

const DECAL_MATERIAL_PROFILES: Readonly<Record<BoardDecalKind, DecalMaterialProfile>> = {
  blood_stain: { roughness: 0.45, metalness: 0.04 },
  soot_scorch: { roughness: 0.95, metalness: 0.0 },
  moss_patch: { roughness: 0.90, metalness: 0.0 },
  stone_crack: { roughness: 0.88, metalness: 0.0 },
}

const ALL_DECAL_KINDS: readonly BoardDecalKind[] = [
  'blood_stain',
  'soot_scorch',
  'moss_patch',
  'stone_crack',
]

interface CachedDecalTexture {
  readonly texture: THREE.CanvasTexture
  refCount: number
}

const decalTextureCache = new Map<BoardDecalKind, CachedDecalTexture>()

function unitHash(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000
}

function drawOrganicRadialBlot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  innerColor: string,
  midColor: string,
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.scale(1, ry / Math.max(rx, 0.001))
  const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx)
  grad.addColorStop(0, innerColor)
  grad.addColorStop(0.58, midColor)
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, rx, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function buildDecalCanvasTexture(kind: BoardDecalKind): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, size, size)
  const center = size * 0.5

  if (kind === 'blood_stain') {
    const seed = 701
    // Core dried coagulated pool (dark oxidized crimson-brown)
    for (let i = 0; i < 9; i++) {
      const ang = unitHash(`b:a:${i}`, seed) * Math.PI * 2
      const dist = unitHash(`b:d:${i}`, seed) * 26
      const rx = 28 + unitHash(`b:rx:${i}`, seed) * 34
      const ry = 22 + unitHash(`b:ry:${i}`, seed) * 28
      const rot = unitHash(`b:r:${i}`, seed) * Math.PI
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        rx,
        ry,
        rot,
        'rgba(48, 8, 9, 0.88)',
        'rgba(78, 14, 15, 0.48)',
      )
    }
    // Darker coagulated heart
    drawOrganicRadialBlot(
      ctx,
      center - 5,
      center + 4,
      36,
      28,
      0.4,
      'rgba(28, 4, 5, 0.85)',
      'rgba(46, 7, 8, 0.35)',
    )
    // Irregular peripheral droplets & drag smears
    for (let i = 0; i < 24; i++) {
      const ang = unitHash(`bd:a:${i}`, seed) * Math.PI * 2
      const dist = 36 + unitHash(`bd:d:${i}`, seed) * 62
      const rx = 3.5 + unitHash(`bd:rx:${i}`, seed) * 11
      const ry = 2.5 + unitHash(`bd:ry:${i}`, seed) * 7
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        rx,
        ry,
        ang,
        'rgba(58, 10, 11, 0.78)',
        'rgba(82, 16, 16, 0.25)',
      )
    }
  } else if (kind === 'soot_scorch') {
    const seed = 809
    // Diffuse outer ash halo
    drawOrganicRadialBlot(
      ctx,
      center,
      center,
      104,
      96,
      0.3,
      'rgba(22, 18, 16, 0.65)',
      'rgba(34, 28, 24, 0.24)',
    )
    // Irregular charred lobes
    for (let i = 0; i < 12; i++) {
      const ang = unitHash(`s:a:${i}`, seed) * Math.PI * 2
      const dist = unitHash(`s:d:${i}`, seed) * 34
      const rx = 24 + unitHash(`s:rx:${i}`, seed) * 42
      const ry = 18 + unitHash(`s:ry:${i}`, seed) * 32
      const rot = unitHash(`s:r:${i}`, seed) * Math.PI
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        rx,
        ry,
        rot,
        'rgba(10, 9, 9, 0.78)',
        'rgba(24, 20, 18, 0.32)',
      )
    }
    // Fine ash speckles
    for (let i = 0; i < 36; i++) {
      const ang = unitHash(`sp:a:${i}`, seed) * Math.PI * 2
      const dist = 16 + unitHash(`sp:d:${i}`, seed) * 78
      const r = 1.5 + unitHash(`sp:r:${i}`, seed) * 4.5
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        r,
        r * 0.85,
        0,
        'rgba(15, 13, 12, 0.6)',
        'rgba(28, 24, 21, 0.15)',
      )
    }
  } else if (kind === 'moss_patch') {
    const seed = 919
    // Damp gothic desaturated moss tufts
    for (let i = 0; i < 16; i++) {
      const ang = unitHash(`m:a:${i}`, seed) * Math.PI * 2
      const dist = unitHash(`m:d:${i}`, seed) * 52
      const rx = 18 + unitHash(`m:rx:${i}`, seed) * 34
      const ry = 14 + unitHash(`m:ry:${i}`, seed) * 28
      const rot = unitHash(`m:r:${i}`, seed) * Math.PI
      const darkTone = i % 2 === 0
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        rx,
        ry,
        rot,
        darkTone ? 'rgba(26, 40, 24, 0.78)' : 'rgba(38, 56, 32, 0.72)',
        darkTone ? 'rgba(20, 30, 19, 0.28)' : 'rgba(31, 45, 26, 0.24)',
      )
    }
    // Micro lichen & mossy grain
    for (let i = 0; i < 48; i++) {
      const ang = unitHash(`mg:a:${i}`, seed) * Math.PI * 2
      const dist = unitHash(`mg:d:${i}`, seed) * 80
      const r = 2 + unitHash(`mg:r:${i}`, seed) * 6.5
      drawOrganicRadialBlot(
        ctx,
        center + Math.cos(ang) * dist,
        center + Math.sin(ang) * dist,
        r,
        r * 0.8,
        ang,
        'rgba(46, 64, 38, 0.58)',
        'rgba(26, 38, 22, 0.14)',
      )
    }
  } else {
    // stone_crack: branching fissures radiating from an impact/stress center
    const seed = 1031
    // Subtle dark dust shadow under fracture
    drawOrganicRadialBlot(
      ctx,
      center,
      center,
      68,
      58,
      0.5,
      'rgba(12, 13, 16, 0.34)',
      'rgba(18, 20, 24, 0.10)',
    )

    const drawBranch = (
      startX: number,
      startY: number,
      angle: number,
      length: number,
      width: number,
      depth: number,
      branchKey: string,
    ) => {
      const segments = 5
      let x = startX
      let y = startY
      let curAng = angle

      for (let s = 0; s < segments; s++) {
        const segLen = (length / segments) * (0.75 + unitHash(`${branchKey}:l:${s}`, seed) * 0.5)
        curAng += (unitHash(`${branchKey}:da:${s}`, seed) - 0.5) * 0.58
        const nx = x + Math.cos(curAng) * segLen
        const ny = y + Math.sin(curAng) * segLen

        // Keep strictly inside circular mask so edges never clip squarely
        const distFromCenter = Math.hypot(nx - center, ny - center)
        if (distFromCenter > size * 0.44) break

        const fade = Math.max(0.15, 1 - s / segments)

        // Subtle chipped light edge
        ctx.strokeStyle = `rgba(68, 72, 78, ${(0.22 * fade).toFixed(3)})`
        ctx.lineWidth = Math.max(1, width * fade + 1.1)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(x + 1.1, y + 1.1)
        ctx.lineTo(nx + 1.1, ny + 1.1)
        ctx.stroke()

        // Deep fissure crevice
        ctx.strokeStyle = `rgba(9, 10, 12, ${(0.92 * fade).toFixed(3)})`
        ctx.lineWidth = Math.max(0.9, width * fade)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(nx, ny)
        ctx.stroke()

        if (depth > 0 && s >= 1 && s <= 3 && unitHash(`${branchKey}:sp:${s}`, seed) > 0.42) {
          const forkSign = unitHash(`${branchKey}:fs:${s}`, seed) > 0.5 ? 1 : -1
          const forkAngle = curAng + forkSign * (0.45 + unitHash(`${branchKey}:fa:${s}`, seed) * 0.45)
          drawBranch(
            nx,
            ny,
            forkAngle,
            length * 0.52,
            width * 0.62,
            depth - 1,
            `${branchKey}:f${s}`,
          )
        }

        x = nx
        y = ny
      }
    }

    const primaryArms = 5
    for (let i = 0; i < primaryArms; i++) {
      const baseAngle =
        (i / primaryArms) * Math.PI * 2 + (unitHash(`c:a:${i}`, seed) - 0.5) * 0.45
      const armLen = 58 + unitHash(`c:len:${i}`, seed) * 38
      drawBranch(center, center, baseAngle, armLen, 2.8, 1, `arm:${i}`)
    }
  }

  // Soft circular vignette mask to guarantee zero hard square edges
  ctx.globalCompositeOperation = 'destination-in'
  const maskGrad = ctx.createRadialGradient(
    center,
    center,
    size * 0.24,
    center,
    center,
    size * 0.49,
  )
  maskGrad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  maskGrad.addColorStop(0.72, 'rgba(255, 255, 255, 0.85)')
  maskGrad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = maskGrad
  ctx.fillRect(0, 0, size, size)
  ctx.globalCompositeOperation = 'source-over'

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.needsUpdate = true
  return texture
}

function acquireDecalTextures(): Partial<Record<BoardDecalKind, THREE.CanvasTexture>> {
  const result: Partial<Record<BoardDecalKind, THREE.CanvasTexture>> = {}
  for (const kind of ALL_DECAL_KINDS) {
    const existing = decalTextureCache.get(kind)
    if (existing) {
      existing.refCount += 1
      result[kind] = existing.texture
      continue
    }
    const created = buildDecalCanvasTexture(kind)
    if (created) {
      decalTextureCache.set(kind, { texture: created, refCount: 1 })
      result[kind] = created
    }
  }
  return result
}

function releaseDecalTextures(): void {
  for (const kind of ALL_DECAL_KINDS) {
    const entry = decalTextureCache.get(kind)
    if (!entry) continue
    entry.refCount -= 1
    if (entry.refCount <= 0) {
      entry.texture.dispose()
      decalTextureCache.delete(kind)
    }
  }
}

/**
 * Renders procedural PBR environmental storytelling decals (dried blood, soot scorches,
 * damp moss, and stone cracks) flush with the board surface.
 */
export function BoardDecalsLayer({
  bounds,
  zoneBoundsById,
  spawnZones,
  beaconZones,
  seed,
}: BoardDecalsLayerProps): React.JSX.Element {
  const decals = useMemo(
    () =>
      computeBoardDecals({
        bounds,
        zoneBoundsById,
        spawnZones,
        beaconZones,
        seed,
      }),
    [bounds, zoneBoundsById, spawnZones, beaconZones, seed],
  )

  const textures = useMemo(() => acquireDecalTextures(), [])
  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1), [])

  useEffect(() => {
    return () => {
      releaseDecalTextures()
      geometry.dispose()
    }
  }, [geometry])

  const decalY = TABLETOP_SURFACE_Y + BOARD_DECAL_Y_OFFSET

  return (
    <group name="board-decals-layer">
      {decals.map((decal) => {
        const map = textures[decal.kind]
        if (!map) return null
        const profile = DECAL_MATERIAL_PROFILES[decal.kind]
        return (
          <mesh
            key={decal.id}
            name={`board-decal-${decal.id}`}
            geometry={geometry}
            position={[decal.position[0], decalY, decal.position[2]]}
            rotation={[-Math.PI / 2, 0, decal.rotationY]}
            scale={[decal.scale[0], decal.scale[1], 1]}
            receiveShadow
            castShadow={false}
          >
            <meshStandardMaterial
              map={map}
              transparent
              opacity={decal.opacity}
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-2}
              polygonOffsetUnits={-2}
              roughness={profile.roughness}
              metalness={profile.metalness}
            />
          </mesh>
        )
      })}
    </group>
  )
}
