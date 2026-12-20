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
  OBJECTIVE_SEAL_SPARK_COUNT,
  computeObjectiveSealMetrics,
  generateObjectiveSparkSeeds,
  getObjectiveSealPalette,
  type ObjectiveSealKind,
} from './objectiveSealConfig'
import { DEFAULT_TILE_SIZE } from './types'

export interface ObjectiveSealAuraProps {
  readonly kind: ObjectiveSealKind
  readonly active?: boolean
  readonly highlighted?: boolean
  readonly tileSize?: number
  readonly zoneBounds?: { readonly width: number; readonly depth: number }
  readonly diameterScale?: number
  readonly enablePointLight?: boolean
  readonly animate?: boolean
}

const cachedSealTextures = new Map<string, Texture>()
const sealTexturePromises = new Map<string, Promise<Texture | null>>()

function resolvePublicAssetUrl(path: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL === 'string'
      ? (import.meta as { env?: { BASE_URL?: string } }).env!.BASE_URL!
      : '/'
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`
  const cleanedPath = path.replace(/^\/+/, '')
  return `${normalizedBase}${cleanedPath}`
}

function loadObjectiveSealTexture(texturePath: string): Promise<Texture | null> {
  const resolvedUrl = resolvePublicAssetUrl(texturePath)
  const existing = cachedSealTextures.get(resolvedUrl)
  if (existing) return Promise.resolve(existing)

  const pending = sealTexturePromises.get(resolvedUrl)
  if (pending) return pending

  const promise = new Promise<Texture | null>((resolve) => {
    const loader = new TextureLoader()
    loader.load(
      resolvedUrl,
      (texture) => {
        texture.colorSpace = SRGBColorSpace
        texture.minFilter = LinearMipmapLinearFilter
        texture.magFilter = LinearFilter
        texture.anisotropy = 8
        texture.needsUpdate = true
        cachedSealTextures.set(resolvedUrl, texture)
        resolve(texture)
      },
      undefined,
      () => {
        resolve(null)
      },
    )
  })
  sealTexturePromises.set(resolvedUrl, promise)
  return promise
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
  uniform float uHighlight;
  uniform vec3 uSealTint;
  uniform vec3 uGlowColor;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    // Pulso orgânico suave + onda arcana percorrendo o anel de runas
    float breathe = 0.90 + 0.10 * sin(time * 2.1);
    float runeSweep = 0.88 + 0.12 * sin(a * 4.0 - time * 1.45);
    float ringBand = smoothstep(0.46, 0.62, r) * (1.0 - smoothstep(0.84, 0.96, r));
    float highlightBoost = 1.0 + uHighlight * 0.28;
    float energy = mix(breathe, breathe * runeSweep, ringBand * 0.85) * highlightBoost;

    // Halo difuso sobre as pedras do chão ao redor do selo
    float groundGlow = exp(-3.4 * r * r) * (0.20 + uHighlight * 0.14) * breathe;

    if (uHasMap > 0.5) {
      vec4 tex = texture2D(uSealMap, vUv);
      float lum = max(tex.r, max(tex.g, tex.b));

      if (uActive < 0.5) {
        float alpha = tex.a * 0.36;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uSealTint * (0.45 + 0.55 * lum), alpha);
        return;
      }

      // Preserva cores nativas para selos SVG coloridos (red, blue, green, exit);
      // tinge fielmente o ring-only neutro para vaults, livro negro e farol.
      vec3 recolored = uSealTint * (lum * 1.16) + vec3(pow(lum, 3.0) * 0.42);
      vec3 sealCol = mix(recolored, tex.rgb * 1.18, uUseNative);

      vec3 finalCol = sealCol * energy + uGlowColor * groundGlow;
      float alpha = clamp(max(tex.a, groundGlow * 1.45), 0.0, 1.0);
      if (alpha < 0.005) discard;
      gl_FragColor = vec4(finalCol, alpha);
      return;
    }

    // Fallback procedural discreto enquanto a textura SVG carrega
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

const sparksVertex = `
  uniform float time;
  uniform float uRadiusMin;
  uniform float uRadiusMax;
  uniform float uRiseHeight;
  uniform float uScaleFactor;
  uniform float uHighlight;
  varying float vBrightness;
  varying float vHeat;

  void main() {
    float angle0 = position.x;
    float phase0 = position.y;
    float radialRatio = position.z;

    float f = fract(phase0 + time * (0.24 + uHighlight * 0.08));
    float radius = mix(uRadiusMin, uRadiusMax, radialRatio) * (1.0 - 0.22 * f);
    float angle = angle0 + f * 2.1 + sin(time * 1.05 + angle0) * 0.16;

    vec3 p = vec3(
      cos(angle) * radius,
      0.06 + f * uRiseHeight,
      sin(angle) * radius
    );

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    float twinkle = 0.74 + 0.26 * sin(time * 5.2 + angle0 * 6.5);
    vBrightness = sin(f * 3.14159265) * twinkle * (0.88 + uHighlight * 0.24);
    vHeat = 1.0 - f;
    gl_PointSize = (1.5 + vBrightness * 2.8) * max(0.75, uScaleFactor);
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
    float alpha = radial * vBrightness * 0.88;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col * alpha, alpha);
  }
