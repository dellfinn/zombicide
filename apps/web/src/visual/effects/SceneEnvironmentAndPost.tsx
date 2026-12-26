import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import type { WebGPURenderer } from "three/webgpu";
import type { GraphicsQuality } from "../../gameSettings";
import {
  createLegacyWebGlEnvironmentMap,
  createProceduralEnvironmentMap,
  createTslPostProcessing,
  resolveTslPostConfig,
  type TslPostConfig,
  type TslPostProcessingHandle,
} from "./tslPostPipeline";

export interface SceneEnvironmentAndPostProps {
  /** Graphics preset controlling post-processing complexity without degrading high preset look. */
  readonly quality?: GraphicsQuality;
  /** Intensity of the procedural IBL environment map (pseudo-GI bounce). */
  readonly environmentIntensity?: number;
  /** Enables selective Bloom on emissive flames, runes, and beacons. */
  readonly enableBloom?: boolean;
  /** Enables contact Ambient Occlusion (GTAO) calibrated for orthographic dark fantasy. */
  readonly enableAO?: boolean;
  /** Enables subtle film grain to reduce dark-fog banding and add cinematic texture. */
  readonly enableFilmGrain?: boolean;
  /** Enables automatic HiDPI DPR scaling under frame-time pressure. */
  readonly adaptiveDpr?: boolean;
  /** Optional upper DPR cap configured by user settings. */
  readonly maxDprCap?: number;
  /** Suspends heavy post-processing renders while the loading overlay covers the screen. */
  readonly suspendRendering?: boolean;
  /** Defers mounting the TSL post-processing graph until after the initial scene is visible. */
  readonly deferPostProcessing?: boolean;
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

function isWebGpuRenderer(renderer: unknown): renderer is WebGPURenderer {
  return (
    typeof renderer === "object" &&
    renderer !== null &&
    "isWebGPURenderer" in renderer &&
    (renderer as { readonly isWebGPURenderer?: unknown }).isWebGPURenderer === true
  );
}

function AdaptiveDprGuard({
  quality,
  enabled,
  maxDprCap,
}: {
  readonly quality: GraphicsQuality;
  readonly enabled: boolean;
  readonly maxDprCap?: number;
}) {
  const setDpr = useThree((state) => state.setDpr);
  const trackerRef = useRef<AdaptiveDprState>({
    emaMs: 8.0,
    overBudgetSec: 0,
    underBudgetSec: 0,
    tierIndex: 0,
  });

  const deviceDpr = typeof window !== "undefined" ? window.devicePixelRatio : 1;
  const resolvedCap = maxDprCap ?? ADAPTIVE_DPR_MAX_CAP;
  const active =
    enabled &&
    (quality === "high" || resolvedCap > ADAPTIVE_DPR_ACTIVATION_THRESHOLD) &&
    Math.min(deviceDpr, resolvedCap) > ADAPTIVE_DPR_ACTIVATION_THRESHOLD;
  const maxDpr = Math.min(deviceDpr, resolvedCap);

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

function WebGpuEnvironmentRig({
  renderer,
  environmentIntensity,
}: {
  readonly renderer: WebGPURenderer;
  readonly environmentIntensity: number;
}) {
  const getThree = useThree((state) => state.get);

  useEffect(() => {
    const { scene } = getThree();
    const previousEnvironment = scene.environment;
    const { envMap, dispose } = createProceduralEnvironmentMap(renderer);
    scene.environment = envMap;

    return () => {
      if (scene.environment === envMap) {
        scene.environment = previousEnvironment;
      }
      dispose();
    };
  }, [getThree, renderer]);

  useEffect(() => {
    const { scene } = getThree();
    scene.environmentIntensity = environmentIntensity;
  }, [environmentIntensity, getThree]);

  return null;
}

function LegacyWebGlEnvironmentRig({
  renderer,
  environmentIntensity,
}: {
  readonly renderer: THREE.WebGLRenderer;
  readonly environmentIntensity: number;
}) {
  const getThree = useThree((state) => state.get);

  useEffect(() => {
    const { scene } = getThree();
    const previousEnvironment = scene.environment;
    const { envMap, dispose } = createLegacyWebGlEnvironmentMap(renderer);
    scene.environment = envMap;

    return () => {
      if (scene.environment === envMap) {
        scene.environment = previousEnvironment;
      }
      dispose();
    };
  }, [getThree, renderer]);

  useEffect(() => {
    const { scene } = getThree();
    scene.environmentIntensity = environmentIntensity;
  }, [environmentIntensity, getThree]);

  return null;
}

function WebGpuPostProcessing({
  renderer,
  config,
  suspendRendering = false,
}: {
  readonly renderer: WebGPURenderer;
  readonly config: TslPostConfig;
  readonly suspendRendering?: boolean;
}) {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const pipelineRef = useRef<TslPostProcessingHandle | null>(null);

  useEffect(() => {
    const handle = createTslPostProcessing(renderer, scene, camera, config);
    pipelineRef.current = handle;

    return () => {
      if (pipelineRef.current === handle) {
        pipelineRef.current = null;
      }
      handle.dispose();
    };
  }, [renderer, scene, camera, config]);

  useFrame(() => {
    if (suspendRendering) return;
    pipelineRef.current?.postProcessing.render();
  }, 1);

  return null;
}

function isWebGlFallbackBackend(renderer: unknown): boolean {
  if (typeof renderer !== "object" || renderer === null) return false;
  const backend: unknown = Reflect.get(renderer, "backend");
  if (typeof backend !== "object" || backend === null) return false;
  return Reflect.get(backend, "isWebGLBackend") === true;
}

export function SceneEnvironmentAndPost({
  quality = "high",
  environmentIntensity = 0.56,
  enableBloom = true,
  enableAO = true,
  enableFilmGrain = true,
  adaptiveDpr = true,
  maxDprCap,
  suspendRendering = false,
  deferPostProcessing = false,
}: SceneEnvironmentAndPostProps) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  // No fallback WebGL2 (ex.: Firefox), o passe MRT + GTAO + Denoise força compilação síncrona
  // de shaders GLSL na main thread (stalls de 5–9s no boot e na 1ª ação). Mantemos Bloom,
  // Vignette, FilmGrain e IBL ativos no WebGL2 e preservamos GTAO completo no WebGPU nativo.
  const effectiveEnableAO = enableAO && !isWebGlFallbackBackend(gl);

  const postConfig = useMemo(
    () =>
      resolveTslPostConfig({
        quality,
        enableAO: effectiveEnableAO,
        enableBloom,
        enableFilmGrain,
      }),
    [quality, effectiveEnableAO, enableBloom, enableFilmGrain],
  );

  useEffect(() => {
    if (suspendRendering || deferPostProcessing) return () => {};
    const raf = window.requestAnimationFrame(() => {
      invalidate();
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [invalidate, suspendRendering, deferPostProcessing]);

  if (isWebGpuRenderer(gl)) {
    return (
      <>
        {postConfig.enabled ? (
          <AdaptiveDprGuard quality={quality} enabled={adaptiveDpr} maxDprCap={maxDprCap} />
        ) : null}
        <WebGpuEnvironmentRig renderer={gl} environmentIntensity={environmentIntensity} />
        {postConfig.enabled && !deferPostProcessing ? (
          <WebGpuPostProcessing
            renderer={gl}
            config={postConfig}
            suspendRendering={suspendRendering}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      {postConfig.enabled ? (
        <AdaptiveDprGuard quality={quality} enabled={adaptiveDpr} maxDprCap={maxDprCap} />
      ) : null}
      <LegacyWebGlEnvironmentRig renderer={gl} environmentIntensity={environmentIntensity} />
    </>
  );
}
