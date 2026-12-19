import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { BoardBounds } from '../board'
import { computeBoardClearance, fnv1a32 } from './outskirtsLayout'
import { OUTSKIRTS_GROUND_Y } from './outskirtsMaterials'

export interface PuddlePlacement {
  readonly id: string
  readonly position: readonly [number, number, number]
  readonly radius: number
  readonly rotationY: number
  readonly aspectRatio: number
  readonly seedOffset: number
}

export interface WeatherAndPuddlesProps {
  readonly bounds: BoardBounds
  readonly seed?: number
  readonly reducedMotion?: boolean
}

export const PUDDLE_Y_OFFSET = 0.006
export const PUDDLE_MIN_COUNT = 8
export const PUDDLE_MAX_COUNT = 14
export const PUDDLE_MIN_RADIUS = 0.65
export const PUDDLE_MAX_RADIUS = 1.55
export const PUDDLE_MIN_BOARD_CLEARANCE = 0.4

const RAIN_DROP_COUNT = 160
const RAIN_TILT_RAD = (12 * Math.PI) / 180
const RAIN_WIND_YAW = 0.35
const RAIN_CEILING_Y = 13.5
const RAIN_MARGIN = 6.0

function hashUnit(key: string, seed: number): number {
  return (fnv1a32(key, seed) & 0x00ffffff) / 0x01000000
}

function hashRange(key: string, seed: number, min: number, max: number): number {
  return min + (max - min) * hashUnit(key, seed)
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000
}

function clampOutsideBoard(
  x: number,
  z: number,
  bounds: BoardBounds,
  minClearance: number,
): readonly [number, number] {
  const clearance = computeBoardClearance(x, z, bounds)
  if (clearance >= minClearance) {
    return [x, z]
  }
  const cx = bounds.center[0]
  const cz = bounds.center[2]
  const vx = x - cx
  const vz = z - cz
  const halfW = Math.max(bounds.width / 2, 0.001)
  const halfD = Math.max(bounds.depth / 2, 0.001)

  if (Math.abs(vx) / halfW >= Math.abs(vz) / halfD) {
    const signX = vx >= 0 ? 1 : -1
    return [signX > 0 ? bounds.maxX + minClearance : bounds.minX - minClearance, z]
  }
  const signZ = vz >= 0 ? 1 : -1
  return [x, signZ > 0 ? bounds.maxZ + minClearance : bounds.minZ - minClearance]
}

/**
 * Computes 8..14 deterministic dark-puddle placements around the board perimeter
 * (FNV-1a, zero Math.random). Every puddle sits outside the board rectangle with
 * safe clearance (>= 0.4u even from the puddle edge) at y = OUTSKIRTS_GROUND_Y + 0.006.
 */
