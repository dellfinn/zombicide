import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { ALL_MISSION_NUMBERS, DEFAULT_MISSION_SEEDS } from "../packages/engine/benchmark/index.ts";
import type { ScenarioNumber } from "../packages/engine/scenarios/types.ts";
import { sortImmutable } from "../packages/engine/singleplayer/sortHelper.ts";

interface BenchmarkDriverStateSnapshot {
  readonly scenarioNumber: number;
  readonly seed: number;
  readonly round: number;
  readonly revision: number;
  readonly status: "in_progress" | "victory" | "defeat";
  readonly activePlayerId: string;
  readonly enemyCount: number;
  readonly aliveSurvivors: number;
  readonly doorsOpened: number;
  readonly searchesPerformed: number;
  readonly enemiesEliminated: number;
  readonly hasDiceRoll: boolean;
  readonly presentationQueueLength: number;
}

interface BenchmarkStepResult {
  readonly dispatched: boolean;
  readonly commandType: string;
  readonly beforeEnemyCount: number;
  readonly beforeRound: number;
}

interface ActionFrameBucket {
  readonly frames: number;
  readonly meanMs: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly maxMs: number;
  readonly jankOver8ms: number;
  readonly jankOver16ms: number;
  readonly jankOver50ms: number;
}

interface RawBrowserMissionTelemetry {
  readonly backend: string;
  readonly status: "in_progress" | "victory" | "defeat";
  readonly rounds: number;
  readonly stepsExecuted: number;
  readonly doorsOpened: number;
  readonly searchesPerformed: number;
  readonly enemiesEliminated: number;
  readonly peakEnemies: number;
  readonly totalDurationMs: number;
  readonly allDeltas: readonly number[];
  readonly byActionDeltas: Readonly<Record<string, readonly number[]>>;
  readonly longTasks: readonly number[];
  readonly drawCalls: number;
  readonly triangles: number;
  readonly pointLights: number;
  readonly jsHeapMB: number | null;
}

