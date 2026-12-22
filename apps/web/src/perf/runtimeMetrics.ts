export type RendererBackendKind = "webgpu" | "webgl2" | "unknown";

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
  readonly jankFramesOver8ms: number;
  readonly jankFramesOver16ms: number;
  readonly jankFramesOver50ms: number;
}

export interface WebGlMetricRange {
  readonly avg: number;
  readonly max: number;
}

export interface WebGlCpuSpanRange {
  readonly avg: number;
  readonly p95: number;
  readonly max: number;
}

export interface WebGlFrameProfileReport {
  readonly available: boolean;
  readonly backend?: RendererBackendKind;
  readonly durationMs: number;
  readonly activeRenderedFrames: number;
  readonly drawCalls: WebGlMetricRange;
  readonly instancedDrawCalls: WebGlMetricRange;
  readonly triangles: WebGlMetricRange;
  readonly programSwitches: WebGlMetricRange;
  readonly fboSwitches: WebGlMetricRange;
  readonly cpuDrawSpanMs: WebGlCpuSpanRange;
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

export interface WebGl2ContextLike {
  readonly TRIANGLES?: number;
  readonly TRIANGLE_STRIP?: number;
  readonly TRIANGLE_FAN?: number;
  drawElements: (mode: number, count: number, type: number, offset: number) => void;
  drawArrays: (mode: number, first: number, count: number) => void;
  drawElementsInstanced?: (
    mode: number,
    count: number,
    type: number,
    offset: number,
    instanceCount: number,
  ) => void;
  drawArraysInstanced?: (mode: number, first: number, count: number, instanceCount: number) => void;
  useProgram: (program: unknown) => void;
  bindFramebuffer: (target: number, framebuffer: unknown) => void;
}

export interface WebGlRendererLike {
  readonly isWebGPURenderer?: boolean;
  readonly backend?: {
    readonly isWebGPUBackend?: boolean;
    readonly isWebGLBackend?: boolean;
  };
  readonly info?: {
    readonly memory?: {
      readonly geometries?: number;
      readonly textures?: number;
    };
    readonly render?: {
      readonly drawCalls?: number;
      readonly calls?: number;
      readonly triangles?: number;
      readonly lines?: number;
      readonly points?: number;
      readonly frame?: number;
    };
    readonly programs?: readonly unknown[] | null;
  };
  readonly getContext?: () => unknown;
  readonly domElement?: {
    readonly getContext?: (contextId: string) => unknown;
  };
  render?: (...args: never[]) => unknown;
}

interface PerformanceWithMemory extends Performance {
  readonly memory?: {
    readonly usedJSHeapSize: number;
    readonly totalJSHeapSize: number;
    readonly jsHeapSizeLimit: number;
  };
}

interface WebGlSceneNodeLike {
  readonly type?: string;
  readonly name?: string;
  readonly visible?: boolean;
  readonly isMesh?: boolean;
  readonly isInstancedMesh?: boolean;
  readonly isPoints?: boolean;
  readonly isLine?: boolean;
  readonly castShadow?: boolean;
  readonly material?: { readonly visible?: boolean } | readonly { readonly visible?: boolean }[];
  readonly parent?: WebGlSceneNodeLike | null;
}

interface WebGlSceneLike {
  traverse(callback: (object: WebGlSceneNodeLike) => void): void;
}

export interface SceneMeshGroupCount {
  readonly group: string;
  readonly meshes: number;
  readonly instanced: number;
  readonly castShadow: number;
}

export interface SceneMeshBreakdownReport {
  readonly available: boolean;
  readonly totalVisibleDrawables: number;
  readonly totalVisibleInstanced: number;
  readonly totalCastShadow: number;
  readonly topGroups: readonly SceneMeshGroupCount[];
}

export interface ShaderWarmupStats {
  readonly proceduralCompiled: boolean;
  readonly gltfModelsPreloaded: number;
  readonly gltfModelsCompiled: number;
  readonly durationMs: number;
}

/** Orçamento de 120 FPS = 8,333 ms por frame; margem mínima evita falso positivo em 120 Hz cravado. */
const JANK_120FPS_THRESHOLD_MS = 8.34;
const GL_TRIANGLES = 0x0004;
const GL_TRIANGLE_STRIP = 0x0005;
const GL_TRIANGLE_FAN = 0x0006;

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

function summarizeRange(values: readonly number[]): WebGlMetricRange {
  if (values.length === 0) {
    return { avg: 0, max: 0 };
  }
  let sum = 0;
  let max = 0;
  for (const value of values) {
    sum += value;
    if (value > max) max = value;
  }
  return {
    avg: round2(sum / values.length),
    max: round2(max),
  };
}

function summarizeCpuSpanRange(values: readonly number[]): WebGlCpuSpanRange {
  if (values.length === 0) {
    return { avg: 0, p95: 0, max: 0 };
  }
  const sorted = values.toSorted((a, b) => a - b);
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return {
    avg: round2(sum / values.length),
    p95: percentile(sorted, 95),
    max: round2(sorted.at(-1) ?? 0),
  };
}

function createEmptyWebGlFrameProfile(
  backend: RendererBackendKind = "unknown",
): WebGlFrameProfileReport {
  return {
    available: false,
    backend,
    durationMs: 0,
    activeRenderedFrames: 0,
    drawCalls: { avg: 0, max: 0 },
    instancedDrawCalls: { avg: 0, max: 0 },
    triangles: { avg: 0, max: 0 },
    programSwitches: { avg: 0, max: 0 },
    fboSwitches: { avg: 0, max: 0 },
    cpuDrawSpanMs: { avg: 0, p95: 0, max: 0 },
  };
}

function isWebGl2ContextLike(value: unknown): value is WebGl2ContextLike {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<WebGl2ContextLike>;
  return (
    typeof candidate.drawElements === "function" &&
    typeof candidate.drawArrays === "function" &&
    typeof candidate.useProgram === "function" &&
    typeof candidate.bindFramebuffer === "function"
  );
}

function resolveWebGl2Context(renderer: WebGlRendererLike | null): WebGl2ContextLike | null {
  if (!renderer) return null;
  const direct = renderer.getContext?.();
  if (isWebGl2ContextLike(direct)) {
    return direct;
  }
  const fromDom = renderer.domElement?.getContext?.("webgl2");
  if (isWebGl2ContextLike(fromDom)) {
    return fromDom;
  }
  return null;
}

function countPrimitivesAsTriangles(
  gl: WebGl2ContextLike,
  mode: number,
  count: number,
  instanceCount = 1,
): number {
  if (count <= 0 || instanceCount <= 0) return 0;
  const trianglesMode = gl.TRIANGLES ?? GL_TRIANGLES;
  const stripMode = gl.TRIANGLE_STRIP ?? GL_TRIANGLE_STRIP;
  const fanMode = gl.TRIANGLE_FAN ?? GL_TRIANGLE_FAN;

  let perInstance = 0;
  if (mode === trianglesMode) {
    perInstance = Math.floor(count / 3);
  } else if (mode === stripMode || mode === fanMode) {
    perInstance = count >= 3 ? count - 2 : 0;
  }
  return perInstance * instanceCount;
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

export function getRendererBackend(): RendererBackendKind {
  if (!activeWebGlRenderer) {
    return "unknown";
  }
  if (activeWebGlRenderer.backend?.isWebGPUBackend === true) {
    return "webgpu";
  }
  if (
    activeWebGlRenderer.backend?.isWebGLBackend === true ||
    activeWebGlRenderer.isWebGPURenderer === true ||
    resolveWebGl2Context(activeWebGlRenderer) !== null ||
    activeWebGlRenderer.info !== undefined
  ) {
    return "webgl2";
  }
  return "unknown";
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

function isObjectVisibleInHierarchy(node: WebGlSceneNodeLike): boolean {
  let cur: WebGlSceneNodeLike | null | undefined = node;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

function resolveSceneGroupLabel(node: WebGlSceneNodeLike): string {
  const names: string[] = [];
  let cur: WebGlSceneNodeLike | null | undefined = node;
  while (cur && cur.type !== "Scene") {
    if (cur.name !== undefined && cur.name !== "") {
      names.push(cur.name);
    }
    cur = cur.parent;
  }
  if (names.length >= 3) {
    return `${names.at(-1)} > ${names.at(-2)} > ${names.at(-3)}`;
  }
  if (names.length === 2) {
    return `${names[1]} > ${names[0]}`;
  }
  return names[0] ?? node.type ?? "unknown";
}

function hasVisibleMaterial(node: WebGlSceneNodeLike): boolean {
  const mat = node.material;
  if (!mat) return true;
  if (Array.isArray(mat)) {
    return mat.some((m: { readonly visible?: boolean }) => m.visible !== false);
  }
  return "visible" in mat ? mat.visible !== false : true;
}

export function sampleSceneMeshBreakdown(limit = 20): SceneMeshBreakdownReport {
  if (!activeWebGlScene) {
    return {
      available: false,
      totalVisibleDrawables: 0,
      totalVisibleInstanced: 0,
      totalCastShadow: 0,
      topGroups: [],
    };
  }
  const byGroup = new Map<string, { meshes: number; instanced: number; castShadow: number }>();
  let totalVisibleDrawables = 0;
  let totalVisibleInstanced = 0;
  let totalCastShadow = 0;

  activeWebGlScene.traverse((obj) => {
    const isDrawable = obj.isMesh === true || obj.isPoints === true || obj.isLine === true;
    if (!isDrawable || !isObjectVisibleInHierarchy(obj) || !hasVisibleMaterial(obj)) return;
    totalVisibleDrawables += 1;
    const isInstanced = obj.isInstancedMesh === true;
    const casts = obj.castShadow === true;
    if (isInstanced) totalVisibleInstanced += 1;
    if (casts) totalCastShadow += 1;
    const key = resolveSceneGroupLabel(obj);
    const entry = byGroup.get(key);
    if (entry) {
      entry.meshes += 1;
      if (isInstanced) entry.instanced += 1;
      if (casts) entry.castShadow += 1;
    } else {
      byGroup.set(key, {
        meshes: 1,
        instanced: isInstanced ? 1 : 0,
        castShadow: casts ? 1 : 0,
      });
    }
  });

  const topGroups: SceneMeshGroupCount[] = [...byGroup.entries()]
    .map(([group, stats]) => ({
      group,
      meshes: stats.meshes,
      instanced: stats.instanced,
      castShadow: stats.castShadow,
    }))
    .toSorted((a, b) => b.meshes - a.meshes)
    .slice(0, Math.max(1, limit));

  return {
    available: true,
    totalVisibleDrawables,
    totalVisibleInstanced,
    totalCastShadow,
    topGroups,
  };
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
    drawCalls: info.render?.drawCalls ?? info.render?.calls ?? 0,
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

function measureWebGpuFrameProfile(
  renderer: WebGlRendererLike,
  durationMs: number,
): Promise<WebGlFrameProfileReport> {
  return new Promise((resolve, reject) => {
    const hadOwnRender = Object.prototype.hasOwnProperty.call(renderer, "render");
    const origRender = typeof renderer.render === "function" ? renderer.render : undefined;

    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      if (origRender) {
        if (hadOwnRender) {
          renderer.render = origRender;
        } else {
          delete renderer.render;
        }
      }
    };

    const drawCallsPerFrame: number[] = [];
    const trianglesPerFrame: number[] = [];
    const cpuDrawSpanMsPerFrame: number[] = [];

    let frameCpuSpanMs = 0;
    let frameRenderCalls = 0;
    let renderDepth = 0;
    let lastSampledFrame: number | undefined = renderer.info?.render?.frame;

    try {
      if (origRender) {
        renderer.render = function profiledWebGpuRender(...args: never[]) {
          const isOuterCall = renderDepth === 0;
          renderDepth += 1;
          const t0 = isOuterCall ? performance.now() : 0;
          try {
            return Reflect.apply(origRender, this, args);
          } finally {
            renderDepth -= 1;
            if (isOuterCall) {
              frameCpuSpanMs += Math.max(0, performance.now() - t0);
              frameRenderCalls += 1;
            }
          }
        };
      }

      const start = performance.now();

      const tick = (now: number) => {
        try {
          const tickStart = performance.now();
          const renderInfo = renderer.info?.render;
          const currentFrame = renderInfo?.frame;
          const drawCalls = renderInfo?.drawCalls ?? renderInfo?.calls ?? 0;
          const triangles = renderInfo?.triangles ?? 0;

          const frameAdvanced =
            typeof currentFrame === "number" && currentFrame !== lastSampledFrame;
          const hasActivity =
            frameAdvanced ||
            frameRenderCalls > 0 ||
            (typeof currentFrame !== "number" && drawCalls > 0);

          if (hasActivity) {
            drawCallsPerFrame.push(drawCalls);
            trianglesPerFrame.push(triangles);
            const fallbackSpanMs = Math.max(0, performance.now() - tickStart);
            cpuDrawSpanMsPerFrame.push(frameRenderCalls > 0 ? frameCpuSpanMs : fallbackSpanMs);
            if (typeof currentFrame === "number") {
              lastSampledFrame = currentFrame;
            }
          }

          frameCpuSpanMs = 0;
          frameRenderCalls = 0;

          if (now - start >= durationMs) {
            const totalDuration = round2(Math.max(0, now - start));
            restore();
            resolve({
              available: true,
              backend: "webgpu",
              durationMs: totalDuration,
              activeRenderedFrames: drawCallsPerFrame.length,
              drawCalls: summarizeRange(drawCallsPerFrame),
              instancedDrawCalls: { avg: 0, max: 0 },
              triangles: summarizeRange(trianglesPerFrame),
              programSwitches: { avg: 0, max: 0 },
              fboSwitches: { avg: 0, max: 0 },
              cpuDrawSpanMs: summarizeCpuSpanRange(cpuDrawSpanMsPerFrame),
            });
            return;
          }

          requestAnimationFrame(tick);
        } catch (error) {
          restore();
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      };

      requestAnimationFrame(tick);
    } catch (error) {
      restore();
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/**
 * Intercepta temporariamente as chamadas WebGL2 reais durante `durationMs` (ou amostra
 * `renderer.info.render` + span de CPU de `render()` no backend WebGPU) para medir
 * draw calls, instanced draws, triângulos, trocas de programa/FBO e span de CPU por frame,
 * mesmo quando o pipeline de pós-processamento reseta `renderer.info.render` antes do pass final.
 */
export function measureWebGlFrameProfile(durationMs = 1500): Promise<WebGlFrameProfileReport> {
  const backend = getRendererBackend();
  if (typeof requestAnimationFrame === "undefined" || typeof performance === "undefined") {
    return Promise.resolve(createEmptyWebGlFrameProfile(backend));
  }

  if (backend === "webgpu" && activeWebGlRenderer) {
    return measureWebGpuFrameProfile(activeWebGlRenderer, durationMs);
  }

  return new Promise((resolve, reject) => {
    const gl = resolveWebGl2Context(activeWebGlRenderer);
    if (!gl) {
      resolve(createEmptyWebGlFrameProfile(backend));
      return;
    }

    const origDrawElements = gl.drawElements;
    const origDrawArrays = gl.drawArrays;
    const origDrawElementsInstanced = gl.drawElementsInstanced;
    const origDrawArraysInstanced = gl.drawArraysInstanced;
    const origUseProgram = gl.useProgram;
    const origBindFramebuffer = gl.bindFramebuffer;

    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      gl.drawElements = origDrawElements;
      gl.drawArrays = origDrawArrays;
      if (origDrawElementsInstanced) {
        gl.drawElementsInstanced = origDrawElementsInstanced;
      }
      if (origDrawArraysInstanced) {
        gl.drawArraysInstanced = origDrawArraysInstanced;
      }
      gl.useProgram = origUseProgram;
      gl.bindFramebuffer = origBindFramebuffer;
    };

    const drawCallsPerFrame: number[] = [];
    const instancedDrawCallsPerFrame: number[] = [];
    const trianglesPerFrame: number[] = [];
    const programSwitchesPerFrame: number[] = [];
    const fboSwitchesPerFrame: number[] = [];
    const cpuDrawSpanMsPerFrame: number[] = [];

    let frameDrawCalls = 0;
    let frameInstancedDrawCalls = 0;
    let frameTriangles = 0;
    let frameProgramSwitches = 0;
    let frameFboSwitches = 0;
    let firstDrawTs = -1;
    let lastDrawTs = -1;

    const recordDraw = (
      mode: number,
      count: number,
      instanceCount: number,
      isInstanced: boolean,
    ) => {
      const ts = performance.now();
      if (firstDrawTs < 0) firstDrawTs = ts;
      lastDrawTs = ts;
      frameDrawCalls += 1;
      if (isInstanced) {
        frameInstancedDrawCalls += 1;
      }
      frameTriangles += countPrimitivesAsTriangles(gl, mode, count, instanceCount);
    };

    const flushFrame = () => {
      if (frameDrawCalls > 0) {
        drawCallsPerFrame.push(frameDrawCalls);
        instancedDrawCallsPerFrame.push(frameInstancedDrawCalls);
        trianglesPerFrame.push(frameTriangles);
        programSwitchesPerFrame.push(frameProgramSwitches);
        fboSwitchesPerFrame.push(frameFboSwitches);
        cpuDrawSpanMsPerFrame.push(
          firstDrawTs >= 0 && lastDrawTs >= firstDrawTs ? lastDrawTs - firstDrawTs : 0,
        );
      }
      frameDrawCalls = 0;
      frameInstancedDrawCalls = 0;
      frameTriangles = 0;
      frameProgramSwitches = 0;
      frameFboSwitches = 0;
      firstDrawTs = -1;
      lastDrawTs = -1;
    };

    try {
      gl.drawElements = function profiledDrawElements(
        mode: number,
        count: number,
        type: number,
        offset: number,
      ) {
        recordDraw(mode, count, 1, false);
        origDrawElements.call(this, mode, count, type, offset);
      };

      gl.drawArrays = function profiledDrawArrays(mode: number, first: number, count: number) {
        recordDraw(mode, count, 1, false);
        origDrawArrays.call(this, mode, first, count);
      };

      if (typeof origDrawElementsInstanced === "function") {
        gl.drawElementsInstanced = function profiledDrawElementsInstanced(
          mode: number,
          count: number,
          type: number,
          offset: number,
          instanceCount: number,
        ) {
          recordDraw(mode, count, instanceCount, true);
          origDrawElementsInstanced.call(this, mode, count, type, offset, instanceCount);
        };
      }

      if (typeof origDrawArraysInstanced === "function") {
        gl.drawArraysInstanced = function profiledDrawArraysInstanced(
          mode: number,
          first: number,
          count: number,
          instanceCount: number,
        ) {
          recordDraw(mode, count, instanceCount, true);
          origDrawArraysInstanced.call(this, mode, first, count, instanceCount);
        };
      }

      gl.useProgram = function profiledUseProgram(program: unknown) {
        frameProgramSwitches += 1;
        origUseProgram.call(this, program);
      };

      gl.bindFramebuffer = function profiledBindFramebuffer(target: number, framebuffer: unknown) {
        frameFboSwitches += 1;
        origBindFramebuffer.call(this, target, framebuffer);
      };

      const start = performance.now();

      const tick = (now: number) => {
        try {
          flushFrame();
          if (now - start >= durationMs) {
            const totalDuration = round2(Math.max(0, now - start));
            restore();
            resolve({
              available: true,
              backend,
              durationMs: totalDuration,
              activeRenderedFrames: drawCallsPerFrame.length,
              drawCalls: summarizeRange(drawCallsPerFrame),
              instancedDrawCalls: summarizeRange(instancedDrawCallsPerFrame),
              triangles: summarizeRange(trianglesPerFrame),
              programSwitches: summarizeRange(programSwitchesPerFrame),
              fboSwitches: summarizeRange(fboSwitchesPerFrame),
              cpuDrawSpanMs: summarizeCpuSpanRange(cpuDrawSpanMsPerFrame),
            });
            return;
          }
          requestAnimationFrame(tick);
        } catch (error) {
          restore();
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      };

      requestAnimationFrame(tick);
    } catch (error) {
      restore();
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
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
        jankFramesOver8ms: 0,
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
          jankFramesOver8ms: deltas.filter((d) => d > JANK_120FPS_THRESHOLD_MS).length,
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
