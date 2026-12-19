import { Billboard } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, Color } from 'three'
import { useReducedMotion } from './Atmosphere'

const vertex = `
  varying vec2 v;
  void main() {
    v = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }`
const seal = `
  varying vec2 v;
  uniform float time;
  uniform vec3 tint;
  void main() {
    vec2 p = v*2.-1.;
    float r = length(p), a = atan(p.y,p.x);
    float pulse = .87+.13*sin(time*2.5);
    float line = abs(r-.46);
    float light = .45*exp(-4.*r*r)+.6*exp(-14.*line);
    light += .8*exp(-96.*line) + .52*exp(-100.*abs(r-.38));
    float marks = abs(fract(a*2.865+time*.15)-.5);
    light += (1.-smoothstep(.025,.11,marks))*step(.48,r)*step(r,.55)*.85;
    light += pow(max(0.,cos(a*3.-time*1.4)),6.) * exp(-48.*abs(r-.41));
    gl_FragColor = vec4(tint*light*pulse,1.);
  }`
// A soft plume with several winding, rising filaments.
const smoke = `
  varying vec2 v;
  uniform float time;
  uniform vec3 tint;
  void main() {
    float y = v.y, x = v.x-.5;
    float t = time*1.7 - y*7.;
    x += sin(t*.67)*y*.16+sin(t*1.7+x*8.)*.048;
    float swirl = .6+.4*sin(x*24.+y*6.+sin(t+x*19.)*2.);
    float plume = exp(-x*x*29.)*pow(1.-y,2.)*smoothstep(0.,.16,y);
    gl_FragColor = vec4(tint*plume*swirl*1.13,1.);
  }`
const sparksVertex = `
  uniform float time;
  varying float brightness;
  void main() {
    float f = fract(position.y + time*.34);
    float a = position.x+f*3.;
    vec3 p = vec3(cos(a)*position.z, .09+f*1.36, sin(a)*position.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
    brightness = sin(f*3.14159);
    gl_PointSize = 1. + brightness * 3.;
  }`
const sparksFragment = `
  varying float brightness;
  uniform vec3 tint;
  void main() {
    float k = max(0., 1.-2.*length(gl_PointCoord-.5));
    gl_FragColor = vec4((tint+vec3(.38,.29,.16))*k*brightness,1.);
  }`

export function PortalAura({ purple }: { purple: boolean }) {
  const reduced = useReducedMotion()
  const uniforms = useMemo(() => ({
    time: {value: 0},
    tint: {value: new Color(purple ? '#d675ff' : '#ff4430')},
  }), [purple])
  const sparks = useMemo(() => new BufferAttribute(Float32Array.from({ length: 90 }, (_, i) =>
    i%3 === 0 ? i*2.399 : i%3 === 1 ? (i*.618)%1 : .08+.28*((i*.315)%1)), 3), [])
  useFrame(({clock}) => { uniforms.time.value = reduced ? 0 : clock.elapsedTime })
  const fx = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending }
  return (
    <group name="portal-aura">
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.11,0]}>
        <planeGeometry args={[2.04,2.04]} />
        <shaderMaterial {...fx} vertexShader={vertex} fragmentShader={seal} />
      </mesh>
      <Billboard position={[0,.72,0]}>
        <mesh>
          <planeGeometry args={[1.24,1.64]} />
          <shaderMaterial {...fx} vertexShader={vertex} fragmentShader={smoke} />
        </mesh>
      </Billboard>
      <points frustumCulled={false}>
        <bufferGeometry><primitive object={sparks} attach="attributes-position" /></bufferGeometry>
        <shaderMaterial {...fx} vertexShader={sparksVertex} fragmentShader={sparksFragment} />
      </points>
    </group>
  )
}
