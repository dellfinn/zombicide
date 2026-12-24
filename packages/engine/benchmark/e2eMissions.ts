import { getScenarioSpec, type ScenarioNumber } from "../scenarios/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  getDebugInvariants,
  type SoloCommand,
  type SoloDifficulty,
  type SoloMatchState,
} from "../singleplayer/index.ts";
import { sortImmutable } from "../singleplayer/sortHelper.ts";
import {
  ALL_MISSION_NUMBERS,
  chooseNextDeterministicCommand,
  DEFAULT_MISSION_HEROES,
  DEFAULT_MISSION_SEEDS,
} from "./missionBot.ts";

export interface MissionActionTimingSummary {
  readonly count: number;
  readonly meanMs: number;
  readonly p95Ms: number;
  readonly maxMs: number;
}

export interface MissionE2EResult {
  readonly scenarioId: ScenarioNumber;
  readonly scenarioName: string;
  readonly seed: number;
  readonly difficulty: SoloDifficulty;
  readonly heroCount: number;
  readonly status: "victory" | "defeat" | "round_limit";
  readonly outcomeReason: string | null;
  readonly roundsCompleted: number;
  readonly totalCommands: number;
  readonly rejectedCommands: number;
  readonly totalEngineMs: number;
  readonly doorsOpened: number;
  readonly searchesPerformed: number;
  readonly enemiesEliminated: number;
  readonly zombiesSpawned: number;
  readonly peakZombiesOnBoard: number;
  readonly totalXpEarned: number;
  readonly survivorsAlive: number;
  readonly finalRevision: number;
  readonly invariantsOk: boolean;
  readonly invariantsIssues: readonly string[];
  readonly actionTimings: Readonly<Record<string, MissionActionTimingSummary>>;
}

export interface AllMissionsEngineBenchmarkReport {
  readonly generatedAt: string;
  readonly maxRounds: number;
  readonly maxCommandsPerMission: number;
  readonly difficulty: SoloDifficulty;
  readonly totalDurationMs: number;
  readonly missions: readonly MissionE2EResult[];
}

