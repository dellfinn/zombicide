import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { ALL_MISSION_NUMBERS, DEFAULT_MISSION_SEEDS } from "../packages/engine/benchmark/index.ts";
import type { ScenarioNumber } from "../packages/engine/scenarios/types.ts";
import { sortImmutable } from "../packages/engine/singleplayer/sortHelper.ts";

interface ShaderWarmupSnapshot {
  readonly proceduralCompiled: boolean;
  readonly gltfModelsPreloaded: number;
  readonly gltfModelsCompiled: number;
  readonly durationMs: number;
}

interface LongTaskSample {
  readonly startTime: number;
  readonly duration: number;
}

interface FrameStallSample {
  readonly ts: number;
  readonly dt: number;
}

interface LoadingBootTelemetry {
  readonly backend: string;
  readonly domContentLoadedMs: number;
  readonly loadEventMs: number;
  readonly fcpMs: number | null;
  readonly shaderWarmupMs: number | null;
  readonly gltfPreloaded: number;
  readonly gltfCompiled: number;
  readonly longTasksOver50ms: number;
  readonly totalBlockingMs: number;
  readonly maxLongTaskMs: number;
  readonly postReadyLongTasks: number;
  readonly postReadyTbtMs: number;
  readonly postReadyMaxLongTaskMs: number;
  readonly postReadyMaxFrameStallMs: number;
  readonly totalRequests: number;
  readonly totalTransferMB: number;
  readonly glbCount: number;
  readonly glbTransferMB: number;
  readonly glbMaxDurationMs: number;
  readonly textureCount: number;
  readonly textureTransferMB: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly gpuTextures: number;
  readonly pointLights: number;
  readonly jsHeapMB: number | null;
}

interface MissionInitialLoadingResult {
  readonly scenarioId: ScenarioNumber;
  readonly seed: number;
  readonly backend: string;
  readonly canvasVisibleMs: number;
  readonly sceneReadyMs: number;
  readonly firstActionMs: number;
  readonly domContentLoadedMs: number;
  readonly loadEventMs: number;
  readonly fcpMs: number | null;
  readonly shaderWarmupMs: number | null;
  readonly gltfPreloaded: number;
  readonly gltfCompiled: number;
  readonly longTasksOver50ms: number;
  readonly totalBlockingMs: number;
  readonly maxLongTaskMs: number;
  readonly postReadyLongTasks: number;
  readonly postReadyTbtMs: number;
  readonly postReadyMaxLongTaskMs: number;
  readonly postReadyMaxFrameStallMs: number;
  readonly totalRequests: number;
  readonly totalTransferMB: number;
  readonly glbCount: number;
  readonly glbTransferMB: number;
  readonly glbMaxDurationMs: number;
  readonly textureCount: number;
  readonly textureTransferMB: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly gpuTextures: number;
  readonly pointLights: number;
  readonly jsHeapMB: number | null;
}

interface BootPerfWindow extends Window {
  __bootLongTasks?: LongTaskSample[];
  __bootFrameStalls?: FrameStallSample[];
  __vigiliaPerf?: {
    getRendererBackend?: () => string;
    getPointLightCount?: () => number;
    getShaderWarmup?: () => ShaderWarmupSnapshot | null;
    sampleResources?: () => {
      readonly jsHeap?: { readonly usedMB: number | null };
      readonly webgl?: {
        readonly drawCalls: number;
        readonly triangles: number;
        readonly geometries: number;
        readonly textures: number;
      };
    };
  };
}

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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseMissionList(): readonly ScenarioNumber[] {
  const raw = getEnvVar("PERF_LOADING_MISSIONS");
  if (raw === undefined || raw.trim() === "") {
    return ALL_MISSION_NUMBERS;
  }
  const parsed = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((n): n is ScenarioNumber => Number.isInteger(n) && n >= 0 && n <= 10);
  return parsed.length > 0 ? parsed : ALL_MISSION_NUMBERS;
}

function parsePostReadyWindowMs(): number {
  const raw = getEnvVar("PERF_POST_READY_MS");
  if (raw === undefined || raw.trim() === "") return 4500;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed >= 500 ? parsed : 4500;
}

function computePercentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return round2(sorted[idx] ?? 0);
}

