import { Billboard } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  NormalBlending,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three'
import { useReducedMotion, useShaderClock } from './Atmosphere'
import {
  SPAWN_SEAL_SPARK_COUNT,
  SPAWN_SEAL_TEXTURE_URL,
  computeSpawnSealMetrics,
  generateSpawnSparkSeeds,
  getSpawnSealPalette,
  type SpawnMarkerColor,
} from './spawnSealConfig'
import { DEFAULT_TILE_SIZE, type SpawnZoneVariant } from './types'

export interface PortalAuraProps {
  /** Compatibilidade legada: força variante roxa (necromante). */
  readonly purple?: boolean
  readonly variant?: SpawnZoneVariant
  readonly color?: SpawnMarkerColor
  readonly active?: boolean
  readonly tileSize?: number
  readonly zoneBounds?: { readonly width: number; readonly depth: number }
  readonly animate?: boolean
}

let cachedSealTexture: Texture | null = null
let sealTexturePromise: Promise<Texture | null> | null = null

function loadSpawnSealTexture(): Promise<Texture | null> {
  if (cachedSealTexture) return Promise.resolve(cachedSealTexture)
  if (sealTexturePromise) return sealTexturePromise

  sealTexturePromise = new Promise((resolve) => {
    const loader = new TextureLoader()
    loader.load(
      SPAWN_SEAL_TEXTURE_URL,
      (texture) => {
        texture.colorSpace = SRGBColorSpace
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.anisotropy = 8
        texture.needsUpdate = true
        cachedSealTexture = texture
        resolve(texture)
      },
      undefined,
      () => {
        resolve(null)
      },
    )
  })
  return sealTexturePromise
}

const quadVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const sealFragment = `
  varying vec2 vUv;
  uniform float time;
  uniform sampler2D uSealMap;
  uniform float uHasMap;
  uniform float uActive;
  uniform float uUseNative;
  uniform vec3 uSealTint;
  uniform vec3 uGlowColor;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    // Pulso orgânico suave + onda arcana sutil percorrendo o anel de runas
    float breathe = 0.90 + 0.10 * sin(time * 2.1);
    float runeSweep = 0.88 + 0.12 * sin(a * 4.0 - time * 1.45);
    float ringBand = smoothstep(0.46, 0.62, r) * (1.0 - smoothstep(0.84, 0.96, r));
    float energy = mix(breathe, breathe * runeSweep, ringBand * 0.85);

    // Halo difuso sobre as pedras do chão ao redor do selo
    float groundGlow = exp(-3.4 * r * r) * 0.24 * breathe;

    if (uHasMap > 0.5) {
      vec4 tex = texture2D(uSealMap, vUv);
      float lum = max(tex.r, max(tex.g, tex.b));

      if (uActive < 0.5) {
        // Estado inativo: runa gravada e apagada sobre o piso
        float alpha = tex.a * 0.38;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uSealTint * (0.45 + 0.55 * lum), alpha);
        return;
      }

      // Preserva as cores quentes fotográficas de fogo para o selo vermelho padrão;
      // recolora fielmente para necromante / azul / verde mantendo núcleos incandescentes.
      vec3 recolored = uSealTint * (lum * 1.15) + vec3(pow(lum, 3.0) * 0.42);
      vec3 sealCol = mix(recolored, tex.rgb * 1.24, uUseNative);

      // Enfatiza o brilho quente nas pontas cardeais e runas
      vec3 finalCol = sealCol * energy + uGlowColor * groundGlow;
      float alpha = clamp(max(tex.a, groundGlow * 1.6), 0.0, 1.0);
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(finalCol, alpha);
      return;
    }

    // Fallback procedural discreto enquanto a textura carrega
    float ring1 = exp(-72.0 * abs(r - 0.66));
    float ring2 = exp(-88.0 * abs(r - 0.54));
    float fallbackLight = (ring1 * 0.9 + ring2 * 0.65 + groundGlow) * energy;
    if (uActive < 0.5) {
      gl_FragColor = vec4(uSealTint * 0.4, fallbackLight * 0.3);
    } else {
      gl_FragColor = vec4(uSealTint * fallbackLight, clamp(fallbackLight, 0.0, 1.0));
    }
  }
`

