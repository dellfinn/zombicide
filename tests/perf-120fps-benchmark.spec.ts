import { expect, test, type Page } from "@playwright/test";

type RendererBackendKind = "webgpu" | "webgl2" | "unknown";

interface WebGlMetricRange {
  readonly avg: number;
  readonly max: number;
}

interface WebGlCpuSpanRange {
  readonly avg: number;
  readonly p95: number;
  readonly max: number;
}

interface WebGlFrameProfileReport {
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

interface FrameTimingReport {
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

interface RuntimeResourceSnapshot {
  readonly capturedAt: string;
  readonly jsHeap: {
    readonly supported: boolean;
    readonly usedMB: number | null;
    readonly totalMB: number | null;
    readonly limitMB: number | null;
  };
  readonly webgl: {
    readonly available: boolean;
    readonly geometries: number;
    readonly textures: number;
    readonly programs: number;
    readonly drawCalls: number;
    readonly triangles: number;
    readonly lines: number;
    readonly points: number;
  };
}

interface BenchmarkWindow extends Window {
  __vigiliaPerf?: {
    measureWebGlFrameProfile: (durationMs?: number) => Promise<WebGlFrameProfileReport>;
    measureFrames: (durationMs?: number) => Promise<FrameTimingReport>;
    sampleResources: () => RuntimeResourceSnapshot;
    getPointLightCount: () => number;
    getRendererBackend?: () => RendererBackendKind;
    getShaderWarmup?: () => unknown;
  };
}

/**
 * Baseline original coletado na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal)
 * antes das otimizações da iniciativa 120 FPS.
 */
const BASELINE_PRE_OPT_M4 = {
  drawCalls: 2549,
  cpuDrawSpanMs: 8.44,
  pointLights: 11,
  triangles: 914_782,
} as const;

/**
 * Baseline consolidado WebGL2 otimizado em `main` (`7d00beb`) na Missão 4 (Quest 4 · Famine,
 * 1440×813, dpr=1, Apple M4 / ANGLE Metal) usado como referência direta contra WebGPU.
 */
const BASELINE_WEBGL2_OPT_M4 = {
  commit: "7d00beb",
  drawCalls: 385,
  cpuDrawSpanMs: 2.24,
  pointLights: 3,
  jankFramesOver16ms: 0,
  jankFramesOver50ms: 0,
} as const;

const SHADER_ERROR_PATTERN = /wgsl|webgpu|shader|gpuvalidation|renderpipeline|computepipeline/i;

function getEnvVar(name: string): string | undefined {
  const proc: unknown = Reflect.get(globalThis, "process");
  if (typeof proc !== "object" || proc === null) return undefined;
  const env: unknown = Reflect.get(proc, "env");
  if (typeof env !== "object" || env === null) return undefined;
  const value: unknown = Reflect.get(env, name);
  return typeof value === "string" ? value : undefined;
}

function getProcessPlatform(): string | undefined {
  const proc: unknown = Reflect.get(globalThis, "process");
  if (typeof proc !== "object" || proc === null) return undefined;
  const platform: unknown = Reflect.get(proc, "platform");
  return typeof platform === "string" ? platform : undefined;
}

const isMacLocal = getProcessPlatform() === "darwin" && (getEnvVar("CI") ?? "") === "";
if (isMacLocal) {
  const customChromePath = getEnvVar("CHROMIUM_PATH");
  const hasCustomChromePath = customChromePath !== undefined && customChromePath !== "";
  const extraWebGpuArgs =
    getEnvVar("PERF_ENABLE_UNSAFE_WEBGPU") === "1" ? ["--enable-unsafe-webgpu"] : [];
  test.use({
    deviceScaleFactor: 1,
    // No macOS, o compositor headless sem display aplica throttling de rAF (~15 fps / 133 ms)
    // ou exige --disable-frame-rate-limit (que satura a fila Metal acima de 150 fps).
    // Rodar com janela nativa ANGLE Metal garante medição real de CVDisplayLink/VSync e WebGPU nativo.
    headless: false,
    ...(hasCustomChromePath ? {} : { channel: "chrome" }),
    launchOptions: {
      ...(hasCustomChromePath ? { executablePath: customChromePath } : {}),
      args: ["--use-gl=angle", "--use-angle=metal", "--ignore-gpu-blocklist", ...extraWebGpuArgs],
      ignoreDefaultArgs: ["--disable-gpu"],
    },
  });
}

function formatDeltaPct(measured: number, baseline: number): string {
  if (baseline === 0) return "n/a";
  const pct = ((measured - baseline) / baseline) * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

async function runCameraMotionStep(
  page: Page,
  centerX: number,
  centerY: number,
  wheelDelta: number,
  index: number,
): Promise<void> {
  await page.mouse.wheel(0, wheelDelta);
  await page.mouse.move(
    centerX + (index % 2 === 0 ? 40 : -40),
    centerY + (index % 2 === 0 ? 20 : -20),
    { steps: 4 },
  );
  await page.waitForTimeout(220);
}

/**
 * Suite automatizada de benchmark 120 FPS — Missão 4 (Quest 4 · Famine).
 * Executar com `npm run dev` ativo:
 *   `npx playwright test tests/perf-120fps-benchmark.spec.ts`
 * Modo pós-merge (valida metas finais de 120 FPS e backend WebGPU):
 *   `PERF_ASSERT_120_TARGETS=1 PERF_ASSERT_WEBGPU=1 npx playwright test tests/perf-120fps-benchmark.spec.ts`
 */
test("Benchmark 120 FPS: mede WebGPU/WebGL2 real, PointLights e frame timings na Missão 4", async ({
  page,
}, testInfo) => {
  const pageErrors: string[] = [];
  const shaderConsoleErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (SHADER_ERROR_PATTERN.test(text)) {
      shaderConsoleErrors.push(text);
    }
  });

  await page.setViewportSize({ width: 1440, height: 813 });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  // Abre Campanha Solo e inicia a Missão 4 (Fome / Quest 4 · Famine, selecionada por padrão)
  await page.getByRole("button", { name: /Campanha Solo/i }).click();
  const startSoloButton = page.getByRole("button", { name: /Iniciar Partida Solo/i });
  await expect(startSoloButton).toBeVisible({ timeout: 15_000 });
  await startSoloButton.click();

  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });

  // Aguarda o overlay de carregamento sumir (se visível) e a API __vigiliaPerf estar pronta
  const loadingOverlay = page.getByText("Preparando a mesa 3D...");
  await loadingOverlay.waitFor({ state: "hidden", timeout: 30_000 }).catch(() => {});

  await page.waitForFunction(
    () => {
      const perf = (window as BenchmarkWindow).__vigiliaPerf;
      return Boolean(perf && typeof perf.measureWebGlFrameProfile === "function");
    },
    { timeout: 20_000 },
  );

  // Aguarda shader warmup concluir para não misturar compilação inicial na medição de frames
  await page
    .waitForFunction(
      () => {
        const perf = (window as BenchmarkWindow).__vigiliaPerf;
        return Boolean(perf?.getShaderWarmup?.());
      },
      { timeout: 15_000 },
    )
    .catch(() => {});

  // Estabilização breve pós-warmup + 1 movimento inicial para compilar shaders no frustum
  const canvasBox = await canvas.boundingBox();
  expect(canvasBox).not.toBeNull();
  const centerX = (canvasBox?.x ?? 0) + (canvasBox?.width ?? 1440) / 2;
  const centerY = (canvasBox?.y ?? 0) + (canvasBox?.height ?? 813) / 2;

  await page.mouse.move(centerX, centerY);
  await page.mouse.wheel(0, -60);
  await page.waitForTimeout(300);
  await page.mouse.wheel(0, 60);
  await page.waitForTimeout(700);

  // 1) Medição real WebGPU/WebGL2 durante movimento suave de câmera (zoom + pan)
  const webglPromise = page.evaluate(() => {
    const perf = (window as BenchmarkWindow).__vigiliaPerf;
    if (!perf) {
      throw new Error("window.__vigiliaPerf não está disponível");
    }
    return perf.measureWebGlFrameProfile(2000);
  });

  const wheelSteps = [-80, -80, 80, 80, -60, 60, -60, 60];
  await wheelSteps.reduce<Promise<void>>(
    (chain, wheelDelta, index) =>
      chain.then(() => runCameraMotionStep(page, centerX, centerY, wheelDelta, index)),
    Promise.resolve(),
  );
  const profile = await webglPromise;

