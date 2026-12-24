import { runAllMissionsEngineBenchmark } from "../packages/engine/benchmark/index.ts";
import { sortImmutable } from "../packages/engine/singleplayer/sortHelper.ts";

function getArg(flag: string): string | undefined {
  const proc: unknown = Reflect.get(globalThis, "process");
  if (typeof proc !== "object" || proc === null) return undefined;
  const argv: unknown = Reflect.get(proc, "argv");
  if (!Array.isArray(argv)) return undefined;
  const idx = argv.indexOf(flag);
  const value: unknown = idx !== -1 ? argv[idx + 1] : undefined;
  return typeof value === "string" ? value : undefined;
}

function main(): void {
  const maxRoundsRaw = getArg("--max-rounds");
  const maxCommandsRaw = getArg("--max-commands");

  const maxRounds = maxRoundsRaw !== undefined ? Number(maxRoundsRaw) : 20;
  const maxCommandsPerMission = maxCommandsRaw !== undefined ? Number(maxCommandsRaw) : 450;

  const report = runAllMissionsEngineBenchmark({
    maxRounds: Number.isFinite(maxRounds) && maxRounds > 0 ? maxRounds : 20,
    maxCommandsPerMission:
      Number.isFinite(maxCommandsPerMission) && maxCommandsPerMission > 0
        ? maxCommandsPerMission
        : 450,
  });

  console.log(
    `\n=== Benchmark Determinístico E2E do Motor — Missões 0 a 10 (total ${report.totalDurationMs} ms) ===`,
  );
  console.table(
    report.missions.map((m) => ({
      missao: `M${m.scenarioId} · ${m.scenarioName}`,
      seed: m.seed,
      status: m.status,
      rodadas: m.roundsCompleted,
      comandos: m.totalCommands,
      rejeitados: m.rejectedCommands,
      portas: m.doorsOpened,
      buscas: m.searchesPerformed,
      abates: m.enemiesEliminated,
      spawns: m.zombiesSpawned,
      picoZumbis: m.peakZombiesOnBoard,
      vivos: `${m.survivorsAlive}/${m.heroCount}`,
      tempoMs: m.totalEngineMs,
      invariantes: m.invariantsOk ? "OK" : m.invariantsIssues.join("; "),
    })),
  );

  const agg = new Map<string, { count: number; maxMs: number; weightedSum: number }>();
  for (const m of report.missions) {
    for (const [action, stats] of Object.entries(m.actionTimings)) {
      const prev = agg.get(action);
      if (prev !== undefined) {
        prev.count += stats.count;
        prev.maxMs = Math.max(prev.maxMs, stats.maxMs);
        prev.weightedSum += stats.meanMs * stats.count;
      } else {
        agg.set(action, {
          count: stats.count,
          maxMs: stats.maxMs,
          weightedSum: stats.meanMs * stats.count,
        });
      }
    }
  }

  console.log("\n=== Latência do Motor por Tipo de Ação (Agregado Missões 0 a 10) ===");
  console.table(
    sortImmutable(
      Array.from(agg.entries()).map(([acao, s]) => ({
        acao,
        execucoes: s.count,
        mediaMs: Math.round((s.weightedSum / Math.max(1, s.count)) * 100) / 100,
        maxMs: Math.round(s.maxMs * 100) / 100,
      })),
      (a, b) => b.maxMs - a.maxMs,
    ),
  );
}

main();
