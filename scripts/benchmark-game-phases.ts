/* oxlint-disable max-lines-per-function -- Script autônomo de benchmark de fases da engine */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  canSurvivorSearch,
  createSoloMatch,
  debugEquipSurvivorItem,
  debugRunFullRoundEnd,
  debugRunSpawnStep,
  debugRunZombieActivationStep,
  debugSpawnEnemy,
  dispatchSoloCommand,
  getEquippedWeaponProfiles,
  getInteractableEnemyIds,
  getMovementCostForZone,
  getValidAttackTargetIds,
  listDebugEquipmentCatalog,
  planMultiStepMove,
  type SoloMatchState,
} from "../packages/engine/singleplayer/index.ts";
import { sortImmutable } from "../packages/engine/singleplayer/sortHelper.ts";
import { projectBoardView } from "../packages/engine/view/index.ts";

type SpawnEnemyTypeId = Parameters<typeof debugSpawnEnemy>[1]["typeId"];

export interface BenchmarkScaleConfig {
  readonly id: "small" | "medium" | "heavy";
  readonly label: string;
  readonly survivorIds: readonly string[];
  readonly zombieCount: number;
  readonly itemTargetCount: number;
  readonly iterations: number;
}

export interface PhaseTimingStats {
  readonly phase: string;
  readonly iterations: number;
  readonly meanMs: number;
  readonly medianMs: number;
  readonly p95Ms: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly opsPerSec: number;
}

export interface EngineMemoryStats {
  readonly rssMB: number;
  readonly heapUsedBeforeMB: number;
  readonly heapUsedAfter20RoundsMB: number;
  readonly heapDelta20RoundsMB: number;
}

export interface ScaleBenchmarkResult {
  readonly scale: BenchmarkScaleConfig;
  readonly actualCounts: {
    readonly survivors: number;
    readonly zombies: number;
    readonly itemsEquippedOrCarried: number;
    readonly zones: number;
  };
  readonly memory: EngineMemoryStats;
  readonly phases: readonly PhaseTimingStats[];
}

export interface GamePhaseBenchmarkReport {
  readonly generatedAt: string;
  readonly nodeVersion: string;
  readonly scales: readonly ScaleBenchmarkResult[];
}

const SCALES: readonly BenchmarkScaleConfig[] = [
  {
    id: "small",
    label: "Pequeno (3 heróis · 6 zumbis · ~10 itens)",
    survivorIds: ["clovis", "nelly", "baldric"],
    zombieCount: 6,
    itemTargetCount: 10,
    iterations: 60,
  },
  {
    id: "medium",
    label: "Médio (4 heróis · 25 zumbis · ~24 itens)",
    survivorIds: ["clovis", "nelly", "baldric", "samson"],
    zombieCount: 25,
    itemTargetCount: 24,
    iterations: 45,
  },
  {
    id: "heavy",
    label: "Pesado (6 heróis · 65 zumbis · ~36 itens)",
    survivorIds: ["clovis", "nelly", "baldric", "samson", "silas", "ann"],
    zombieCount: 65,
    itemTargetCount: 36,
    iterations: 30,
  },
];