async function runInitialLoadingForMission(
  browser: Browser,
  scenarioId: ScenarioNumber,
): Promise<{
  readonly result: MissionInitialLoadingResult;
  readonly pageErrors: readonly string[];
}> {
  const seed = DEFAULT_MISSION_SEEDS[scenarioId];
  const postReadyWindowMs = parsePostReadyWindowMs();
  const rawRenderer = getEnvVar("PERF_RENDERER")?.trim().toLowerCase();
  const rendererParam = rawRenderer === "webgl" ? "webgl" : "webgpu";

  const context = await browser.newContext({
    viewport: { width: 1440, height: 813 },
    deviceScaleFactor: 1,
  });
  const page: Page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.addInitScript(() => {
    const w = window as BootPerfWindow;
    const tasks: LongTaskSample[] = [];
    const stalls: FrameStallSample[] = [];
    w.__bootLongTasks = tasks;
    w.__bootFrameStalls = stalls;
    if (typeof performance.setResourceTimingBufferSize === "function") {
      performance.setResourceTimingBufferSize(4000);
    }
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration >= 50) {
            tasks.push({ startTime: entry.startTime, duration: entry.duration });
          }
        }
      });
      obs.observe({ entryTypes: ["longtask"] });
    } catch {
      /* PerformanceObserver longtask indisponível */
    }
    let lastRaf = performance.now();
    const trackRaf = (now: number) => {
      const dt = now - lastRaf;
      if (dt >= 50) {
        stalls.push({ ts: now, dt });
      }
      lastRaf = now;
      requestAnimationFrame(trackRaf);
    };
    requestAnimationFrame(trackRaf);
  });

  try {
    const rawPort = getEnvVar("PERF_PORT")?.trim();
    const perfPort = rawPort !== undefined && rawPort !== "" ? rawPort : "5173";
    const navStartedAt = performance.now();
    await page.goto(
      `http://localhost:${perfPort}/?autostart=1&scenario=${scenarioId}&seed=${seed}&renderer=${rendererParam}`,
      { waitUntil: "domcontentloaded" },
    );

    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeVisible({ timeout: 35_000 });
    const canvasVisibleMs = round2(performance.now() - navStartedAt);

    await page.getByText("Preparando a mesa 3D...").waitFor({ state: "hidden", timeout: 45_000 });
    const sceneReadyMs = round2(performance.now() - navStartedAt);
    const readyPerfNow = await page.evaluate(() => performance.now());

    // Mede responsividade real da primeira ação imediatamente após o overlay sumir
    const firstActionStart = performance.now();
    const moveButton = page.getByRole("button", { name: /MOVER/i }).first();
    const isMoveVisible = await moveButton
      .waitFor({ state: "visible", timeout: 2_000 })
      .then(() => true)
      .catch(() => false);
    if (isMoveVisible) {
      await moveButton.click({ timeout: 15_000 });
    }
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              resolve();
            });
          });
        }),
    );
    const firstActionMs = round2(performance.now() - firstActionStart);

    // Observa janela pós-overlay para capturar travamentos de hidratação/compilação tardia
    const elapsedSinceReady = performance.now() - firstActionStart;
    const remainingWindowMs = Math.max(0, postReadyWindowMs - elapsedSinceReady);
    if (remainingWindowMs > 0) {
      await page.waitForTimeout(remainingWindowMs);
    }

    const telemetry = await page.evaluate((readyTs: number): LoadingBootTelemetry => {
      const w = window as BootPerfWindow;
      const perf = w.__vigiliaPerf;
      const warmup = perf?.getShaderWarmup?.() ?? null;
      const resources = perf?.sampleResources?.();

      const navEntries = performance.getEntriesByType("navigation");
      const firstNav = navEntries[0];
      const navEntry = firstNav instanceof PerformanceNavigationTiming ? firstNav : undefined;
      const paintEntries = performance.getEntriesByType("paint");
      const fcpEntry = paintEntries.find((e) => e.name === "first-contentful-paint");

      const rawResources = performance.getEntriesByType("resource");

      let totalTransferBytes = 0;
      let glbCount = 0;
      let glbTransferBytes = 0;
      let glbMaxDurationMs = 0;
      let textureCount = 0;
      let textureTransferBytes = 0;
      let totalRequests = 0;

      for (const entry of rawResources) {
        if (!(entry instanceof PerformanceResourceTiming)) continue;
        totalRequests += 1;
        const size = entry.encodedBodySize > 0 ? entry.encodedBodySize : entry.transferSize;
        totalTransferBytes += size;
        const lower = entry.name.toLowerCase();
        if (lower.includes(".glb") || lower.includes(".gltf")) {
          glbCount += 1;
          glbTransferBytes += size;
          if (entry.duration > glbMaxDurationMs) {
            glbMaxDurationMs = entry.duration;
          }
        } else if (
          lower.includes(".webp") ||
          lower.includes(".png") ||
          lower.includes(".jpg") ||
          lower.includes(".jpeg") ||
          lower.includes(".ktx2")
        ) {
          textureCount += 1;
          textureTransferBytes += size;
        }
      }

      const allLongTasks = w.__bootLongTasks ?? [];
      let preLongTasks = 0;
      let totalBlockingMs = 0;
      let maxLongTaskMs = 0;
      let postReadyLongTasks = 0;
      let postReadyTbtMs = 0;
      let postReadyMaxLongTaskMs = 0;

      for (const task of allLongTasks) {
        if (task.startTime < readyTs) {
          preLongTasks += 1;
          totalBlockingMs += Math.max(0, task.duration - 50);
          if (task.duration > maxLongTaskMs) maxLongTaskMs = task.duration;
        } else {
          postReadyLongTasks += 1;
          postReadyTbtMs += Math.max(0, task.duration - 50);
          if (task.duration > postReadyMaxLongTaskMs) postReadyMaxLongTaskMs = task.duration;
        }
      }

      const allStalls = w.__bootFrameStalls ?? [];
      let postReadyMaxFrameStallMs = 0;
      for (const stall of allStalls) {
        if (stall.ts >= readyTs && stall.dt > postReadyMaxFrameStallMs) {
          postReadyMaxFrameStallMs = stall.dt;
        }
      }

      return {
        backend: perf?.getRendererBackend?.() ?? "unknown",
        domContentLoadedMs: Math.round((navEntry?.domContentLoadedEventEnd ?? 0) * 100) / 100,
        loadEventMs: Math.round((navEntry?.loadEventEnd ?? 0) * 100) / 100,
        fcpMs: fcpEntry ? Math.round(fcpEntry.startTime * 100) / 100 : null,
        shaderWarmupMs: warmup ? Math.round(warmup.durationMs * 100) / 100 : null,
        gltfPreloaded: warmup?.gltfModelsPreloaded ?? 0,
        gltfCompiled: warmup?.gltfModelsCompiled ?? 0,
        longTasksOver50ms: preLongTasks,
        totalBlockingMs: Math.round(totalBlockingMs * 100) / 100,
        maxLongTaskMs: Math.round(maxLongTaskMs * 100) / 100,
        postReadyLongTasks,
        postReadyTbtMs: Math.round(postReadyTbtMs * 100) / 100,
        postReadyMaxLongTaskMs: Math.round(postReadyMaxLongTaskMs * 100) / 100,
        postReadyMaxFrameStallMs: Math.round(postReadyMaxFrameStallMs * 100) / 100,
        totalRequests,
        totalTransferMB: Math.round((totalTransferBytes / (1024 * 1024)) * 100) / 100,
        glbCount,
        glbTransferMB: Math.round((glbTransferBytes / (1024 * 1024)) * 100) / 100,
        glbMaxDurationMs: Math.round(glbMaxDurationMs * 100) / 100,
        textureCount,
        textureTransferMB: Math.round((textureTransferBytes / (1024 * 1024)) * 100) / 100,
        drawCalls: resources?.webgl?.drawCalls ?? 0,
        triangles: resources?.webgl?.triangles ?? 0,
        geometries: resources?.webgl?.geometries ?? 0,
        gpuTextures: resources?.webgl?.textures ?? 0,
        pointLights: perf?.getPointLightCount?.() ?? 0,
        jsHeapMB: resources?.jsHeap?.usedMB ?? null,
      };
    }, readyPerfNow);

    const result: MissionInitialLoadingResult = {
      scenarioId,
      seed,
      backend: telemetry.backend,
      canvasVisibleMs,
      sceneReadyMs,
      firstActionMs,
      domContentLoadedMs: telemetry.domContentLoadedMs,
      loadEventMs: telemetry.loadEventMs,
      fcpMs: telemetry.fcpMs,
      shaderWarmupMs: telemetry.shaderWarmupMs,
      gltfPreloaded: telemetry.gltfPreloaded,
      gltfCompiled: telemetry.gltfCompiled,
      longTasksOver50ms: telemetry.longTasksOver50ms,
      totalBlockingMs: telemetry.totalBlockingMs,
      maxLongTaskMs: telemetry.maxLongTaskMs,
      postReadyLongTasks: telemetry.postReadyLongTasks,
      postReadyTbtMs: telemetry.postReadyTbtMs,
      postReadyMaxLongTaskMs: telemetry.postReadyMaxLongTaskMs,
      postReadyMaxFrameStallMs: telemetry.postReadyMaxFrameStallMs,
      totalRequests: telemetry.totalRequests,
      totalTransferMB: telemetry.totalTransferMB,
      glbCount: telemetry.glbCount,
      glbTransferMB: telemetry.glbTransferMB,
      glbMaxDurationMs: telemetry.glbMaxDurationMs,
      textureCount: telemetry.textureCount,
      textureTransferMB: telemetry.textureTransferMB,
      drawCalls: telemetry.drawCalls,
      triangles: telemetry.triangles,
      geometries: telemetry.geometries,
      gpuTextures: telemetry.gpuTextures,
      pointLights: telemetry.pointLights,
      jsHeapMB: telemetry.jsHeapMB,
    };

    return { result, pageErrors };
  } finally {
    await context.close();
  }
}

