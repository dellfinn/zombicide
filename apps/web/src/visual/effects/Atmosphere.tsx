import { useCallback, useEffect, useMemo, useState } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { BoardBounds } from '../board'
import mist from './mist.glsl?raw'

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
  varying vec3 world;
  void main() {
    vec2 d = abs(world.xz) - halfBoard;
    float edge = max(d.x,d.y);
    float fade = smoothstep(-2.,.26,edge)*(1.-smoothstep(.26,1.5,edge));
    if (fade < .001) discard;
    vec3 p = world*.033 + vec3(.003*time,.0,.001*time);
    float w = texture(field,p).r*.65+texture(field,p*2.3).r*.35;
    gl_FragColor = vec4(.19,.28,.34, fade*(.06+.51*w*w));
  }`

const dustVertex = `
  uniform vec2 halfBoard;
  uniform float time;
  varying float visibility;
  void main() {
    float t = fract(position.y + time*.075);
    vec2 xz = position.xz * (halfBoard+vec2(3.5)) + .22*sin(time*.6+position.z*27.);
    vec3 p = vec3(xz.x,t*1.94,xz.y);
    visibility = sin(t*3.14159)*(.5+.38*sin(time*2.+position.x*33.));
    gl_PointSize = 1.5+visibility*2.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }`
const dustFragment = `
  varying float visibility;
  void main() {
    float f = max(0.,1.-length(gl_PointCoord-.5)*2.);
    gl_FragColor = vec4(1.,.65,.26,visibility*f);
  }`

export function Atmosphere({ bounds }: { bounds: BoardBounds }) {
  const invalidate = useThree(s => s.invalidate)
  const reduced = useReducedMotion()
  const dust = useMemo(() => new THREE.BufferAttribute(
    Float32Array.from({length: 3*190}, (_,i) => (Math.sin(i*147.22)*45938.25)%1), 3), [])
  const field = useMemo(noiseField, [])
  useEffect(() => () => field.dispose(), [field])
  const uniforms = useMemo(() => ({
    time: { value: 0 }, field: { value: field },
    halfBoard: { value: new THREE.Vector2(bounds.width/2 + .38, bounds.depth/2 + .38) },
  }), [field, bounds.width, bounds.depth])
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
    <mesh position={[0,-.41,0]} rotation={[-Math.PI/2,0,0]} renderOrder={10}>
      <planeGeometry args={[180,180]} />
      <shaderMaterial onBeforeRender={tick} uniforms={uniforms} vertexShader={worldVertex} fragmentShader={mist} />
    </mesh>
    <mesh position={[0,.22,0]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[bounds.width+4,bounds.depth+4]} />
      <shaderMaterial onBeforeRender={tick} transparent depthWrite={false} uniforms={uniforms} vertexShader={worldVertex} fragmentShader={veil} />
    </mesh>
    <points frustumCulled={false}>
      <bufferGeometry><primitive object={dust} attach="attributes-position" /></bufferGeometry>
      <shaderMaterial onBeforeRender={tick} transparent depthWrite={false} uniforms={uniforms} blending={THREE.AdditiveBlending}
        vertexShader={dustVertex} fragmentShader={dustFragment} />
    </points>
    </group>
  )
}
