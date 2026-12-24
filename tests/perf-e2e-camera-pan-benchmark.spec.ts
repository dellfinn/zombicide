import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { DEFAULT_MISSION_SEEDS } from "../packages/engine/benchmark/index.ts";
import type { ScenarioNumber } from "../packages/engine/scenarios/types.ts";
import { sortImmutable } from "../packages/engine/singleplayer/sortHelper.ts";

interface BenchmarkDriverStateSnapshot {
  readonly scenarioNumber: number;
  readonly seed: number;
  readonly round: number;
  readonly revision: number;
  readonly status: "in_progress" | "victory" | "defeat";
  readonly activePlayerId: string;
  readonly activeZoneId: string;
  readonly activeIsVault: boolean;
  readonly enemyCount: number;
  readonly aliveSurvivors: number;
  readonly hasDiceRoll: boolean;
  readonly presentationQueueLength: number;
}

interface BenchmarkCameraPlacement {
  readonly playerId: string;
  readonly characterId: string;
  readonly zoneId: string;
  readonly isVault: boolean;
}

interface CameraPanBucket {
  readonly frames: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly jankOver8ms: number;
  readonly jankOver16ms: number;
  readonly jankOver50ms: number;
}

interface RawCameraPanTelemetry {
  readonly backend: string;
  readonly placements: readonly BenchmarkCameraPlacement[];
  readonly transitionsExecuted: number;
  readonly totalDurationMs: number;
  readonly allDeltas: readonly number[];
  readonly byTransitionDeltas: Readonly<Record<string, readonly number[]>>;
  readonly longTasks: readonly number[];
  readonly drawCalls: number;
  readonly triangles: number;
  readonly pointLights: number;
  readonly jsHeapMB: number | null;
}

interface CameraPanMissionResult {
  readonly scenarioId: ScenarioNumber;
  readonly seed: number;
  readonly backend: string;
  readonly uncapped: boolean;
  readonly transitionsExecuted: number;
  readonly totalDurationMs: number;
  readonly totalFrames: number;
  readonly fps: number;
  readonly frameTimeMs: {
    readonly mean: number;
    readonly p50: number;
    readonly p95: number;
    readonly p99: number;
    readonly max: number;
  };
  readonly jankOver8ms: number;
  readonly jankOver16ms: number;
  readonly jankOver50ms: number;
  readonly longTasksOver50ms: number;
  readonly maxLongTaskMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly pointLights: number;
  readonly jsHeapMB: number | null;
  readonly transitionFrames: Readonly<Record<string, CameraPanBucket>>;
}

