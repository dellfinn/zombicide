import { useEffect } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

export interface SceneEnvironmentAndPostProps {
  /** Intensity of the procedural IBL environment map (pseudo-GI bounce). */
  readonly environmentIntensity?: number
  /** Enables selective Bloom on emissive flames, runes, and beacons. */
  readonly enableBloom?: boolean
}

/**
 * Procedural Image-Based Lighting (IBL) + selective Bloom + AgX tone mapping.
 *
 * Uses a single-frame baked PMREM (<Environment frames={1}>) with moonlit sky
 * and warm ground-bounce Lightformers so all PBR materials (stone, wood, metal,
 * miniatures, ruined houses) receive indirect bounce lighting at ~0 per-frame
 * GPU cost while preserving `frameloop="demand"`.
 */
export function SceneEnvironmentAndPost({
  environmentIntensity = 0.85,
  enableBloom = true,
}: SceneEnvironmentAndPostProps) {
  const invalidate = useThree((state) => state.invalidate)

  useEffect(() => {
    // Ensure demand-mode canvas renders once the PMREM environment & composer mount
    const raf = window.requestAnimationFrame(() => invalidate())
    return () => window.cancelAnimationFrame(raf)
  }, [invalidate, environmentIntensity, enableBloom])

  return (
    <>
      <Environment resolution={256} frames={1} environmentIntensity={environmentIntensity}>
        {/* Cool moonlit zenith dome — lifts roofs, walls, cobblestones, and mini silhouettes */}
        <Lightformer
          form="rect"
          intensity={1.45}
          color="#bfd6f4"
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[24, 24, 1]}
        />
        {/* Back-left moonlight rim — separates dark ruined silhouettes from the horizon */}
        <Lightformer
          form="rect"
          intensity={1.75}
          color="#a4c8f8"
          position={[-12, 6, -10]}
          target={[0, 0, 0]}
          scale={[14, 8, 1]}
        />
        {/* Front-right warm amber bounce — mimics torch/brazier GI off stone surfaces */}
        <Lightformer
          form="rect"
          intensity={1.25}
          color="#ffc07c"
          position={[11, 4, 10]}
          target={[0, 0, 0]}
          scale={[14, 6, 1]}
        />
        {/* Subtle warm-neutral floor bounce — prevents pitch-black undersides */}
        <Lightformer
          form="rect"
          intensity={0.8}
          color="#5c4e44"
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[26, 26, 1]}
        />
      </Environment>

      <EffectComposer multisampling={0}>
        {enableBloom ? (
          <Bloom
            mipmapBlur
            luminanceThreshold={1.08}
            luminanceSmoothing={0.28}
            intensity={0.55}
            radius={0.62}
          />
        ) : (
          <></>
        )}
        <ToneMapping mode={ToneMappingMode.AGX} />
      </EffectComposer>
    </>
  )
}