export function computePuddlePlacements(
  bounds: BoardBounds,
  seed = 2048,
): readonly PuddlePlacement[] {
  const baseSeed = fnv1a32(
    `puddles:${bounds.cols}x${bounds.rows}:${bounds.width.toFixed(2)}:${bounds.depth.toFixed(2)}:${seed}`,
    seed,
  )

  const perimeter = 2 * (bounds.width + bounds.depth)
  const perimeterCount = Math.round(perimeter / 4.2)
  const jitterCount = (baseSeed % 3) - 1
  const count = Math.max(
    PUDDLE_MIN_COUNT,
    Math.min(PUDDLE_MAX_COUNT, perimeterCount + jitterCount),
  )

  const puddleY = roundCoord(OUTSKIRTS_GROUND_Y + PUDDLE_Y_OFFSET)
  const placements: PuddlePlacement[] = []
  const sides = 4

  for (let i = 0; i < count; i++) {
    const key = `puddle_${i}`
    const radius = roundCoord(hashRange(`${key}:r`, baseSeed, PUDDLE_MIN_RADIUS, PUDDLE_MAX_RADIUS))
    const aspectRatio = roundCoord(hashRange(`${key}:a`, baseSeed, 0.76, 1.0))
    const rotationY = roundCoord(hashRange(`${key}:rot`, baseSeed, 0, Math.PI * 2))
    const seedOffset = roundCoord(hashRange(`${key}:so`, baseSeed, 0, 100))

    // Distribute evenly around N/E/S/W sides with deterministic along-edge and outward offsets
    const side = (i + (baseSeed % sides)) % sides
    const sideSlot = Math.floor(i / sides)
    const slotsOnSide = Math.max(1, Math.ceil((count - (i % sides)) / sides))
    const baseT = (sideSlot + 0.5) / slotsOnSide
    const t = Math.max(0.06, Math.min(0.94, baseT + hashRange(`${key}:t`, baseSeed, -0.14, 0.14)))

    const minCenterClearance = radius + PUDDLE_MIN_BOARD_CLEARANCE + 0.15
    const bandOut = hashRange(`${key}:out`, baseSeed, minCenterClearance, minCenterClearance + 2.45)

    let rawX = bounds.center[0]
    let rawZ = bounds.center[2]

    if (side === 0) {
      // North street
      rawX = bounds.minX - 1.2 + (bounds.width + 2.4) * t
      rawZ = bounds.minZ - bandOut
    } else if (side === 1) {
      // East street
      rawX = bounds.maxX + bandOut
      rawZ = bounds.minZ - 1.2 + (bounds.depth + 2.4) * t
    } else if (side === 2) {
      // South street
      rawX = bounds.minX - 1.2 + (bounds.width + 2.4) * t
      rawZ = bounds.maxZ + bandOut
    } else {
      // West street
      rawX = bounds.minX - bandOut
      rawZ = bounds.minZ - 1.2 + (bounds.depth + 2.4) * t
    }

    // Light anti-overlap nudge against existing puddles
    for (const prev of placements) {
      const dx = rawX - prev.position[0]
      const dz = rawZ - prev.position[2]
      const dist = Math.hypot(dx, dz)
      const minDist = (radius + prev.radius) * 0.92
      if (dist < minDist) {
        const push = minDist - dist + 0.18
        const angle = dist > 1e-4 ? Math.atan2(dz, dx) : hashRange(`${key}:ang`, baseSeed, 0, Math.PI * 2)
        rawX += Math.cos(angle) * push
        rawZ += Math.sin(angle) * push
      }
    }

    const [safeX, safeZ] = clampOutsideBoard(rawX, rawZ, bounds, minCenterClearance)

    placements.push({
      id: key,
      position: [roundCoord(safeX), puddleY, roundCoord(safeZ)],
      radius,
      rotationY,
      aspectRatio,
      seedOffset,
    })
  }

  return placements
}

interface RainDropState {
  x: number
  y: number
  z: number
  speed: number
  lengthScale: number
}

