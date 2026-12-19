import { useCallback, useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BoardBounds } from '../board'
import mist from './mist.glsl?raw'
import {
  OUTSKIRTS_MAX_LIGHTS,
  computeOutskirtsPlacements,
  extractOutskirtsLights,
} from './outskirtsLayout'
import { OUTSKIRTS_GROUND_Y } from './outskirtsMaterials'
import { OutskirtsRing } from './OutskirtsRing'

export function useReducedMotion() {
  const [media] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)'))
  const [reduce, setReduce] = useState(media.matches)
  useEffect(() => {
    const update = () => setReduce(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [media])
  return reduce
}

// R3F copies the initial uniforms into each material. Update the live uniform
// immediately before Three uploads it, including after a React re-render.
export function useShaderClock(reduced: boolean) {
  const clock = useThree(s => s.clock)
  return useCallback(function (this: THREE.ShaderMaterial) {
    this.uniforms.time.value = reduced ? 0 : clock.elapsedTime
  }, [clock, reduced])
}

// Local deterministic noise, independent of match RNG.
function noiseField() {
  const data = new Uint8Array(64 ** 3)
  let seed = 761
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const tex = new THREE.Data3DTexture(data, 64, 64, 64)
  tex.format = THREE.RedFormat
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

const worldVertex = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }`

const veil = `
  uniform highp sampler3D field;
  uniform float time;
  uniform vec2 halfBoard;
  uniform vec2 boardCenter;
  uniform float layerSeed;
  uniform float layerOpacity;
  varying vec3 world;
  void main() {
    vec2 d = abs(world.xz - boardCenter) - halfBoard;
    float edge = max(d.x, d.y);
    // Hug the board perimeter softly and extend across all outskirts 3D structures
    float innerFade = smoothstep(-0.35, 0.75, edge);
    float outerFade = 1.0 - smoothstep(7.5, 13.5, edge);
    float fade = innerFade * outerFade;
    if (fade < .002) discard;
    vec3 drift = vec3(.0032 * time * (1.0 + layerSeed * 0.2), layerSeed * 0.17, .0014 * time);
    vec3 p = world * (.029 + layerSeed * .004) + drift;
    float w = texture(field, p).r * .58 + texture(field, p * 2.2 - drift * 0.6).r * .42;
    float wisps = smoothstep(.32, .82, w);
    float alpha = fade * layerOpacity * (.08 + .62 * wisps * wisps);
    gl_FragColor = vec4(.16, .24, .30, alpha);
  }`

const dustVertex = `
  uniform vec2 halfBoard;
  uniform vec2 boardCenter;
  uniform float time;
  varying float visibility;
  varying float emberMix;
  void main() {
    float t = fract(position.y + time * .062);
    vec2 offset = position.xz * (halfBoard + vec2(4.2));
    vec2 xz = boardCenter + offset + vec2(
      .26 * sin(time * .52 + position.z * 23.),
      .18 * cos(time * .44 + position.x * 19.)
    );
    vec3 p = vec3(xz.x, t * 2.15, xz.y);
    float pulse = .52 + .36 * sin(time * 2.1 + position.x * 31.);
    visibility = sin(t * 3.14159) * pulse;
    emberMix = step(.58, fract(position.x * 19.7 + position.z * 7.3));
    gl_PointSize = mix(1.3, 2.2, emberMix) + visibility * 1.65;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }`

const dustFragment = `
  varying float visibility;
  varying float emberMix;
  void main() {
    float f = max(0., 1. - length(gl_PointCoord - .5) * 2.);
    vec3 ash = vec3(.48, .54, .60);
    vec3 ember = vec3(1.0, .55, .20);
    vec3 col = mix(ash, ember, emberMix);
    float alpha = visibility * f * mix(.34, .78, emberMix);
    gl_FragColor = vec4(col, alpha);
  }`

export function Atmosphere({ bounds }: { bounds: BoardBounds }) {
  const invalidate = useThree(s => s.invalidate)
  const reduced = useReducedMotion()
  const dust = useMemo(() => new THREE.BufferAttribute(
    Float32Array.from({ length: 3 * 165 }, (_, i) => (Math.sin(i * 147.22) * 45938.25) % 1), 3), [])
  const field = useMemo(noiseField, [])
  useEffect(() => () => field.dispose(), [field])

  const placements = useMemo(() => computeOutskirtsPlacements(bounds), [bounds])
  const lights = useMemo(() => extractOutskirtsLights(placements), [placements])

  const torchPositions = useMemo(() => {
    const arr: THREE.Vector3[] = []
    for (let i = 0; i < OUTSKIRTS_MAX_LIGHTS; i++) {
      const lt = lights[i]
      arr.push(
        lt
          ? new THREE.Vector3(lt.position[0], lt.position[1], lt.position[2])
          : new THREE.Vector3(0, -100, 0),
      )
    }
    return arr
  }, [lights])

  const uniforms = useMemo(() => ({
    time: { value: 0 },
    field: { value: field },
    halfBoard: { value: new THREE.Vector2(bounds.width / 2, bounds.depth / 2) },
    boardCenter: { value: new THREE.Vector2(bounds.center[0], bounds.center[2]) },
    uTorchPos: { value: torchPositions },
    uTorchCount: { value: lights.length },
  }), [field, bounds.width, bounds.depth, bounds.center, torchPositions, lights.length])

  const fogLayers = useMemo(() => [
    { key: 'low',  y: 0.16, seed: 0.0, opacity: 0.62 },
    { key: 'mid',  y: 0.72, seed: 1.7, opacity: 0.42 },
    { key: 'high', y: 1.38, seed: 3.3, opacity: 0.24 },
  ].map((layer) => ({
    ...layer,
    uniforms: {
      time: { value: 0 },
      field: { value: field },
      halfBoard: { value: new THREE.Vector2(bounds.width / 2, bounds.depth / 2) },
      boardCenter: { value: new THREE.Vector2(bounds.center[0], bounds.center[2]) },
      layerSeed: { value: layer.seed },
      layerOpacity: { value: layer.opacity },
    },
  })), [field, bounds.width, bounds.depth, bounds.center])

  // Preserve demand rendering. Only wake the scene at 24 Hz for ambient motion.
  useEffect(() => {
    if (reduced) return
    const timer = window.setInterval(() => {
      if (!document.hidden) invalidate()
    }, 1000 / 24)
    return () => window.clearInterval(timer)
  }, [invalidate, reduced])
  const tick = useShaderClock(reduced)

  return (
    <group name="twilight">
      <mesh position={[bounds.center[0], OUTSKIRTS_GROUND_Y, bounds.center[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[180, 180]} />
        <shaderMaterial key={mist} onBeforeRender={tick} uniforms={uniforms} vertexShader={worldVertex} fragmentShader={mist} />
      </mesh>
      {fogLayers.map((layer) => (
        <mesh
          key={layer.key}
          position={[bounds.center[0], layer.y, bounds.center[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={12}
        >
          <planeGeometry args={[bounds.width + 26, bounds.depth + 26]} />
          <shaderMaterial
            key={`${veil}-${layer.key}`}
            onBeforeRender={tick}
            transparent
            depthWrite={false}
            uniforms={layer.uniforms}
            vertexShader={worldVertex}
            fragmentShader={veil}
          />
        </mesh>
      ))}
      <points frustumCulled={false}>
        <bufferGeometry><primitive object={dust} attach="attributes-position" /></bufferGeometry>
        <shaderMaterial key={dustFragment} onBeforeRender={tick} transparent depthWrite={false} uniforms={uniforms} blending={THREE.AdditiveBlending}
          vertexShader={dustVertex} fragmentShader={dustFragment} />
      </points>
      <OutskirtsRing bounds={bounds} placements={placements} reducedMotion={reduced} />
    </group>
  )
}