interface MissionBrowserE2EResult {
  readonly scenarioId: ScenarioNumber;
  readonly seed: number;
  readonly backend: string;
  readonly uncapped: boolean;
  readonly status: "in_progress" | "victory" | "defeat";
  readonly rounds: number;
  readonly stepsExecuted: number;
  readonly doorsOpened: number;
  readonly searchesPerformed: number;
  readonly enemiesEliminated: number;
  readonly peakEnemies: number;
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
  readonly actionFrames: Readonly<Record<string, ActionFrameBucket>>;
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
    stepNextDeterministic: () => BenchmarkStepResult;
    dismissOverlays: () => void;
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

function summarizeFrameSamples(samples: readonly number[]): ActionFrameBucket {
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
const cdpPort = getEnvVar("PERF_CDP_PORT");
const isMacLocal = getProcessPlatform() === "darwin" && (getEnvVar("CI") ?? "") === "";

if (isMacLocal && (cdpPort === undefined || cdpPort === "")) {
  const customChromePath = getEnvVar("CHROMIUM_PATH");
  const hasCustomChromePath = customChromePath !== undefined && customChromePath !== "";
  const uncappedArgs = isUncapped ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [];
  test.use({
    deviceScaleFactor: 1,
    headless: false,
    ...(hasCustomChromePath ? {} : { channel: "chrome" }),
    launchOptions: {
      ...(hasCustomChromePath ? { executablePath: customChromePath } : {}),
      args: ["--use-gl=angle", "--use-angle=metal", "--ignore-gpu-blocklist", ...uncappedArgs],
      ignoreDefaultArgs: ["--disable-gpu"],
    },
  });
}

function parseMissionList(): readonly ScenarioNumber[] {
  const raw = getEnvVar("PERF_E2E_MISSIONS");
  if (raw === undefined || raw.trim() === "") {
    return ALL_MISSION_NUMBERS;
  }
  const parsed = raw
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((n): n is ScenarioNumber => Number.isInteger(n) && n >= 0 && n <= 10);
  return parsed.length > 0 ? parsed : ALL_MISSION_NUMBERS;
}

async function runSingleMissionInBrowser(
  browser: Browser,
  scenarioId: ScenarioNumber,
  maxSteps: number,
  settleMsPerStep: number,
): Promise<{ readonly result: MissionBrowserE2EResult; readonly pageErrors: readonly string[] }> {
  const seed = DEFAULT_MISSION_SEEDS[scenarioId];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 813 },
    deviceScaleFactor: 1,
  });
  const page: Page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  try {
    const rawPort = getEnvVar("PERF_PORT")?.trim();
    const perfPort = rawPort !== undefined && rawPort !== "" ? rawPort : "5173";
    await page.goto(
      `http://localhost:${perfPort}/?autostart=1&scenario=${scenarioId}&seed=${seed}&renderer=webgpu`,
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
        stepsLimit,
        stepWaitMs,
      }: {
        readonly stepsLimit: number;
        readonly stepWaitMs: number;
      }): Promise<RawBrowserMissionTelemetry> => {
        const w = window as BenchWindow;
        const bench = w.__ZOMBICIDE_BENCH__;
        const perf = w.__vigiliaPerf;
        if (!bench || !perf) {
          throw new Error("Driver de benchmark ou __vigiliaPerf indisponível");
        }

        const allDeltas: number[] = [];
        const byAction: Record<string, number[]> = {};
        const longTasks: number[] = [];
        let currentActionTag = "idle";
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
          if (dt > 0) {
            allDeltas.push(dt);
            const bucket = byAction[currentActionTag];
            if (bucket !== undefined) {
              bucket.push(dt);
            } else {
              byAction[currentActionTag] = [dt];
            }
          }
          if (samplingActive) {
            requestAnimationFrame(onRaf);
          }
        };
        requestAnimationFrame(onRaf);

        const loopState = {
          stepsExecuted: 0,
          peakEnemies: bench.getState().enemyCount,
          stuckCount: 0,
          stopped: false,
        };

        const runOneStep = async (): Promise<void> => {
          if (loopState.stopped) return;
          const before = bench.getState();
          if (before.status !== "in_progress") {
            loopState.stopped = true;
            return;
          }

          if (before.hasDiceRoll || before.presentationQueueLength > 0) {
            bench.dismissOverlays();
            await new Promise<void>((r) => {
              setTimeout(r, 25);
            });
          }

          const stepRes = bench.stepNextDeterministic();
          if (!stepRes.dispatched) {
            loopState.stopped = true;
            return;
          }
          loopState.stepsExecuted += 1;

          await new Promise<void>((r) => {
            setTimeout(r, 16);
          });
          const after = bench.getState();
          if (after.enemyCount > loopState.peakEnemies) {
            loopState.peakEnemies = after.enemyCount;
          }

          const spawnedDelta = after.enemyCount - stepRes.beforeEnemyCount;
          const roundChanged = after.round > stepRes.beforeRound;
          currentActionTag =
            roundChanged || (stepRes.commandType === "end_turn" && spawnedDelta > 0)
              ? spawnedDelta > 0
                ? "zombie_phase_spawn"
                : "zombie_phase"
              : stepRes.commandType === "open_door" && spawnedDelta > 0
                ? "open_door_with_spawn"
                : stepRes.commandType;

          await new Promise<void>((r) => {
            setTimeout(r, stepWaitMs);
          });

          if (after.hasDiceRoll || after.presentationQueueLength > 0) {
            bench.dismissOverlays();
            await new Promise<void>((r) => {
              setTimeout(r, 20);
            });
          }

          if (after.revision === before.revision) {
            loopState.stuckCount += 1;
            if (loopState.stuckCount >= 3) {
              loopState.stopped = true;
            }
          } else {
            loopState.stuckCount = 0;
          }
        };

        await Array.from({ length: stepsLimit }).reduce<Promise<void>>(
          (chain) => chain.then(() => runOneStep()),
          Promise.resolve(),
        );

        samplingActive = false;
        observer?.disconnect();

        const totalDurationMs = Math.round((performance.now() - startedAt) * 100) / 100;
        const finalState = bench.getState();
        const resources = perf.sampleResources?.();

        return {
          backend: perf.getRendererBackend?.() ?? "unknown",
          status: finalState.status,
          rounds: finalState.round,
          stepsExecuted: loopState.stepsExecuted,
          doorsOpened: finalState.doorsOpened,
          searchesPerformed: finalState.searchesPerformed,
          enemiesEliminated: finalState.enemiesEliminated,
          peakEnemies: loopState.peakEnemies,
          totalDurationMs,
          allDeltas,
          byActionDeltas: byAction,
          longTasks,
          drawCalls: resources?.webgl?.drawCalls ?? 0,
          triangles: resources?.webgl?.triangles ?? 0,
          pointLights: perf.getPointLightCount?.() ?? 0,
          jsHeapMB: resources?.jsHeap?.usedMB ?? null,
        };
      },
      {
        stepsLimit: maxSteps,
        stepWaitMs: settleMsPerStep,
      },
    );

    const sortedAll = sortImmutable(raw.allDeltas, (a, b) => a - b);
    const sumAll = sortedAll.reduce((acc, v) => acc + v, 0);
    const p50Idx = Math.floor(sortedAll.length * 0.5);
    const p95Idx = Math.min(sortedAll.length - 1, Math.floor(sortedAll.length * 0.95));
    const p99Idx = Math.min(sortedAll.length - 1, Math.floor(sortedAll.length * 0.99));

    const actionFrames: Record<string, ActionFrameBucket> = {};
    for (const [key, list] of Object.entries(raw.byActionDeltas)) {
      actionFrames[key] = summarizeFrameSamples(list);
    }

    const result: MissionBrowserE2EResult = {
      scenarioId,
      seed,
      backend: raw.backend,
      uncapped: isUncapped,
      status: raw.status,
      rounds: raw.rounds,
      stepsExecuted: raw.stepsExecuted,
      doorsOpened: raw.doorsOpened,
      searchesPerformed: raw.searchesPerformed,
      enemiesEliminated: raw.enemiesEliminated,
      peakEnemies: raw.peakEnemies,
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
      actionFrames,
    };

    return { result, pageErrors };
  } finally {
    await context.close();
  }
}