function createPuddleMaterial(timeUniform: { value: number }): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: '#19222e',
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec2 vPuddleUv;
         varying vec3 vPuddleWorld;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
         vPuddleUv = uv;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vPuddleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying vec2 vPuddleUv;
         varying vec3 vPuddleWorld;

         float puddleHash(vec2 p) {
           return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
         }

         float puddleRippleLayer(vec2 worldXZ, float time, float scale, float speed) {
           vec2 g = worldXZ * scale;
           vec2 id = floor(g);
           vec2 f = fract(g) - 0.5;
           float rnd = puddleHash(id);
           vec2 center = vec2(puddleHash(id + 13.7), puddleHash(id + 47.3)) - 0.5;
           center *= 0.48;
           float phase = fract(time * speed + rnd * 6.2831);
           float d = length(f - center);
           float ringRadius = phase * 0.46;
           float ringWidth = 0.036;
           float ring = 1.0 - smoothstep(0.0, ringWidth, abs(d - ringRadius));
           float fade = (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
           return ring * fade;
         }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         vec2 _pLocal = vPuddleUv * 2.0 - 1.0;
         float _pDist = length(_pLocal);
         float _pAng = atan(_pLocal.y, _pLocal.x);
         float _wSeed = vPuddleWorld.x * 0.43 + vPuddleWorld.z * 0.37;
         float _edgeNoise = 0.13 * sin(_pAng * 3.0 + _wSeed)
                          + 0.08 * cos(_pAng * 5.0 - _wSeed * 1.4)
                          + 0.05 * sin(_pAng * 7.0 + _wSeed * 2.1);
         float _pMask = 1.0 - smoothstep(0.60 + _edgeNoise, 0.96 + _edgeNoise, _pDist);
         if (_pMask < 0.01) discard;

         float _rip1 = puddleRippleLayer(vPuddleWorld.xz, uTime, 1.35, 0.58);
         float _rip2 = puddleRippleLayer(vPuddleWorld.xz + vec2(3.7, -2.1), uTime, 1.85, 0.72);
         float _rip3 = puddleRippleLayer(vPuddleWorld.xz + vec2(-5.3, 4.4), uTime, 2.35, 0.86);
         float _ripples = clamp(_rip1 * 0.7 + _rip2 * 0.55 + _rip3 * 0.45, 0.0, 1.0);
         roughnessFactor = clamp(roughnessFactor + _ripples * 0.16, 0.06, 0.32);`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
         // Subtle moonlight sheen + raindrop impact ring glisten on dark gothic water
         vec3 _moonTint = vec3(0.36, 0.48, 0.62);
         gl_FragColor.rgb += _moonTint * _ripples * 0.24 * _pMask;
         gl_FragColor.a = _pMask * (0.72 + _ripples * 0.14);`,
      )
  }

  mat.customProgramCacheKey = () => 'poe-reflective-puddle-v1'
  return mat
}

function noopRaycast() {
  return null
}

/**
 * Path of Exile dark gothic weather layer:
 * - 8..14 deterministic reflective puddles around the board perimeter with animated raindrop ripples
 * - Subtle diagonal drizzle (~12° tilt, ~160 streaks) that preserves full tactical board readability
 */