  // 2) Medição de frame timings com instrumentação já restaurada (sem overhead de profiling)
  const framesPromise = page.evaluate(async () => {
    const perf = (window as BenchmarkWindow).__vigiliaPerf;
    if (!perf) {
      throw new Error("window.__vigiliaPerf não está disponível");
    }
    const frames = await perf.measureFrames(2000);
    const resources = perf.sampleResources();
    const pointLights = perf.getPointLightCount();
    const backend: RendererBackendKind = perf.getRendererBackend?.() ?? "unknown";
    let rendererInfo = "unknown";
    if (backend === "webgpu") {
      rendererInfo = "webgpu";
    } else {
      const canvasEl = document.querySelector("canvas");
      const gl = canvasEl?.getContext("webgl2");
      const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
      rendererInfo = dbg ? String(gl?.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "unknown";
    }
    return { frames, resources, pointLights, backend, rendererInfo };
  });

  await wheelSteps.reduce<Promise<void>>(
    (chain, wheelDelta, index) =>
      chain.then(() => runCameraMotionStep(page, centerX, centerY, wheelDelta, index)),
    Promise.resolve(),
  );
  const { frames, resources, pointLights, backend, rendererInfo } = await framesPromise;
  console.log(`Renderer Backend: ${backend} (${rendererInfo})`);

  const summaryRows = [
    {
      metric: "Renderer backend",
      measured: backend,
      webgl2Opt: "webgl2",
      deltaVsWebgl2: "-",
      preOpt: "webgl2",
    },
    {
      metric: "Draw calls (avg / max)",
      measured: `${profile.drawCalls.avg} / ${profile.drawCalls.max}`,
      webgl2Opt: String(BASELINE_WEBGL2_OPT_M4.drawCalls),
      deltaVsWebgl2: formatDeltaPct(profile.drawCalls.avg, BASELINE_WEBGL2_OPT_M4.drawCalls),
      preOpt: String(BASELINE_PRE_OPT_M4.drawCalls),
    },
    {
      metric: "Instanced draws (avg / max)",
      measured: `${profile.instancedDrawCalls.avg} / ${profile.instancedDrawCalls.max}`,
      webgl2Opt: "-",
      deltaVsWebgl2: "-",
      preOpt: "-",
    },
    {
      metric: "Triangles (avg / max)",
      measured: `${Math.round(profile.triangles.avg)} / ${Math.round(profile.triangles.max)}`,
      webgl2Opt: "-",
      deltaVsWebgl2: "-",
      preOpt: String(BASELINE_PRE_OPT_M4.triangles),
    },
    {
      metric: "Program switches (avg / max)",
      measured: `${profile.programSwitches.avg} / ${profile.programSwitches.max}`,
      webgl2Opt: "-",
      deltaVsWebgl2: "-",
      preOpt: "819",
    },
    {
      metric: "FBO switches (avg / max)",
      measured: `${profile.fboSwitches.avg} / ${profile.fboSwitches.max}`,
      webgl2Opt: "-",
      deltaVsWebgl2: "-",
      preOpt: "36",
    },
    {
      metric: "CPU draw span ms (avg / p95 / max)",
      measured: `${profile.cpuDrawSpanMs.avg} / ${profile.cpuDrawSpanMs.p95} / ${profile.cpuDrawSpanMs.max}`,
      webgl2Opt: String(BASELINE_WEBGL2_OPT_M4.cpuDrawSpanMs),
      deltaVsWebgl2: formatDeltaPct(
        profile.cpuDrawSpanMs.avg,
        BASELINE_WEBGL2_OPT_M4.cpuDrawSpanMs,
      ),
      preOpt: String(BASELINE_PRE_OPT_M4.cpuDrawSpanMs),
    },
    {
      metric: "PointLights ativos",
      measured: String(pointLights),
      webgl2Opt: String(BASELINE_WEBGL2_OPT_M4.pointLights),
      deltaVsWebgl2: formatDeltaPct(pointLights, BASELINE_WEBGL2_OPT_M4.pointLights),
      preOpt: String(BASELINE_PRE_OPT_M4.pointLights),
    },
    {
      metric: "FPS / Frame p95 (ms)",
      measured: `${frames.fps} fps / ${frames.frameTimeMs.p95} ms`,
      webgl2Opt: "-",
      deltaVsWebgl2: "-",
      preOpt: "-",
    },
    {
      metric: "Jank frames (>8ms / >16ms / >50ms)",
      measured: `${frames.jankFramesOver8ms} / ${frames.jankFramesOver16ms} / ${frames.jankFramesOver50ms}`,
      webgl2Opt: `- / ${BASELINE_WEBGL2_OPT_M4.jankFramesOver16ms} / ${BASELINE_WEBGL2_OPT_M4.jankFramesOver50ms}`,
      deltaVsWebgl2: "-",
      preOpt: "-",
    },
  ];

  console.log(
    "\n=== Benchmark 120 FPS — Missão 4 (Quest 4 · Famine) [WebGPU vs WebGL2 7d00beb] ===",
  );
  console.table(summaryRows);

  await testInfo.attach("perf-120fps-benchmark.json", {
    body: JSON.stringify(
      {
        backend,
        rendererInfo,
        shaderConsoleErrors,
        baselinePreOpt: BASELINE_PRE_OPT_M4,
        baselineWebgl2Opt: BASELINE_WEBGL2_OPT_M4,
        profile,
        frames,
        resources,
        pointLights,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });

  // Assertions de sanidade
  expect(pageErrors).toEqual([]);
  expect(shaderConsoleErrors).toEqual([]);
  expect(profile.available).toBe(true);
  expect(profile.activeRenderedFrames).toBeGreaterThan(0);
  expect(profile.drawCalls.avg).toBeGreaterThan(0);
  expect(profile.cpuDrawSpanMs.avg).toBeGreaterThanOrEqual(0);
  expect(frames.jankFramesOver50ms).toBe(0);

  if (getEnvVar("PERF_ASSERT_WEBGPU") === "1") {
    expect(backend).toBe("webgpu");
  }

  // Modo pós-merge das 5 branches: valida as metas finais de 120 FPS
  if (getEnvVar("PERF_ASSERT_120_TARGETS") === "1") {
    expect(profile.drawCalls.avg).toBeLessThan(600);
    expect(pointLights).toBeLessThanOrEqual(5);
    expect(profile.cpuDrawSpanMs.avg).toBeLessThan(5.0);
  }
});