const ZOMBIE_ROTATION: readonly SpawnEnemyTypeId[] = [
  "walker",
  "walker",
  "walker",
  "runner",
  "walker",
  "fatty",
  "walker",
  "runner",
  "abomination",
  "necromancer",
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function bytesToMb(bytes: number): number {
  return round2(bytes / (1024 * 1024));
}

function summarize(phase: string, samples: readonly number[]): PhaseTimingStats {
  const sorted = sortImmutable(samples, (a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / sorted.length;
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  const min = sorted[0] ?? 0;
  const max = sorted.at(-1) ?? 0;
  return {
    phase,
    iterations: samples.length,
    meanMs: round2(mean),
    medianMs: round2(median),
    p95Ms: round2(p95),
    minMs: round2(min),
    maxMs: round2(max),
    opsPerSec: mean > 0 ? round2(1000 / mean) : 0,
  };
}

function measurePhase(
  phase: string,
  iterations: number,
  fn: (idx: number) => void,
): PhaseTimingStats {
  fn(0);
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    fn(i + 1);
    samples.push(performance.now() - start);
  }
  return summarize(phase, samples);
}

function countMatchItems(state: SoloMatchState): number {
  return Object.values(state.match.inventories).reduce(
    (acc, inv) => acc + inv.hands.length + inv.backpack.length + (inv.armor ? 1 : 0),
    0,
  );
}

function populateMatchForScale(scale: BenchmarkScaleConfig, seed: number): SoloMatchState {
  let state = createSoloMatch({
    scenarioId: 4,
    characterIds: [...scale.survivorIds],
    difficulty: "normal",
    seed,
  });

  const zoneIds = Object.keys(state.match.navigation.graph.zones);
  const activeId = state.match.participants[0]?.characterId ?? scale.survivorIds[0];
  const activeZoneId = state.match.navigation.entities[activeId]?.zoneId ?? zoneIds[0];

  const existingEnemies = state.match.enemies.length;
  const toSpawn = Math.max(0, scale.zombieCount - existingEnemies);
  for (let i = 0; i < toSpawn; i++) {
    const typeId = ZOMBIE_ROTATION[i % ZOMBIE_ROTATION.length];
    const targetZone = i < 3 ? activeZoneId : zoneIds[(i * 3 + 2) % zoneIds.length];
    const spawned = debugSpawnEnemy(state, { typeId, zoneId: targetZone });
    state = spawned.state;
  }

  const catalog = listDebugEquipmentCatalog();
  let equippedCount = countMatchItems(state);
  let itemIdx = 0;
  while (equippedCount < scale.itemTargetCount && itemIdx < catalog.length * 2) {
    const participant = state.match.participants[itemIdx % state.match.participants.length];
    const item = catalog[itemIdx % catalog.length];
    const res = debugEquipSurvivorItem(state, {
      characterId: participant.characterId,
      definitionId: item.definitionId,
    });
    state = res.state;
    equippedCount = countMatchItems(state);
    itemIdx += 1;
  }

  return state;
}

function runScaleBenchmark(scale: BenchmarkScaleConfig): ScaleBenchmarkResult {
  const populated = populateMatchForScale(scale, 4242);
  const zoneIds = Object.keys(populated.match.navigation.graph.zones);
  const activeParticipant = populated.match.participants[0];
  const activeCharId = activeParticipant.characterId;
  const activeZoneId = populated.match.navigation.entities[activeCharId]?.zoneId ?? zoneIds[0];
  const distantZoneId = zoneIds[Math.min(zoneIds.length - 1, Math.floor(zoneIds.length * 0.75))];
  const itemsEquippedOrCarried = countMatchItems(populated);

  const phases: readonly PhaseTimingStats[] = [
    measurePhase("1_setup_bootstrap", scale.iterations, (i) => {
      const fresh = createSoloMatch({
        scenarioId: 4,
        characterIds: [...scale.survivorIds],
        difficulty: "normal",
        seed: 1000 + i,
      });
      projectBoardView({
        navigation: fresh.match.navigation,
        activeEntityId: fresh.match.participants[0].characterId,
        enemies: fresh.match.enemies,
      });
    }),
    measurePhase("2_movement_pathfinding", scale.iterations, () => {
      getMovementCostForZone(populated, activeCharId, activeZoneId);
      const plan = planMultiStepMove(populated, distantZoneId, activeCharId);
      if (plan.ok && plan.path.length > 1) {
        dispatchSoloCommand(populated, {
          type: "move",
          targetZoneId: plan.path[1],
        });
      }
    }),
    measurePhase("3_search_inventory_items", scale.iterations, () => {
      canSurvivorSearch(populated, activeCharId);
      const inv = Object.hasOwn(populated.match.inventories, activeCharId)
        ? populated.match.inventories[activeCharId]
        : null;
      if (inv !== null) {
        getEquippedWeaponProfiles(inv, populated.match.equipmentDeck.definitions);
      }
      dispatchSoloCommand(populated, {
        type: "search",
        preferSlot: "backpack",
      });
    }),
    measurePhase("4_combat_dice", scale.iterations, () => {
      const targets = getValidAttackTargetIds(populated, activeCharId);
      getInteractableEnemyIds(populated, {
        characterId: activeCharId,
        mode: "attack",
      });
      const targetId = targets[0];
      if (targetId !== undefined && targetId !== "") {
        dispatchSoloCommand(populated, {
          type: "attack",
          targetEnemyId: targetId,
        });
      }
    }),
    measurePhase("5_zombie_phase_activation", scale.iterations, () => {
      debugRunZombieActivationStep(populated);
    }),
    measurePhase("6_zombie_spawn_step", scale.iterations, () => {
      debugRunSpawnStep(populated);
    }),
    measurePhase("7_full_round_resolution", scale.iterations, () => {
      debugRunFullRoundEnd(populated);
    }),
    measurePhase("8_board_view_projection", scale.iterations, () => {
      projectBoardView({
        navigation: populated.match.navigation,
        activeEntityId: activeCharId,
        enemies: populated.match.enemies,
      });
    }),
  ];

  const memBefore = process.memoryUsage();
  let rolling = populated;
  for (let r = 0; r < 20; r++) {
    rolling = debugRunFullRoundEnd(rolling).state;
  }
  const memAfter = process.memoryUsage();
  const heapUsedBeforeMB = bytesToMb(memBefore.heapUsed);
  const heapUsedAfter20RoundsMB = bytesToMb(memAfter.heapUsed);
  const memory: EngineMemoryStats = {
    rssMB: bytesToMb(memAfter.rss),
    heapUsedBeforeMB,
    heapUsedAfter20RoundsMB,
    heapDelta20RoundsMB: round2(heapUsedAfter20RoundsMB - heapUsedBeforeMB),
  };

  return {
    scale,
    actualCounts: {
      survivors: populated.match.participants.length,
      zombies: populated.match.enemies.length,
      itemsEquippedOrCarried,
      zones: zoneIds.length,
    },
    memory,
    phases,
  };
}

export function runAllGamePhaseBenchmarks(): GamePhaseBenchmarkReport {
  return {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    scales: SCALES.map((scale) => runScaleBenchmark(scale)),
  };
}

function main(): void {
  const outArgIndex = process.argv.indexOf("--out");
  const rawOut = outArgIndex !== -1 ? process.argv[outArgIndex + 1] : undefined;
  const outPath = rawOut !== undefined && rawOut !== "" ? resolve(process.cwd(), rawOut) : null;

  const report = runAllGamePhaseBenchmarks();
  const json = JSON.stringify(report, null, 2);

  if (outPath !== null) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, `${json}\n`, "utf8");
    console.log(`[benchmark] Salvo em ${outPath}`);
  }

  for (const s of report.scales) {
    console.log(
      `\n=== ${s.scale.label} (reais: ${s.actualCounts.survivors} heróis, ${s.actualCounts.zombies} zumbis, ${s.actualCounts.itemsEquippedOrCarried} itens, ${s.actualCounts.zones} zonas) ===`,
    );
    console.log(
      `  [RAM] rss=${s.memory.rssMB}MB  heapBefore=${s.memory.heapUsedBeforeMB}MB  heapAfter20Rounds=${s.memory.heapUsedAfter20RoundsMB}MB  delta=${s.memory.heapDelta20RoundsMB}MB`,
    );
    for (const p of s.phases) {
      console.log(
        `  ${p.phase.padEnd(28)} mean=${String(p.meanMs).padStart(6)}ms  p95=${String(p.p95Ms).padStart(6)}ms  ops/s=${String(p.opsPerSec).padStart(8)}`,
      );
    }
  }
}

main();