export function WeatherAndPuddles({
  bounds,
  seed = 2048,
  reducedMotion = false,
}: WeatherAndPuddlesProps) {
  const puddles = useMemo(() => computePuddlePlacements(bounds, seed), [bounds, seed])

  const timeUniform = useMemo(() => ({ value: 0 }), [])
  const puddleGeometry = useMemo(() => new THREE.CircleGeometry(1, 36), [])
  const puddleMaterial = useMemo(() => createPuddleMaterial(timeUniform), [timeUniform])

  useEffect(() => {
    return () => {
      puddleGeometry.dispose()
      puddleMaterial.dispose()
    }
  }, [puddleGeometry, puddleMaterial])

  // Drizzle InstancedMesh resources
  const rainMeshRef = useRef<THREE.InstancedMesh | null>(null)
  const rainGeometry = useMemo(
    () => new THREE.CylinderGeometry(0.0045, 0.0085, 0.56, 4, 1, true),
    [],
  )
  const rainMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#9cb8d4',
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )

  useEffect(() => {
    return () => {
      rainGeometry.dispose()
      rainMaterial.dispose()
    }
  }, [rainGeometry, rainMaterial])

  const rainExtent = useMemo(() => {
    const minX = bounds.minX - RAIN_MARGIN
    const maxX = bounds.maxX + RAIN_MARGIN
    const minZ = bounds.minZ - RAIN_MARGIN
    const maxZ = bounds.maxZ + RAIN_MARGIN
    return {
      minX,
      maxX,
      spanX: maxX - minX,
      minZ,
      maxZ,
      spanZ: maxZ - minZ,
    }
  }, [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ])

  const dropsRef = useRef<RainDropState[]>([])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  // Initialize deterministic raindrop positions & fall speeds
  useEffect(() => {
    const dropSeed = fnv1a32(`drizzle:${seed}:${bounds.cols}x${bounds.rows}`, seed)
    const drops: RainDropState[] = []
    for (let i = 0; i < RAIN_DROP_COUNT; i++) {
      const k = `drop_${i}`
      drops.push({
        x: hashRange(`${k}:x`, dropSeed, rainExtent.minX, rainExtent.maxX),
        y: hashRange(`${k}:y`, dropSeed, OUTSKIRTS_GROUND_Y, RAIN_CEILING_Y),
        z: hashRange(`${k}:z`, dropSeed, rainExtent.minZ, rainExtent.maxZ),
        speed: hashRange(`${k}:s`, dropSeed, 11.5, 15.8),
        lengthScale: hashRange(`${k}:l`, dropSeed, 0.75, 1.35),
      })
    }
    dropsRef.current = drops
  }, [rainExtent, seed, bounds.cols, bounds.rows])

  // Precomputed diagonal velocity direction (~12° inclination)
  const rainDir = useMemo(() => {
    const sinT = Math.sin(RAIN_TILT_RAD)
    const cosT = Math.cos(RAIN_TILT_RAD)
    const dirX = sinT * Math.cos(RAIN_WIND_YAW)
    const dirY = -cosT
    const dirZ = sinT * Math.sin(RAIN_WIND_YAW)
    const up = new THREE.Vector3(0, 1, 0)
    const fallVec = new THREE.Vector3(-dirX, -dirY, -dirZ).normalize()
    const quat = new THREE.Quaternion().setFromUnitVectors(up, fallVec)
    return { dirX, dirY, dirZ, quat }
  }, [])

  useFrame((state, delta) => {
    if (reducedMotion) {
      timeUniform.value = 0
      return
    }

    timeUniform.value = state.clock.elapsedTime

    const mesh = rainMeshRef.current
    const drops = dropsRef.current
    if (!mesh || drops.length === 0) return

    const dt = Math.min(delta, 0.05)
    const heightSpan = RAIN_CEILING_Y - OUTSKIRTS_GROUND_Y

    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]
      const step = d.speed * dt
      d.x += rainDir.dirX * step
      d.y += rainDir.dirY * step
      d.z += rainDir.dirZ * step

      if (d.y < OUTSKIRTS_GROUND_Y) {
        d.y += heightSpan
      }
      if (d.x > rainExtent.maxX) d.x -= rainExtent.spanX
      else if (d.x < rainExtent.minX) d.x += rainExtent.spanX
      if (d.z > rainExtent.maxZ) d.z -= rainExtent.spanZ
      else if (d.z < rainExtent.minZ) d.z += rainExtent.spanZ

      dummy.position.set(d.x, d.y, d.z)
      dummy.quaternion.copy(rainDir.quat)
      dummy.scale.set(1, d.lengthScale, 1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }

    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group name="weather-and-puddles">
      <group name="reflective-puddles">
        {puddles.map((puddle) => (
          <mesh
            key={puddle.id}
            name={puddle.id}
            geometry={puddleGeometry}
            material={puddleMaterial}
            position={[puddle.position[0], puddle.position[1], puddle.position[2]]}
            rotation={[-Math.PI / 2, 0, puddle.rotationY]}
            scale={[puddle.radius, puddle.radius * puddle.aspectRatio, 1]}
            receiveShadow
            renderOrder={4}
            raycast={noopRaycast}
          />
        ))}
      </group>

      {!reducedMotion && (
        <instancedMesh
          ref={rainMeshRef}
          name="diagonal-drizzle"
          args={[rainGeometry, rainMaterial, RAIN_DROP_COUNT]}
          frustumCulled={false}
          renderOrder={16}
          raycast={noopRaycast}
        />
      )}
    </group>
  )
}
