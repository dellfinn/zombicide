import { useEffect, type ReactElement } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import {
  Bloom,
  EffectComposer,
  N8AO,
  Noise,
  ToneMapping,
  Vignette,
} from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import type { GraphicsQuality } from "../../gameSettings";

export interface SceneEnvironmentAndPostProps {
  /** Graphics preset controlling post-processing complexity without degrading high preset look. */
  readonly quality?: GraphicsQuality;
  /** Intensity of the procedural IBL environment map (pseudo-GI bounce). */
  readonly environmentIntensity?: number;
  /** Enables selective Bloom on emissive flames, runes, and beacons. */
  readonly enableBloom?: boolean;
  /** Enables contact Ambient Occlusion (N8AO) calibrated for orthographic dark fantasy. */
  readonly enableAO?: boolean;
  /** Enables subtle film grain to reduce dark-fog banding and add cinematic texture. */
  readonly enableFilmGrain?: boolean;
}

function SceneEnvironmentRig({ environmentIntensity }: { readonly environmentIntensity: number }) {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={environmentIntensity}>
      <Lightformer
        form="rect"
        intensity={0.68}
        color="#728eb2"
        position={[0, 12, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[18, 18, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.25}
        color="#94baf0"
        position={[-12, 6, -10]}
        target={[0, 0, 0]}
        scale={[12, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.55}
        color="#d9823b"
        position={[11, 3.5, 10]}
        target={[0, 0, 0]}
        scale={[10, 5, 1]}
      />
      <Lightformer
        form="rect"
        intensity={0.22}
        color="#2c241e"
        position={[0, -6, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[22, 22, 1]}
      />
    </Environment>
  );
}

function buildPostEffects(
  enableAO: boolean,
  enableBloom: boolean,
  enableFilmGrain: boolean,
): ReactElement[] {
  const effects: ReactElement[] = [];
  if (enableAO) {
    effects.push(
      <N8AO
        key="n8ao"
        halfRes
        aoRadius={0.65}
        intensity={1.6}
        distanceFalloff={0.8}
        quality="performance"
      />,
    );
  }
  if (enableBloom) {
    effects.push(
      <Bloom
        key="bloom"
        mipmapBlur
        luminanceThreshold={1.12}
        luminanceSmoothing={0.22}
        intensity={0.62}
        radius={0.58}
      />,
    );
  }
  effects.push(
    <ToneMapping key="tonemapping" mode={ToneMappingMode.AGX} />,
    <Vignette key="vignette" eskil={false} offset={0.22} darkness={0.58} />,
  );
  if (enableFilmGrain) {
    effects.push(
      <Noise key="noise" premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.022} />,
    );
  }
  return effects;
}

export function SceneEnvironmentAndPost({
  quality = "high",
  environmentIntensity = 0.34,
  enableBloom = true,
  enableAO = true,
  enableFilmGrain = true,
}: SceneEnvironmentAndPostProps) {
  const invalidate = useThree((state) => state.invalidate);
  const resolvedAO = enableAO && quality === "high";
  const resolvedBloom = enableBloom && quality !== "low";
  const resolvedGrain = enableFilmGrain && quality === "high";

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      invalidate();
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [invalidate]);

  if (quality === "low") {
    return <SceneEnvironmentRig environmentIntensity={environmentIntensity} />;
  }

  const effects = buildPostEffects(resolvedAO, resolvedBloom, resolvedGrain);
  return (
    <>
      <SceneEnvironmentRig environmentIntensity={environmentIntensity} />
      <EffectComposer multisampling={0}>{effects}</EffectComposer>
    </>
  );
}