// Fumaça volumétrica rubra/alaranjada orgânica (FBM 2D com domain warping suave),
// reproduzindo as volutas etéreas que sobem do selo rúnico em hud-base-bg3.jpg.
const smokeFragment = `
  varying vec2 vUv;
  uniform float time;
  uniform float uPhase;
  uniform vec3 uSmokeBase;
  uniform vec3 uSmokeTip;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float y = vUv.y;
    float x = vUv.x - 0.5;

    // Suave deriva sinuosa conforme a fumaça sobe
    float drift = sin(time * 0.65 + y * 3.2 + uPhase) * 0.075 * y;
    vec2 q = vec2((x + drift) * 2.7, y * 2.4 - time * 0.32 + uPhase);

    // Domain warping para criar volutas macias em vez de listras rígidas
    vec2 warp = vec2(
      fbm(q + vec2(0.0, 0.0)),
      fbm(q + vec2(3.4, 1.9))
    );
    float cloud = fbm(q + warp * 1.15);

    // Envelope da pluma: nasce focada sobre o selo e abre suavemente ao subir
    float widthSpread = mix(7.2, 3.1, y);
    float horizMask = exp(-x * x * widthSpread * 2.2);
    float vertMask = smoothstep(0.0, 0.16, y) * pow(max(0.0, 1.0 - y), 1.48);

    // Filamentos suaves com contraste equilibrado
    float density = smoothstep(0.24, 0.78, cloud) * horizMask * vertMask;

    // Núcleo quente mais intenso rente ao selo, esmaecendo em névoa rubra ao subir
    vec3 col = mix(uSmokeBase, uSmokeTip, smoothstep(0.05, 0.78, y));
    float intensity = density * 0.62;
    if (intensity < 0.004) discard;
    gl_FragColor = vec4(col * intensity, intensity);
  }
`

const sparksVertex = `
  uniform float time;
  uniform float uRadiusMin;
  uniform float uRadiusMax;
  uniform float uRiseHeight;
  uniform float uScaleFactor;
  varying float vBrightness;
  varying float vHeat;

  void main() {
    float angle0 = position.x;
    float phase0 = position.y;
    float radialRatio = position.z;

    float f = fract(phase0 + time * 0.28);
    float radius = mix(uRadiusMin, uRadiusMax, radialRatio) * (1.0 - 0.25 * f);
    float angle = angle0 + f * 2.4 + sin(time * 1.1 + angle0) * 0.18;

    vec3 p = vec3(
      cos(angle) * radius,
      0.06 + f * uRiseHeight,
      sin(angle) * radius
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float twinkle = 0.76 + 0.24 * sin(time * 5.8 + angle0 * 7.0);
    vBrightness = sin(f * 3.14159265) * twinkle;
    vHeat = 1.0 - f;
    gl_PointSize = (1.6 + vBrightness * 3.2) * max(0.75, uScaleFactor);
  }
`

const sparksFragment = `
  varying float vBrightness;
  varying float vHeat;
  uniform vec3 uSparkCore;
  uniform vec3 uSparkEdge;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float radial = max(0.0, 1.0 - d);
    float core = pow(radial, 2.2);
    vec3 col = mix(uSparkEdge, uSparkCore, core * (0.45 + 0.55 * vHeat));
    float alpha = radial * vBrightness * 0.92;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`

