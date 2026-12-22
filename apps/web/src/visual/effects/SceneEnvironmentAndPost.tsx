import { useEffect, useRef, type ReactElement } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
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

const ADAPTIVE_DPR_ACTIVATION_THRESHOLD = 1.25;
const ADAPTIVE_DPR_MAX_CAP = 1.5;
const ADAPTIVE_DPR_MID_TIER = 1.25;
const ADAPTIVE_DPR_LOW_TIER = 1.0;
const ADAPTIVE_DPR_DOWNGRADE_MS = 9.5;
const ADAPTIVE_DPR_UPGRADE_MS = 6.5;
const ADAPTIVE_DPR_HOLD_SEC = 1.0;
const ADAPTIVE_DPR_EMA_ALPHA = 0.12;
const ADAPTIVE_DPR_MAX_ACTIVE_DELTA_SEC = 0.1;

interface AdaptiveDprState {
  emaMs: number;
  overBudgetSec: number;
  underBudgetSec: number;
  tierIndex: 0 | 1 | 2;
}

function AdaptiveDprGuard({ quality }: { readonly quality: GraphicsQuality }) {
  const setDpr = useThree((state) => state.setDpr);
  const trackerRef = useRef<AdaptiveDprState>({
    emaMs: 8.0,
    overBudgetSec: 0,
    underBudgetSec: 0,
    tierIndex: 0,
  });

  const deviceDpr = typeof window !== "undefined" ? window.devicePixelRatio : 1;
  const active = quality === "high" && deviceDpr > ADAPTIVE_DPR_ACTIVATION_THRESHOLD;
  const maxDpr = Math.min(deviceDpr, ADAPTIVE_DPR_MAX_CAP);

  useEffect(() => {
    if (!active) return;
    const tracker = trackerRef.current;
    tracker.emaMs = 8.0;
    tracker.overBudgetSec = 0;
    tracker.underBudgetSec = 0;
    tracker.tierIndex = 0;
    setDpr(maxDpr);
  }, [active, maxDpr, setDpr]);

  useFrame((_, delta) => {
    if (!active) return;
    if (!Number.isFinite(delta) || delta <= 0 || delta > ADAPTIVE_DPR_MAX_ACTIVE_DELTA_SEC) {
      return;
    }

    const tracker = trackerRef.current;
    const frameMs = delta * 1000;
    tracker.emaMs += ADAPTIVE_DPR_EMA_ALPHA * (frameMs - tracker.emaMs);

    if (tracker.emaMs > ADAPTIVE_DPR_DOWNGRADE_MS) {
      tracker.overBudgetSec += delta;
      tracker.underBudgetSec = 0;
      if (tracker.overBudgetSec > ADAPTIVE_DPR_HOLD_SEC && tracker.tierIndex < 2) {
        tracker.tierIndex = tracker.tierIndex === 0 ? 1 : 2;
        tracker.overBudgetSec = 0;
        setDpr(tracker.tierIndex === 1 ? ADAPTIVE_DPR_MID_TIER : ADAPTIVE_DPR_LOW_TIER);
      }
      return;
    }

    if (tracker.emaMs < ADAPTIVE_DPR_UPGRADE_MS) {
      tracker.underBudgetSec += delta;
      tracker.overBudgetSec = 0;
      if (tracker.underBudgetSec > ADAPTIVE_DPR_HOLD_SEC && tracker.tierIndex > 0) {
        tracker.tierIndex = tracker.tierIndex === 2 ? 1 : 0;
        tracker.underBudgetSec = 0;
        setDpr(tracker.tierIndex === 0 ? maxDpr : ADAPTIVE_DPR_MID_TIER);
      }
      return;
    }

    tracker.overBudgetSec = 0;
    tracker.underBudgetSec = 0;
  });

  return null;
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
        aoSamples={8}
        denoiseSamples={4}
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
      <AdaptiveDprGuard quality={quality} />
      <SceneEnvironmentRig environmentIntensity={environmentIntensity} />
      <EffectComposer multisampling={0} enableNormalPass={false}>
        {effects}
      </EffectComposer>
    </>
  );
}
