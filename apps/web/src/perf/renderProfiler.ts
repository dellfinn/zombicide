import {
  getRendererBackend,
  getShaderWarmupStats,
  measureFrameTimings,
  measureWebGlFrameProfile,
  sampleActivePointLights,
  sampleRuntimeResources,
  sampleSceneMeshBreakdown,
  type FrameTimingReport,
  type RendererBackendKind,
  type RuntimeResourceSnapshot,
  type SceneMeshBreakdownReport,
  type ShaderWarmupStats,
  type WebGlFrameProfileReport,
} from "./runtimeMetrics";

export interface RenderMetricEntry {
  readonly id: string;
  readonly renders: number;
  readonly firstRenderMs: number;
  readonly lastRenderMs: number;
}

export interface VigiliaPerfSnapshot {
  readonly capturedAt: string;
  readonly totals: Record<string, RenderMetricEntry>;
}

interface MutableMetricEntry {
  renders: number;
  firstRenderMs: number;
  lastRenderMs: number;
}

export interface VigiliaPerfApi {
  reset: () => void;
  snapshot: () => VigiliaPerfSnapshot;
  getCount: (id: string) => number;
  sampleResources: () => RuntimeResourceSnapshot;
  measureFrames: (durationMs?: number) => Promise<FrameTimingReport>;
  measureWebGlFrameProfile: (durationMs?: number) => Promise<WebGlFrameProfileReport>;
  getShaderWarmup: () => ShaderWarmupStats | null;
  getPointLightCount: () => number;
  getSceneMeshBreakdown: (limit?: number) => SceneMeshBreakdownReport;
  getRendererBackend: () => RendererBackendKind;
}

declare global {
  interface Window {
    __vigiliaPerf?: VigiliaPerfApi;
  }
}

const metricsStore = new Map<string, MutableMetricEntry>();

function nowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return Math.round(performance.now() * 100) / 100;
  }
  return Date.now();
}

export function recordRender(id: string): void {
  const ts = nowMs();
  const existing = metricsStore.get(id);
  if (existing) {
    existing.renders += 1;
    existing.lastRenderMs = ts;
  } else {
    metricsStore.set(id, {
      renders: 1,
      firstRenderMs: ts,
      lastRenderMs: ts,
    });
  }
  ensureWindowPerfApi();
}

export function resetRenderPerf(): void {
  metricsStore.clear();
}

export function getRenderCount(id: string): number {
  return metricsStore.get(id)?.renders ?? 0;
}

export function getRenderPerfSnapshot(): VigiliaPerfSnapshot {
  const totals: Record<string, RenderMetricEntry> = {};
  for (const [id, entry] of metricsStore.entries()) {
    totals[id] = {
      id,
      renders: entry.renders,
      firstRenderMs: entry.firstRenderMs,
      lastRenderMs: entry.lastRenderMs,
    };
  }
  return {
    capturedAt: new Date().toISOString(),
    totals,
  };
}

function ensureWindowPerfApi(): void {
  if (typeof window === "undefined") {
    return;
  }
  window.__vigiliaPerf ??= {
    reset: resetRenderPerf,
    snapshot: getRenderPerfSnapshot,
    getCount: getRenderCount,
    sampleResources: sampleRuntimeResources,
    measureFrames: measureFrameTimings,
    measureWebGlFrameProfile,
    getShaderWarmup: getShaderWarmupStats,
    getPointLightCount: sampleActivePointLights,
    getSceneMeshBreakdown: sampleSceneMeshBreakdown,
    getRendererBackend,
  };
}

ensureWindowPerfApi();

/**
 * Lightweight render counter hook. Increments an in-memory counter on each render
 * without scheduling state updates or causing extra renders.
 */
export function useRenderCounter(id: string): void {
  recordRender(id);
}

/**
 * Zero-DOM probe component to measure how many times a JSX subtree re-renders
 * when its parent renders (useful to verify React.memo isolation).
 */
export function RenderCounterProbe({ id }: { readonly id: string }): null {
  recordRender(id);
  return null;
}