/**
 * Benchmark Determinístico Ponta a Ponta no Browser 3D (WebGPU) — Missões 0 a 10 sequenciais.
 *
 * Executar com `npm run dev` ativo:
 *   `npx playwright test tests/perf-e2e-missions-benchmark.spec.ts`
 *
 * Sem teto de VSync (mede headroom real para 120 FPS em monitores 60/75 Hz):
 *   `PERF_UNCAPPED=1 npx playwright test tests/perf-e2e-missions-benchmark.spec.ts`
 */
test("Benchmark E2E Determinístico 3D (Missões 0 a 10 sequenciais · frame-time por ação)", async ({
  baseURL: _baseURL,
}, testInfo) => {
  test.setTimeout(300_000);

  const cdpEndpoint =
    cdpPort !== undefined && cdpPort !== "" ? `http://localhost:${cdpPort}` : undefined;
  let activeBrowser: Browser;
  let closeBrowserAfter = false;
  if (cdpEndpoint !== undefined) {
    activeBrowser = await chromium.connectOverCDP(cdpEndpoint);
  } else {
    const customChromePath = getEnvVar("CHROMIUM_PATH");
    const hasCustomChromePath = customChromePath !== undefined && customChromePath !== "";
    const uncappedArgs = isUncapped ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [];
    activeBrowser = await chromium.launch({
      headless: !isMacLocal,
      ...(isMacLocal && !hasCustomChromePath ? { channel: "chrome" } : {}),
      ...(hasCustomChromePath ? { executablePath: customChromePath } : {}),
      args: isMacLocal
        ? ["--use-gl=angle", "--use-angle=metal", "--ignore-gpu-blocklist", ...uncappedArgs]
        : uncappedArgs,
      ...(isMacLocal ? { ignoreDefaultArgs: ["--disable-gpu"] } : {}),
    });
    closeBrowserAfter = true;
  }

  const missionsToRun = parseMissionList();
  const maxStepsRaw = Number(getEnvVar("PERF_E2E_MAX_STEPS") ?? "45");
  const maxSteps = Number.isFinite(maxStepsRaw) && maxStepsRaw > 0 ? maxStepsRaw : 45;
  const settleRaw = Number(getEnvVar("PERF_E2E_STEP_WAIT_MS") ?? "55");
  const settleMsPerStep = Number.isFinite(settleRaw) && settleRaw > 0 ? settleRaw : 55;

  const results: MissionBrowserE2EResult[] = [];
  const allErrors: string[] = [];

  const executeMission = async (scenarioId: ScenarioNumber): Promise<void> => {
    const { result, pageErrors } = await runSingleMissionInBrowser(
      activeBrowser,
      scenarioId,
      maxSteps,
      settleMsPerStep,
    );
    results.push(result);
    for (const err of pageErrors) {
      allErrors.push(`M${scenarioId}: ${err}`);
    }
  };

  try {
    // Execução estritamente sequencial (1 missão por vez) para não disputar GPU
    await missionsToRun.reduce<Promise<void>>(
      (chain, scenarioId) => chain.then(() => executeMission(scenarioId)),
      Promise.resolve(),
    );
  } finally {
    if (closeBrowserAfter) {
      await activeBrowser.close();
    }
  }

  // Agregação global por ação de gameplay em todas as missões
  const actionAgg = new Map<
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
    for (const [action, stats] of Object.entries(r.actionFrames)) {
      const prev = actionAgg.get(action);
      if (prev !== undefined) {
        prev.frames += stats.frames;
        prev.weightedSum += stats.meanMs * stats.frames;
        prev.maxP95 = Math.max(prev.maxP95, stats.p95Ms);
        prev.maxMs = Math.max(prev.maxMs, stats.maxMs);
        prev.jank8 += stats.jankOver8ms;
        prev.jank16 += stats.jankOver16ms;
        prev.jank50 += stats.jankOver50ms;
      } else {
        actionAgg.set(action, {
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
    `\n=== Benchmark E2E 3D Sequencial — Missões 0 a 10 (${isUncapped ? "SEM VSYNC" : "COM VSYNC"}) ===`,
  );
  console.table(
    results.map((r) => ({
      missao: `M${r.scenarioId}`,
      seed: r.seed,
      backend: r.backend,
      status: r.status,
      rodadas: r.rounds,
      acoes: r.stepsExecuted,
      portas: r.doorsOpened,
      buscas: r.searchesPerformed,
      abates: r.enemiesEliminated,
      picoZumbis: r.peakEnemies,
      fps: r.fps,
      p50ms: r.frameTimeMs.p50,
      p95ms: r.frameTimeMs.p95,
      maxMs: r.frameTimeMs.max,
      "jank>8/16/50": `${r.jankOver8ms}/${r.jankOver16ms}/${r.jankOver50ms}`,
      draws: r.drawCalls,
      lights: r.pointLights,
      heapMB: r.jsHeapMB ?? "-",
    })),
  );

  const actionRows = sortImmutable(
    Array.from(actionAgg.entries()).map(([acao, s]) => ({
      acao,
      frames: s.frames,
      mediaMs: round2(s.weightedSum / Math.max(1, s.frames)),
      piorP95ms: round2(s.maxP95),
      maxMs: round2(s.maxMs),
      "jank>8/16/50": `${s.jank8}/${s.jank16}/${s.jank50}`,
    })),
    (a, b) => b.maxMs - a.maxMs,
  );

  console.log("\n=== Ranking de Quedas de Frame por Ação de Gameplay (Missões 0 a 10) ===");
  console.table(actionRows);

  const reportPayload = {
    generatedAt: new Date().toISOString(),
    uncapped: isUncapped,
    maxStepsPerMission: maxSteps,
    settleMsPerStep,
    missions: results,
    actionSummary: actionRows,
  };

  await testInfo.attach("e2e-browser-missions.json", {
    body: JSON.stringify(reportPayload, null, 2),
    contentType: "application/json",
  });

  expect(allErrors, `Erros de página: ${allErrors.join("; ")}`).toEqual([]);
  expect(results.length).toBe(missionsToRun.length);
  for (const r of results) {
    expect(r.stepsExecuted, `Missão ${r.scenarioId} não executou ações`).toBeGreaterThan(0);
    expect(r.totalFrames, `Missão ${r.scenarioId} não capturou frames`).toBeGreaterThan(0);
  }
});