interface BenchWindow extends Window {
  __vigiliaPerf?: {
    getRendererBackend?: () => string;
    getPointLightCount?: () => number;
    getShaderWarmup?: () => unknown;
    sampleResources?: () => {
      readonly jsHeap?: { readonly usedMB: number | null };
      readonly webgl?: { readonly drawCalls: number; readonly triangles: number };
    };
  };
  __ZOMBICIDE_BENCH__?: {
    getState: () => BenchmarkDriverStateSnapshot;
    dispatchCommand: (command: { readonly type: "end_turn" }) => void;
    dismissOverlays: () => void;
    setupCameraPanStressLayout: () => readonly BenchmarkCameraPlacement[];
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

function summarizeFrameSamples(samples: readonly number[]): CameraPanBucket {
  const sorted = sortImmutable(samples, (a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p50Idx = Math.floor(sorted.length * 0.5);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    frames: sorted.length,
    meanMs: round2(sum / Math.max(1, sorted.length)),
    p50Ms: round2(sorted[p50Idx] ?? 0),
    p95Ms: round2(sorted[p95Idx] ?? 0),
    maxMs: round2(sorted.at(-1) ?? 0),
    jankOver8ms: sorted.filter((d) => d > 8.33).length,
    jankOver16ms: sorted.filter((d) => d > 16.67).length,
    jankOver50ms: sorted.filter((d) => d > 50).length,
  };
}

const isUncapped = getEnvVar("PERF_UNCAPPED") === "1";
const isHeadless = getEnvVar("PERF_HEADLESS") === "1";
const isMacLocal = getProcessPlatform() === "darwin" && (getEnvVar("CI") ?? "") === "";

if (isMacLocal) {
  const customChromePath = getEnvVar("CHROMIUM_PATH");
  const hasCustomChromePath = customChromePath !== undefined && customChromePath !== "";
  const uncappedArgs = isUncapped ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [];
  test.use({
    deviceScaleFactor: 1,
    headless: isHeadless,
    ...(hasCustomChromePath || isHeadless ? {} : { channel: "chrome" }),
    launchOptions: {
      ...(hasCustomChromePath ? { executablePath: customChromePath } : {}),
      args: [
        "--use-gl=angle",
        "--use-angle=metal",
        "--enable-unsafe-webgpu",
        "--ignore-gpu-blocklist",
        ...uncappedArgs,
      ],
      ignoreDefaultArgs: ["--disable-gpu"],
    },
  });
}

function parseCameraBenchmarkMissions(): readonly ScenarioNumber[] {
  const raw = getEnvVar("PERF_CAMERA_MISSIONS");
  if (raw === undefined || raw.trim() === "") {
    return [1, 4];
  }
  const parsed = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((n): n is ScenarioNumber => Number.isInteger(n) && n >= 0 && n <= 10);
  return parsed.length > 0 ? parsed : [1, 4];
}

async function runCameraPanBenchmarkForMission(
  browser: Browser,
  scenarioId: ScenarioNumber,
  panCycles: number,
  panWindowMs: number,
): Promise<{ readonly result: CameraPanMissionResult; readonly pageErrors: readonly string[] }> {
  const seed = DEFAULT_MISSION_SEEDS[scenarioId];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 813 },
    deviceScaleFactor: 1,
  });
  const page: Page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  try {
    await page.goto(
      `http://localhost:5173/?autostart=1&scenario=${scenarioId}&seed=${seed}&renderer=webgpu`,
      { waitUntil: "domcontentloaded" },
    );

    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeVisible({ timeout: 30_000 });
    await page
      .getByText("Preparando a mesa 3D...")
      .waitFor({ state: "hidden", timeout: 30_000 })
      .catch(() => {});

    await page.waitForFunction(
      () => {
        const w = window as BenchWindow;
        return Boolean(w.__vigiliaPerf && w.__ZOMBICIDE_BENCH__);
      },
      { timeout: 25_000 },
    );

    await page
      .waitForFunction(
        () => {
          const w = window as BenchWindow;
          return Boolean(w.__vigiliaPerf?.getShaderWarmup?.());
        },
        { timeout: 20_000 },
      )
      .catch(() => {});

    await page.waitForTimeout(400);

    const raw = await page.evaluate(
      async ({
        cycles,
        windowMs,
      }: {
        readonly cycles: number;
        readonly windowMs: number;
      }): Promise<RawCameraPanTelemetry> => {
        const w = window as BenchWindow;
        const bench = w.__ZOMBICIDE_BENCH__;
        const perf = w.__vigiliaPerf;
        if (!bench || !perf) {
          throw new Error("Driver de benchmark ou __vigiliaPerf indisponível");
        }

        const placements = bench.setupCameraPanStressLayout();
        // Aguarda a câmera assentar no primeiro herói antes de começar a cronometrar
        await new Promise<void>((r) => {
          setTimeout(r, 750);
        });

        const allDeltas: number[] = [];
        const byTransition: Record<string, number[]> = {};
        const longTasks: number[] = [];
        let currentTag = "idle";
        let samplingActive = true;
        let lastRaf = performance.now();
        const startedAt = lastRaf;

        let observer: PerformanceObserver | null = null;
        try {
          observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.duration >= 50) {
                longTasks.push(entry.duration);
              }
            }
          });
          observer.observe({ entryTypes: ["longtask"] });
        } catch {
          observer = null;
        }

        const onRaf = (now: number) => {
          const dt = now - lastRaf;
          lastRaf = now;
          if (dt > 0 && currentTag !== "idle") {
            allDeltas.push(dt);
            const bucket = byTransition[currentTag];
            if (bucket !== undefined) {
              bucket.push(dt);
            } else {
              byTransition[currentTag] = [dt];
            }
          }
          if (samplingActive) {
            requestAnimationFrame(onRaf);
          }
        };
        requestAnimationFrame(onRaf);

        let transitionsExecuted = 0;

        const runOneTransition = async (): Promise<void> => {
          const before = bench.getState();
          if (before.status !== "in_progress") return;

          if (before.hasDiceRoll || before.presentationQueueLength > 0) {
            bench.dismissOverlays();
            await new Promise<void>((r) => {
              setTimeout(r, 30);
            });
          }

          bench.dispatchCommand({ type: "end_turn" });

          // Espera 1 frame para ler o novo estado ativo e classificar o tipo de pan
          await new Promise<void>((r) => {
            requestAnimationFrame(() => {
              r();
            });
          });

          const after = bench.getState();
          const roundChanged = after.round > before.round;
          if (roundChanged) {
            currentTag = "pan_round_wrap_zombie_phase";
          } else if (!before.activeIsVault && after.activeIsVault) {
            currentTag = "pan_surface_to_vault";
          } else if (before.activeIsVault && !after.activeIsVault) {
            currentTag = "pan_vault_to_surface";
          } else if (before.activeIsVault && after.activeIsVault) {
            currentTag = "pan_vault_to_vault";
          } else {
            currentTag = "pan_cross_map";
          }
          transitionsExecuted += 1;

          // Amostra toda a duração do pan de câmera (520ms) + folga de estabilização
          await new Promise<void>((r) => {
            setTimeout(r, windowMs);
          });

          currentTag = "idle";

          const settled = bench.getState();
          if (settled.hasDiceRoll || settled.presentationQueueLength > 0) {
            bench.dismissOverlays();
            await new Promise<void>((r) => {
              setTimeout(r, 40);
            });
          }
        };

        await Array.from({ length: cycles }).reduce<Promise<void>>(
          (chain) => chain.then(() => runOneTransition()),
          Promise.resolve(),
        );

        samplingActive = false;
        observer?.disconnect();

        const totalDurationMs = Math.round((performance.now() - startedAt) * 100) / 100;
        const resources = perf.sampleResources?.();

        return {
          backend: perf.getRendererBackend?.() ?? "unknown",
          placements,
          transitionsExecuted,
          totalDurationMs,
          allDeltas,
          byTransitionDeltas: byTransition,
          longTasks,
          drawCalls: resources?.webgl?.drawCalls ?? 0,
          triangles: resources?.webgl?.triangles ?? 0,
          pointLights: perf.getPointLightCount?.() ?? 0,
          jsHeapMB: resources?.jsHeap?.usedMB ?? null,
        };
      },
      {
        cycles: panCycles,
        windowMs: panWindowMs,
      },
    );

    const sortedAll = sortImmutable(raw.allDeltas, (a, b) => a - b);
    const sumAll = sortedAll.reduce((acc, v) => acc + v, 0);
    const p50Idx = Math.floor(sortedAll.length * 0.5);
    const p95Idx = Math.min(sortedAll.length - 1, Math.floor(sortedAll.length * 0.95));
    const p99Idx = Math.min(sortedAll.length - 1, Math.floor(sortedAll.length * 0.99));

    const transitionFrames: Record<string, CameraPanBucket> = {};
    for (const [key, list] of Object.entries(raw.byTransitionDeltas)) {
      transitionFrames[key] = summarizeFrameSamples(list);
    }

    const result: CameraPanMissionResult = {
      scenarioId,
      seed,
      backend: raw.backend,
      uncapped: isUncapped,
      transitionsExecuted: raw.transitionsExecuted,
      totalDurationMs: raw.totalDurationMs,
      totalFrames: sortedAll.length,
      fps: round2((sortedAll.length / Math.max(1, raw.totalDurationMs)) * 1000),
      frameTimeMs: {
        mean: round2(sumAll / Math.max(1, sortedAll.length)),
        p50: round2(sortedAll[p50Idx] ?? 0),
        p95: round2(sortedAll[p95Idx] ?? 0),
        p99: round2(sortedAll[p99Idx] ?? 0),
        max: round2(sortedAll.at(-1) ?? 0),
      },
      jankOver8ms: sortedAll.filter((d) => d > 8.33).length,
      jankOver16ms: sortedAll.filter((d) => d > 16.67).length,
      jankOver50ms: sortedAll.filter((d) => d > 50).length,
      longTasksOver50ms: raw.longTasks.length,
      maxLongTaskMs: round2(raw.longTasks.reduce((m, v) => Math.max(m, v), 0)),
      drawCalls: raw.drawCalls,
      triangles: raw.triangles,
      pointLights: raw.pointLights,
      jsHeapMB: raw.jsHeapMB,
      transitionFrames,
    };

    return { result, pageErrors };
  } finally {
    await context.close();
  }
}

