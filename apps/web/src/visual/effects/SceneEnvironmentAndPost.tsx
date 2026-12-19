import { useEffect } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import {
  Bloom,
  EffectComposer,
  N8AO,
  Noise,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'

export interface SceneEnvironmentAndPostProps {
  /** Intensity of the procedural IBL environment map (pseudo-GI bounce). */
  readonly environmentIntensity?: number
  /** Enables selective Bloom on emissive flames, runes, and beacons. */
  readonly enableBloom?: boolean
  /** Enables contact Ambient Occlusion (N8AO) calibrated for orthographic dark fantasy. */
  readonly enableAO?: boolean
  /** Enables subtle film grain to reduce dark-fog banding and add cinematic texture. */
  readonly enableFilmGrain?: boolean
}

/**
 * Dark-fantasy (Path of Exile inspired) procedural IBL + contact N8AO +
 * selective Bloom + AgX ToneMapping + Vignette + subtle Film Grain.
 *
 * Uses a single-frame baked PMREM (<Environment frames={1}>) with restrained,
 * directional moonlit rim and warm firelight bounce Lightformers so PBR stone,
 * metal, miniatures, and ruined roofs retain rich chiaroscuro contrast and wet
 * specular highlights without washing out shadows.
 *
 * Note on pass order: N8AO and Bloom operate in linear HDR; ToneMapping (AgX)
 * converts HDR to [0, 1] LDR BEFORE Vignette and SOFT_LIGHT Noise so bright
 * emissive cores (flames, embers, glowing windows) never overflow to black.
 */
export function SceneEnvironmentAndPost({
  environmentIntensity = 0.34,
  enableBloom = true,
  enableAO = true,
  enableFilmGrain = true,
}: SceneEnvironmentAndPostProps) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => invalidate())
    return () => window.cancelAnimationFrame(raf)
  }, [invalidate, environmentIntensity, enableBloom, enableAO, enableFilmGrain])

  return (
    <>
      <Environment resolution={256} frames={1} environmentIntensity={environmentIntensity}>
        {/* Restrained cool moonlit sky dome — keeps shadows deep while giving wet stone specular */}
        <Lightformer
          form="rect"
          intensity={0.68}
          color="#728eb2"
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[18, 18, 1]}
        />
        {/* Crisp cold moonlight rim — carves architectural edges & mini silhouettes */}
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#94baf0"
          position={[-12, 6, -10]}
          target={[0, 0, 0]}
          scale={[12, 6, 1]}
        />
        {/* Localized warm amber firelight bounce — enriches stone & armor facing torches */}
        <Lightformer
          form="rect"
          intensity={0.55}
          color="#d9823b"
          position={[11, 3.5, 10]}
          target={[0, 0, 0]}
          scale={[10, 5, 1]}
        />
        {/* Very subtle dark ground bounce — lifts pure-black undersides slightly */}
        <Lightformer
          form="rect"
          intensity={0.22}
          color="#2c241e"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[22, 22, 1]}
        />
      </Environment>

      <EffectComposer multisampling={0}>
        {enableAO ? (
          <N8AO
            halfRes
            aoRadius={0.65}
            intensity={1.6}
            distanceFalloff={0.8}
            quality="medium"
          />
        ) : (
          <></>
        )}
        {enableBloom ? (
          <Bloom
            mipmapBlur
            luminanceThreshold={1.12}
            luminanceSmoothing={0.22}
            intensity={0.62}
            radius={0.58}
          />
        ) : (
          <></>
        )}
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette eskil={false} offset={0.22} darkness={0.58} />
        {enableFilmGrain ? (
          <Noise
            premultiply
            blendFunction={BlendFunction.SOFT_LIGHT}
            opacity={0.022}
          />
        ) : (
          <></>
        )}
      </EffectComposer>
    </>
  )
}