`

export function ObjectiveSealAura({
  kind,
  active = true,
  highlighted = false,
  tileSize = DEFAULT_TILE_SIZE,
  zoneBounds,
  diameterScale = 1,
  enablePointLight = true,
  animate = true,
}: ObjectiveSealAuraProps) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const shouldAnimate = animate && !reduced

  const palette = useMemo(() => getObjectiveSealPalette(kind, active), [kind, active])
  const metrics = useMemo(
    () => computeObjectiveSealMetrics(tileSize, zoneBounds, diameterScale),
    [tileSize, zoneBounds, diameterScale],
  )

  const resolvedUrl = resolvePublicAssetUrl(palette.textureUrl)
  const [sealMap, setSealMap] = useState<Texture | null>(
    () => cachedSealTextures.get(resolvedUrl) ?? null,
  )

  useEffect(() => {
    let alive = true
    const cached = cachedSealTextures.get(resolvedUrl)
    if (cached) {
      setSealMap(cached)
      return () => {
        alive = false
      }
    }
    setSealMap(null)
    loadObjectiveSealTexture(palette.textureUrl).then((tex) => {
      if (alive && tex) {
        setSealMap(tex)
        invalidate()
      }
    })
    return () => {
      alive = false
    }
  }, [palette.textureUrl, resolvedUrl, invalidate])

  const sealUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uSealMap: { value: sealMap },
      uHasMap: { value: sealMap ? 1 : 0 },
      uActive: { value: active ? 1 : 0 },
      uUseNative: { value: palette.useNativeSealColors ? 1 : 0 },
      uHighlight: { value: highlighted ? 1 : 0 },
      uSealTint: { value: new Color(palette.sealTint) },
      uGlowColor: { value: new Color(palette.glowColor) },
    }),
    [
      sealMap,
      active,
      highlighted,
      palette.useNativeSealColors,
      palette.sealTint,
      palette.glowColor,
    ],
  )

  const sparksUniforms = useMemo(
    () => ({
      time: { value: 0 },
      uRadiusMin: { value: metrics.sparkRadiusMin },
      uRadiusMax: { value: metrics.sparkRadiusMax },
      uRiseHeight: { value: metrics.sparkRiseHeight },
      uScaleFactor: { value: metrics.scaleFactor },
      uHighlight: { value: highlighted ? 1 : 0 },
      uSparkCore: { value: new Color(palette.sparkCoreColor) },
      uSparkEdge: { value: new Color(palette.sparkEdgeColor) },
    }),
    [
      metrics.sparkRadiusMin,
      metrics.sparkRadiusMax,
      metrics.sparkRiseHeight,
      metrics.scaleFactor,
      highlighted,
      palette.sparkCoreColor,
      palette.sparkEdgeColor,
    ],
  )

  const sparks = useMemo(
    () => new BufferAttribute(generateObjectiveSparkSeeds(OBJECTIVE_SEAL_SPARK_COUNT), 3),
    [],
  )

  const tick = useShaderClock(!shouldAnimate)

  useEffect(() => {
    invalidate()
  }, [kind, active, highlighted, sealMap, invalidate])

  return (
    <group name={`objective-seal-aura-${kind}`}>
      {/* Selo rúnico SVG assentado sobre o piso de pedra */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, metrics.sealElevationY, 0]}
        renderOrder={6}
      >
        <planeGeometry args={[metrics.sealDiameter, metrics.sealDiameter]} />
        <shaderMaterial
          key={`${kind}-${active ? 'active' : 'inactive'}-${sealMap ? 'tex' : 'proc'}`}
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
          {enablePointLight && palette.lightIntensity > 0 && (
            <pointLight
              position={[0, metrics.lightHeight, 0]}
              color={palette.lightColor}
              intensity={palette.lightIntensity * (highlighted ? 1.38 : 1)}
              distance={metrics.lightDistance}
              decay={2}
            />
          )}

          {/* Faíscas ascendentes determinísticas na paleta do objetivo */}
          <points frustumCulled={false} renderOrder={9}>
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
