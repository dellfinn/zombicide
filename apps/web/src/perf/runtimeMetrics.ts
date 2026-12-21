export interface FrameTimingReport {
  readonly durationMs: number;
  readonly frameCount: number;
  readonly fps: number;
  readonly frameTimeMs: {
    readonly mean: number;
    readonly p50: number;
    readonly p95: number;
    readonly p99: number;
    readonly max: number;
  };
  readonly jankFramesOver16ms: number;
  readonly jankFramesOver50ms: number;
}

export interface JsHeapMemoryReport {
  readonly supported: boolean;
  readonly usedMB: number | null;
  readonly totalMB: number | null;
  readonly limitMB: number | null;
}

export interface WebGlMemoryReport {
  readonly available: boolean;
  readonly geometries: number;
  readonly textures: number;
  readonly programs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly lines: number;
  readonly points: number;
}

export interface RuntimeResourceSnapshot {
  readonly capturedAt: string;
  readonly jsHeap: JsHeapMemoryReport;
  readonly webgl: WebGlMemoryReport;
}

interface WebGlRendererLike {
  readonly info?: {
    readonly memory?: {
      readonly geometries?: number;
      readonly textures?: number;
    };
    readonly render?: {
      readonly calls?: number;
      readonly triangles?: number;
      readonly lines?: number;
      readonly points?: number;
    };
    readonly programs?: readonly unknown[] | null;
  };
}

interface PerformanceWithMemory extends Performance {
  readonly memory?: {
    readonly usedJSHeapSize: number;
    readonly totalJSHeapSize: number;
    readonly jsHeapSizeLimit: number;
  };
}

interface WebGlSceneLike {
  traverse(
    callback: (object: { readonly type?: string; readonly visible?: boolean }) => void,
  ): void;
}

export interface ShaderWarmupStats {
  readonly proceduralCompiled: boolean;
  readonly gltfModelsPreloaded: number;
  readonly gltfModelsCompiled: number;
  readonly durationMs: number;
}

let activeWebGlRenderer: WebGlRendererLike | null = null;
let activeWebGlScene: WebGlSceneLike | null = null;
let lastShaderWarmupStats: ShaderWarmupStats | null = null;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function bytesToMb(bytes: number): number {
  return round2(bytes / (1024 * 1024));
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return round2(sorted[idx]);
}

export function registerWebGlRendererForPerf(
  renderer: WebGlRendererLike | null,
  scene?: WebGlSceneLike | null,
): void {
  activeWebGlRenderer = renderer;
  if (scene !== undefined) {
    activeWebGlScene = scene;
  }
}

export function recordShaderWarmupStats(stats: ShaderWarmupStats | null): void {
  lastShaderWarmupStats = stats;
}

export function getShaderWarmupStats(): ShaderWarmupStats | null {
  return lastShaderWarmupStats;
}

export function sampleActivePointLights(): number {
  if (!activeWebGlScene) return 0;
  let count = 0;
  activeWebGlScene.traverse((obj) => {
    if (obj.type === "PointLight" && obj.visible !== false) {
      count += 1;
    }
  });
  return count;
}

export function sampleJsHeapMemory(): JsHeapMemoryReport {
  if (typeof performance === "undefined") {
    return { supported: false, usedMB: null, totalMB: null, limitMB: null };
  }
  const perf = performance as PerformanceWithMemory;
  if (!perf.memory) {
    return { supported: false, usedMB: null, totalMB: null, limitMB: null };
  }
  return {
    supported: true,
    usedMB: bytesToMb(perf.memory.usedJSHeapSize),
    totalMB: bytesToMb(perf.memory.totalJSHeapSize),
    limitMB: bytesToMb(perf.memory.jsHeapSizeLimit),
  };
}

export function sampleWebGlMemory(): WebGlMemoryReport {
  const info = activeWebGlRenderer?.info;
  if (!info) {
    return {
      available: false,
      geometries: 0,
      textures: 0,
      programs: 0,
      drawCalls: 0,
      triangles: 0,
      lines: 0,
      points: 0,
    };
  }
  return {
    available: true,
    geometries: info.memory?.geometries ?? 0,
    textures: info.memory?.textures ?? 0,
    programs: info.programs?.length ?? 0,
    drawCalls: info.render?.calls ?? 0,
    triangles: info.render?.triangles ?? 0,
    lines: info.render?.lines ?? 0,
    points: info.render?.points ?? 0,
  };
}

export function sampleRuntimeResources(): RuntimeResourceSnapshot {
  return {
    capturedAt: new Date().toISOString(),
    jsHeap: sampleJsHeapMemory(),
    webgl: sampleWebGlMemory(),
  };
}

/**
 * Samples requestAnimationFrame cadence for a bounded duration.
 * Best used during active camera movement, animations, or gameplay bursts
 * (note: the 3D board uses R3F frameloop="demand", so idle periods intentionally skip GPU draws).
 */
export function measureFrameTimings(durationMs = 2000): Promise<FrameTimingReport> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "undefined" || typeof performance === "undefined") {
      resolve({
        durationMs: 0,
        frameCount: 0,
        fps: 0,
        frameTimeMs: { mean: 0, p50: 0, p95: 0, p99: 0, max: 0 },
        jankFramesOver16ms: 0,
        jankFramesOver50ms: 0,
      });
      return;
    }

    const deltas: number[] = [];
    const start = performance.now();
    let last = start;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (dt > 0) {
        deltas.push(dt);
      }
      if (now - start >= durationMs) {
        const totalDuration = Math.max(1, now - start);
        const sorted = deltas.toSorted((a, b) => a - b);
        const sum = deltas.reduce((acc, v) => acc + v, 0);
        const mean = deltas.length > 0 ? round2(sum / deltas.length) : 0;
        const fps = round2((deltas.length * 1000) / totalDuration);
        resolve({
          durationMs: round2(totalDuration),
          frameCount: deltas.length,
          fps,
          frameTimeMs: {
            mean,
            p50: percentile(sorted, 50),
            p95: percentile(sorted, 95),
            p99: percentile(sorted, 99),
            max: round2(sorted.at(-1) ?? 0),
          },
          jankFramesOver16ms: deltas.filter((d) => d > 16.7).length,
          jankFramesOver50ms: deltas.filter((d) => d > 50).length,
        });
        return;
      }
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });
}