/**
 * Benchmark E2E 3D focado em Pan Longo de Câmera na Troca de Turno (Extremos do Mapa e Criptas).
 *
 * Executar com `npm run dev` ativo:
 *   `npm run bench:3d:camera`
 */
test("Benchmark E2E 3D — Pan Longo de Câmera (Fim de Turno: Extremos do Mapa e Criptas)", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(180_000);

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

  const missionsToRun = parseCameraBenchmarkMissions();
  const cyclesRaw = Number(getEnvVar("PERF_CAMERA_CYCLES") ?? "12");
  const panCycles = Number.isFinite(cyclesRaw) && cyclesRaw > 0 ? cyclesRaw : 12;
  const windowRaw = Number(getEnvVar("PERF_CAMERA_WINDOW_MS") ?? "700");
  const panWindowMs = Number.isFinite(windowRaw) && windowRaw >= 550 ? windowRaw : 700;

  const results: CameraPanMissionResult[] = [];
  const allErrors: string[] = [];

  const executeMission = async (scenarioId: ScenarioNumber): Promise<void> => {
    const { result, pageErrors } = await runCameraPanBenchmarkForMission(
      browser,
      scenarioId,
      panCycles,
      panWindowMs,
    );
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

  const transitionAgg = new Map<
    string,
    {
      frames: number;
      weightedSum: number;
      maxP95: number;
      maxMs: number;
      jank8: number;
      jank16: number;
      jank50: number;
    }
  >();

  for (const r of results) {
    for (const [kind, stats] of Object.entries(r.transitionFrames)) {
      const prev = transitionAgg.get(kind);
      if (prev !== undefined) {
        prev.frames += stats.frames;
        prev.weightedSum += stats.meanMs * stats.frames;
        prev.maxP95 = Math.max(prev.maxP95, stats.p95Ms);
        prev.maxMs = Math.max(prev.maxMs, stats.maxMs);
        prev.jank8 += stats.jankOver8ms;
        prev.jank16 += stats.jankOver16ms;
        prev.jank50 += stats.jankOver50ms;
      } else {
        transitionAgg.set(kind, {
          frames: stats.frames,
          weightedSum: stats.meanMs * stats.frames,
          maxP95: stats.p95Ms,
          maxMs: stats.maxMs,
          jank8: stats.jankOver8ms,
          jank16: stats.jankOver16ms,
          jank50: stats.jankOver50ms,
        });
      }
    }
  }

  console.log(
    `\n=== Benchmark E2E 3D — Pan Longo de Câmera e Criptas (${isUncapped ? "SEM VSYNC" : "COM VSYNC"}) ===`,
  );
  console.table(
    results.map((r) => ({
      missao: `M${r.scenarioId}`,
      backend: r.backend,
      transicoes: r.transitionsExecuted,
      fps: r.fps,
      mediaMs: r.frameTimeMs.mean,
      p50ms: r.frameTimeMs.p50,
      p95ms: r.frameTimeMs.p95,
      p99ms: r.frameTimeMs.p99,
      maxMs: r.frameTimeMs.max,
      "jank>8/16/50": `${r.jankOver8ms}/${r.jankOver16ms}/${r.jankOver50ms}`,
      longTasks: r.longTasksOver50ms,
      maxLongTaskMs: r.maxLongTaskMs,
      draws: r.drawCalls,
      lights: r.pointLights,
      heapMB: r.jsHeapMB ?? "-",
    })),
  );

  const transitionRows = sortImmutable(
    Array.from(transitionAgg.entries()).map(([transicao, s]) => ({
      transicao,
      frames: s.frames,
      mediaMs: round2(s.weightedSum / Math.max(1, s.frames)),
      piorP95ms: round2(s.maxP95),
      maxMs: round2(s.maxMs),
      "jank>8/16/50": `${s.jank8}/${s.jank16}/${s.jank50}`,
    })),
    (a, b) => b.maxMs - a.maxMs,
  );

  console.log("\n=== Quebra por Tipo de Transição de Câmera (Fim de Turno) ===");
  console.table(transitionRows);

  await testInfo.attach("e2e-camera-pan-benchmark.json", {
    body: JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        uncapped: isUncapped,
        panCycles,
        panWindowMs,
        missions: results,
        transitionSummary: transitionRows,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });

  expect(allErrors, `Erros de página: ${allErrors.join("; ")}`).toEqual([]);
  expect(results.length).toBe(missionsToRun.length);
  for (const r of results) {
    expect(r.transitionsExecuted, `Missão ${r.scenarioId} não executou transições`).toBeGreaterThan(
      0,
    );
    expect(r.totalFrames, `Missão ${r.scenarioId} não capturou frames`).toBeGreaterThan(0);
  }
});