export interface SimulateMissionE2EOptions {
  readonly scenarioId: ScenarioNumber;
  readonly seed?: number;
  readonly difficulty?: SoloDifficulty;
  readonly maxRounds?: number;
  readonly maxCommands?: number;
  readonly nowMs?: () => number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function defaultNowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function resolveHeroIdsForScenario(scenarioId: ScenarioNumber): readonly string[] {
  const spec = getScenarioSpec(scenarioId);
  const count = spec.officialQuest.exactSurvivorCount ?? 4;
  return DEFAULT_MISSION_HEROES.slice(0, Math.min(count, DEFAULT_MISSION_HEROES.length));
}

function summarizeSamples(samples: readonly number[]): MissionActionTimingSummary {
  const sorted = sortImmutable(samples, (a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return {
    count: sorted.length,
    meanMs: round2(sum / Math.max(1, sorted.length)),
    p95Ms: round2(sorted[p95Idx] ?? 0),
    maxMs: round2(sorted.at(-1) ?? 0),
  };
}

function recordActionSample(buckets: Map<string, number[]>, key: string, durationMs: number): void {
  const list = buckets.get(key);
  if (list !== undefined) {
    list.push(durationMs);
  } else {
    buckets.set(key, [durationMs]);
  }
}

export function simulateMissionE2E(options: SimulateMissionE2EOptions): MissionE2EResult {
  const now = options.nowMs ?? defaultNowMs;
  const seed = options.seed ?? DEFAULT_MISSION_SEEDS[options.scenarioId];
  const difficulty = options.difficulty ?? "normal";
  const maxRounds = options.maxRounds ?? 20;
  const maxCommands = options.maxCommands ?? 450;
  const heroIds = resolveHeroIdsForScenario(options.scenarioId);
  const spec = getScenarioSpec(options.scenarioId);

  const startedAt = now();
  let state: SoloMatchState = createSoloMatch({
    scenarioId: options.scenarioId,
    characterIds: heroIds,
    difficulty,
    seed,
  });

  const actionBuckets = new Map<string, number[]>();
  let totalCommands = 0;
  let rejectedCommands = 0;
  let zombiesSpawned = state.match.enemies.length;
  let peakZombiesOnBoard = state.match.enemies.filter((e) => e.health > 0).length;
  let consecutiveRejects = 0;

  while (
    state.match.mission.status === "in_progress" &&
    state.match.round <= maxRounds &&
    totalCommands < maxCommands
  ) {
    const cmd: SoloCommand =
      consecutiveRejects >= 2 ? { type: "end_turn" } : chooseNextDeterministicCommand(state);

    const t0 = now();
    const res = dispatchSoloCommand(state, cmd);
    const dt = now() - t0;

    totalCommands += 1;
    const spawnedInCmd =
      (res.doorAttempt?.spawnedEnemies.length ?? 0) +
      (res.roundResolution?.spawnedEnemies.length ?? 0);
    const bucketKey =
      cmd.type === "end_turn" && res.roundResolution !== undefined
        ? spawnedInCmd > 0
          ? "zombie_phase_with_spawn"
          : "zombie_phase"
        : cmd.type;

    recordActionSample(actionBuckets, bucketKey, dt);

    if (res.ok) {
      state = res.state;
      consecutiveRejects = 0;
      zombiesSpawned += spawnedInCmd;
      const aliveZombies = state.match.enemies.filter((e) => e.health > 0).length;
      if (aliveZombies > peakZombiesOnBoard) {
        peakZombiesOnBoard = aliveZombies;
      }
    } else {
      rejectedCommands += 1;
      consecutiveRejects += 1;
      if (cmd.type === "end_turn") {
        break;
      }
    }
  }

  const totalEngineMs = round2(now() - startedAt);
  const invariants = getDebugInvariants(state);
  const invariantsIssues: string[] = [];
  if (!invariants.poolValid) {
    invariantsIssues.push(`poolValid=false (${invariants.poolViolations.join(", ")})`);
  }
  if (!invariants.zombieDeckValid) {
    invariantsIssues.push(
      `zombieDeckValid=false (${invariants.zombieDeckTotal}/${invariants.zombieDeckExpected}: ${invariants.zombieDeckViolations.join(", ")})`,
    );
  }
  if (!invariants.inventoryValid) {
    invariantsIssues.push("inventoryValid=false");
  }

  const actionTimings: Record<string, MissionActionTimingSummary> = {};
  for (const [key, samples] of actionBuckets.entries()) {
    actionTimings[key] = summarizeSamples(samples);
  }

  const status =
    state.match.mission.status === "in_progress" ? "round_limit" : state.match.mission.status;
  const survivorsAlive = Object.values(state.match.characters).filter((c) => c.health > 0).length;

  return {
    scenarioId: options.scenarioId,
    scenarioName: spec.name,
    seed,
    difficulty,
    heroCount: heroIds.length,
    status,
    outcomeReason: state.match.mission.outcomeReason ?? null,
    roundsCompleted: state.stats.roundsCompleted,
    totalCommands,
    rejectedCommands,
    totalEngineMs,
    doorsOpened: state.stats.doorsOpened,
    searchesPerformed: state.stats.searchesPerformed,
    enemiesEliminated: state.stats.enemiesEliminated,
    zombiesSpawned,
    peakZombiesOnBoard,
    totalXpEarned: state.stats.totalXpEarned,
    survivorsAlive,
    finalRevision: state.match.revision,
    invariantsOk: invariantsIssues.length === 0,
    invariantsIssues,
    actionTimings,
  };
}

export interface RunAllMissionsEngineBenchmarkOptions {
  readonly scenarioIds?: readonly ScenarioNumber[];
  readonly difficulty?: SoloDifficulty;
  readonly maxRounds?: number;
  readonly maxCommandsPerMission?: number;
}

export function runAllMissionsEngineBenchmark(
  options: RunAllMissionsEngineBenchmarkOptions = {},
): AllMissionsEngineBenchmarkReport {
  const scenarioIds = options.scenarioIds ?? ALL_MISSION_NUMBERS;
  const difficulty = options.difficulty ?? "normal";
  const maxRounds = options.maxRounds ?? 20;
  const maxCommandsPerMission = options.maxCommandsPerMission ?? 450;

  const t0 = defaultNowMs();
  const missions = scenarioIds.map((scenarioId) =>
    simulateMissionE2E({
      scenarioId,
      difficulty,
      maxRounds,
      maxCommands: maxCommandsPerMission,
    }),
  );

  return {
    generatedAt: new Date().toISOString(),
    maxRounds,
    maxCommandsPerMission,
    difficulty,
    totalDurationMs: round2(defaultNowMs() - t0),
    missions,
  };
}