const isUncapped = getEnvVar("PERF_UNCAPPED") === "1";
const isHeadless = getEnvVar("PERF_HEADLESS") === "1";
const isMacLocal = getProcessPlatform() === "darwin" && (getEnvVar("CI") ?? "") === "";

/**
 * Benchmark E2E 3D — Loading Inicial + Responsividade Pós-Overlay (M0 a M10 sequenciais).
 *
 * Executar com `npm run dev` ativo:
 *   `npm run bench:3d:loading`
 *
 * Conectando a um Chrome já aberto com `--remote-debugging-port=9222`:
 *   `PERF_CDP_PORT=9222 npm run bench:3d:loading`
 */
test("Benchmark E2E 3D — Loading Inicial (Missões 0 a 10 sequenciais)", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(360_000);

  const cdpPort = getEnvVar("PERF_CDP_PORT");
  const useCdp = cdpPort !== undefined && cdpPort.trim() !== "";
  const customChromePath = getEnvVar("CHROMIUM_PATH");
  const hasCustomChromePath = customChromePath !== undefined && customChromePath !== "";
  const uncappedArgs = isUncapped ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [];

  const browser = useCdp
    ? await chromium.connectOverCDP(`http://localhost:${cdpPort.trim()}`)
    : await chromium.launch({
        headless: isHeadless,
        ...(isMacLocal && !hasCustomChromePath && !isHeadless ? { channel: "chrome" } : {}),
        ...(hasCustomChromePath ? { executablePath: customChromePath } : {}),
        args: [
          "--use-gl=angle",
          "--use-angle=metal",
          "--enable-unsafe-webgpu",
          "--ignore-gpu-blocklist",
          ...uncappedArgs,
        ],
        ignoreDefaultArgs: ["--disable-gpu"],
      });

  const missionsToRun = parseMissionList();
  const results: MissionInitialLoadingResult[] = [];
  const allErrors: string[] = [];

  const executeMission = async (scenarioId: ScenarioNumber): Promise<void> => {
    const { result, pageErrors } = await runInitialLoadingForMission(browser, scenarioId);
    results.push(result);
    for (const err of pageErrors) {
      allErrors.push(`M${scenarioId}: ${err}`);
    }
  };

  try {
    await missionsToRun.reduce<Promise<void>>(
      (chain, scenarioId) => chain.then(() => executeMission(scenarioId)),
      Promise.resolve(),
    );
  } finally {
    await browser.close();
  }

  console.log("\n=== Benchmark E2E 3D — Loading Inicial + Pós-Overlay (M0 a M10) ===");
  console.table(
    results.map((r) => ({
      missao: `M${r.scenarioId}`,
      backend: r.backend,
      sceneReadyMs: r.sceneReadyMs,
      firstActMs: r.firstActionMs,
      warmupMs: r.shaderWarmupMs ?? "-",
      preTbtMs: r.totalBlockingMs,
      postTbtMs: r.postReadyTbtMs,
      postMaxStallMs: r.postReadyMaxFrameStallMs,
      postLT: r.postReadyLongTasks,
      "glb(#/MB)": `${r.glbCount}/${r.glbTransferMB}`,
      "tex(#/MB)": `${r.textureCount}/${r.textureTransferMB}`,
      draws: r.drawCalls,
    })),
  );

  const sortedReady = sortImmutable(
    results.map((r) => r.sceneReadyMs),
    (a, b) => a - b,
  );
  const sortedFirstAct = sortImmutable(
    results.map((r) => r.firstActionMs),
    (a, b) => a - b,
  );
  const sortedWarmup = sortImmutable(
    results.map((r) => r.shaderWarmupMs).filter((v): v is number => v !== null),
    (a, b) => a - b,
  );
  const sortedTbt = sortImmutable(
    results.map((r) => r.totalBlockingMs),
    (a, b) => a - b,
  );
  const sortedPostTbt = sortImmutable(
    results.map((r) => r.postReadyTbtMs),
    (a, b) => a - b,
  );
  const sortedPostStall = sortImmutable(
    results.map((r) => r.postReadyMaxFrameStallMs),
    (a, b) => a - b,
  );

  const summary = {
    missionsCount: results.length,
    sceneReadyMs: {
      min: round2(sortedReady[0] ?? 0),
      p50: computePercentile(sortedReady, 0.5),
      p95: computePercentile(sortedReady, 0.95),
      max: round2(sortedReady.at(-1) ?? 0),
    },
    firstActionMs: {
      min: round2(sortedFirstAct[0] ?? 0),
      p50: computePercentile(sortedFirstAct, 0.5),
      p95: computePercentile(sortedFirstAct, 0.95),
      max: round2(sortedFirstAct.at(-1) ?? 0),
    },
    shaderWarmupMs: {
      min: round2(sortedWarmup[0] ?? 0),
      p50: computePercentile(sortedWarmup, 0.5),
      p95: computePercentile(sortedWarmup, 0.95),
      max: round2(sortedWarmup.at(-1) ?? 0),
    },
    totalBlockingMs: {
      min: round2(sortedTbt[0] ?? 0),
      p50: computePercentile(sortedTbt, 0.5),
      p95: computePercentile(sortedTbt, 0.95),
      max: round2(sortedTbt.at(-1) ?? 0),
    },
    postReadyTbtMs: {
      min: round2(sortedPostTbt[0] ?? 0),
      p50: computePercentile(sortedPostTbt, 0.5),
      p95: computePercentile(sortedPostTbt, 0.95),
      max: round2(sortedPostTbt.at(-1) ?? 0),
    },
    postReadyMaxFrameStallMs: {
      min: round2(sortedPostStall[0] ?? 0),
      p50: computePercentile(sortedPostStall, 0.5),
      p95: computePercentile(sortedPostStall, 0.95),
      max: round2(sortedPostStall.at(-1) ?? 0),
    },
  };

  console.log("\n=== Resumo Estatístico do Loading + Pós-Overlay (M0 a M10) ===");
  console.table([
    {
      metrica: "sceneReadyMs (overlay oculto)",
      min: summary.sceneReadyMs.min,
      p50: summary.sceneReadyMs.p50,
      p95: summary.sceneReadyMs.p95,
      max: summary.sceneReadyMs.max,
    },
    {
      metrica: "firstActionMs (1a ação real)",
      min: summary.firstActionMs.min,
      p50: summary.firstActionMs.p50,
      p95: summary.firstActionMs.p95,
      max: summary.firstActionMs.max,
    },
    {
      metrica: "shaderWarmupMs",
      min: summary.shaderWarmupMs.min,
      p50: summary.shaderWarmupMs.p50,
      p95: summary.shaderWarmupMs.p95,
      max: summary.shaderWarmupMs.max,
    },
    {
      metrica: "preReadyTbtMs (TBT boot)",
      min: summary.totalBlockingMs.min,
      p50: summary.totalBlockingMs.p50,
      p95: summary.totalBlockingMs.p95,
      max: summary.totalBlockingMs.max,
    },
    {
      metrica: "postReadyTbtMs (TBT 4.5s pós-overlay)",
      min: summary.postReadyTbtMs.min,
      p50: summary.postReadyTbtMs.p50,
      p95: summary.postReadyTbtMs.p95,
      max: summary.postReadyTbtMs.max,
    },
    {
      metrica: "postReadyMaxFrameStallMs (pior stall)",
      min: summary.postReadyMaxFrameStallMs.min,
      p50: summary.postReadyMaxFrameStallMs.p50,
      p95: summary.postReadyMaxFrameStallMs.p95,
      max: summary.postReadyMaxFrameStallMs.max,
    },
  ]);

  await testInfo.attach("e2e-initial-loading-missions.json", {
    body: JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        summary,
        missions: results,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });

  expect(allErrors, `Erros de página: ${allErrors.join("; ")}`).toEqual([]);
  expect(results.length).toBe(missionsToRun.length);
  for (const r of results) {
    expect(r.sceneReadyMs, `Missão ${r.scenarioId} não finalizou loading`).toBeGreaterThan(0);
  }
});