export function PortalAura({
  purple = false,
  variant,
  color = 'red',
  active = true,
  tileSize = DEFAULT_TILE_SIZE,
  zoneBounds,
  animate = true,
}: PortalAuraProps) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const shouldAnimate = animate && !reduced

  const resolvedVariant: SpawnZoneVariant = variant ?? (purple ? 'necromancer' : 'standard')
  const palette = useMemo(
    () => getSpawnSealPalette(resolvedVariant, color, active),
    [resolvedVariant, color, active],
  )
  const metrics = useMemo(
    () => computeSpawnSealMetrics(tileSize, zoneBounds),
    [tileSize, zoneBounds],
  )

  const [sealMap, setSealMap] = useState<Texture | null>(() => cachedSealTexture)

  useEffect(() => {
    let alive = true
    if (!sealMap) {
      loadSpawnSealTexture().then((tex) => {
        if (alive && tex) {
          setSealMap(tex)
          invalidate()
        }
      })
    }
    return () => {
      alive = false
    }
  }, [sealMap, invalidate])

  const sealUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uSealMap: { value: sealMap },
      uHasMap: { value: sealMap ? 1 : 0 },
      uActive: { value: active ? 1 : 0 },
      uUseNative: { value: palette.useNativeSealColors ? 1 : 0 },
      uSealTint: { value: new Color(palette.sealTint) },
      uGlowColor: { value: new Color(palette.glowColor) },
    }),
    [sealMap, active, palette.useNativeSealColors, palette.sealTint, palette.glowColor],
  )

  const smokeUniformsA = useMemo(
    () => ({
      time: { value: 0 },
      uPhase: { value: 0.0 },
      uSmokeBase: { value: new Color(palette.smokeBaseColor) },
      uSmokeTip: { value: new Color(palette.smokeTipColor) },
    }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  )

  const smokeUniformsB = useMemo(
    () => ({
      time: { value: 0 },
      uPhase: { value: 3.7 },
      uSmokeBase: { value: new Color(palette.smokeBaseColor) },
      uSmokeTip: { value: new Color(palette.smokeTipColor) },
    }),
    [palette.smokeBaseColor, palette.smokeTipColor],
  )

  const sparksUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uRadiusMin: { value: metrics.sparkRadiusMin },
      uRadiusMax: { value: metrics.sparkRadiusMax },
      uRiseHeight: { value: metrics.sparkRiseHeight },
      uScaleFactor: { value: metrics.scaleFactor },
      uSparkCore: { value: new Color(palette.sparkCoreColor) },
      uSparkEdge: { value: new Color(palette.sparkEdgeColor) },
    }),
    [
      metrics.sparkRadiusMin,
      metrics.sparkRadiusMax,
      metrics.sparkRiseHeight,
      metrics.scaleFactor,
      palette.sparkCoreColor,
      palette.sparkEdgeColor,
    ],
  )

  const sparks = useMemo(
    () => new BufferAttribute(generateSpawnSparkSeeds(SPAWN_SEAL_SPARK_COUNT), 3),
    [],
  )

  const tick = useShaderClock(!shouldAnimate)

  return (
    <group name="portal-aura">
      {/* Selo rúnico de alta definição assentado sobre as pedras */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
        <shaderMaterial
          key={`${active ? 'active' : 'inactive'}-${sealMap ? 'tex' : 'proc'}`}
          onBeforeRender={tick}
          uniforms={sealUniforms}
          vertexShader={quadVertex}
          fragmentShader={sealFragment}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          blending={active ? AdditiveBlending : NormalBlending}
        />
      </mesh>

      {active && (
        <>
          {/* Luz quente sutil iluminando o entorno imediato do selo */}
          <pointLight
            position={[0, metrics.lightHeight, 0]}
            color={palette.lightColor}
            intensity={palette.lightIntensity}
            distance={metrics.lightDistance}
            decay={2}
          />

          {/* Camada 1 de fumaça volumétrica rubra subindo em volutas */}
          <Billboard position={[0, metrics.smokeCenterY, 0]}>
            <mesh renderOrder={8}>
              <planeGeometry args={[metrics.smokeWidth, metrics.smokeHeight]} />
              <shaderMaterial
                onBeforeRender={tick}
                uniforms={smokeUniformsA}
                vertexShader={quadVertex}
                fragmentShader={smokeFragment}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
              />
            </mesh>
          </Billboard>

          {/* Camada 2 de fumaça deslocada em fase para volume orgânico */}
          <Billboard position={[0, metrics.smokeCenterY * 1.06, 0]}>
            <mesh renderOrder={9}>
              <planeGeometry args={[metrics.smokeWidth * 0.84, metrics.smokeHeight * 0.92]} />
              <shaderMaterial
                onBeforeRender={tick}
                uniforms={smokeUniformsB}
                vertexShader={quadVertex}
                fragmentShader={smokeFragment}
                transparent
                depthWrite={false}
                blending={AdditiveBlending}
              />
            </mesh>
          </Billboard>

          {/* Brasas e faíscas quentes subindo em espiral */}
          <points frustumCulled={false} renderOrder={10}>
            <bufferGeometry>
              <primitive object={sparks} attach="attributes-position" />
            </bufferGeometry>
            <shaderMaterial
              onBeforeRender={tick}
              uniforms={sparksUniforms}
              vertexShader={sparksVertex}
              fragmentShader={sparksFragment}
              transparent
              depthWrite={false}
              blending={AdditiveBlending}
            />
          </points>
        </>
      )}
    </group>
  )
}
