import type { CharacterState } from "../../../characters/index.ts";
import { resolveZombiesPhase, type EnemyState } from "../../../enemies/index.ts";
import type { MissionState } from "../../../missions/index.ts";
import type { ZoneId } from "../../../navigation/index.ts";
import type { BoardSpawnToken, SpawnState } from "../../../spawning/index.ts";
import type { SoloMatchState } from "../../types.ts";
import {
  mergePhaseSpawnTokensBack,
  syncSpawnStateFromPhase,
  toPhaseSpawnTokens,
} from "../stateSync.ts";
import { buildReserveByType, buildSurvivorTargets } from "./turnRoundPhaseHelpers.ts";

export interface PreviewWoundAttackRecord {
  readonly zoneId: ZoneId;
  readonly enemyTypeId: string;
  readonly ignoresArmor: boolean;
  readonly step: "first_action" | "runner_second_action" | "extra_activation";
}

function countVisibleLivingSurvivorsInZone(
  survivors: Readonly<
    Record<
      string,
      { readonly zoneId: ZoneId; readonly health: number; readonly invisible?: boolean }
    >
  >,
  zoneId: ZoneId,
): number {
  let count = 0;
  for (const s of Object.values(survivors)) {
    if (s.zoneId === zoneId && s.health > 0 && s.invisible !== true) {
      count += 1;
    }
  }
  return count;
}

export interface PreviewExtraActivationParams {
  readonly state: SoloMatchState;
  readonly enemies: readonly EnemyState[];
  readonly characters: Readonly<Record<string, CharacterState>>;
  readonly spawning: SpawnState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly mission: MissionState;
  readonly queue: readonly string[];
  readonly graphOverride?: SoloMatchState["match"]["navigation"]["graph"];
  readonly noiseByZoneOverride?: Readonly<Record<ZoneId, number>>;
  readonly tieBreakDirection?: Readonly<Record<string, ZoneId>>;
}

/**
 * Simulação pura (sem efeitos colaterais e sem comprar cartas) de uma fila de
 * Ativações Extras para descobrir todos os ataques que atingem zonas com 2+ sobreviventes visíveis.
 */
export function previewExtraActivationContestedAttacks(
  params: PreviewExtraActivationParams,
): readonly PreviewWoundAttackRecord[] {
  const { state, queue, mission, graphOverride, noiseByZoneOverride, tieBreakDirection } = params;
  if (queue.length === 0) return [];

  const survivorTargets = buildSurvivorTargets(state, params.characters);
  let simEnemies: EnemyState[] = params.enemies.map((e) => ({ ...e }));
  let simSpawning = params.spawning;
  let simTokens = params.spawnTokens;
  const contested: PreviewWoundAttackRecord[] = [];

  for (const extraType of queue) {
    const living = simEnemies.filter((e) => e.health > 0);
    if (!living.some((e) => e.typeId === extraType)) continue;
    const phaseRes = resolveZombiesPhase({
      graph: graphOverride ?? state.match.navigation.graph,
      definitions: state.match.enemyDefinitions,
      enemies: Object.fromEntries(living.map((e) => [e.id, e])),
      survivors: survivorTargets,
      litZones: mission.litZones,
      noiseByZone: noiseByZoneOverride ?? state.match.noiseByZone ?? {},
      spawnZones: simTokens.filter((t) => t.active).map((t) => t.zoneId),
      spawnTokens: toPhaseSpawnTokens(simTokens),
      reserveByType: buildReserveByType(simSpawning),
      nextSequenceByType: simSpawning.nextSequenceByType,
      tieBreakDirection,
      survivorCount: state.match.participants.length,
      filterTypeId: extraType,
      skipCabals: true,
    });
    for (const atk of phaseRes.attacks) {
      if (countVisibleLivingSurvivorsInZone(survivorTargets, atk.zoneId) >= 2) {
        contested.push({
          zoneId: atk.zoneId,
          enemyTypeId: atk.enemyTypeId,
          ignoresArmor: atk.ignoresArmor,
          step: "extra_activation",
        });
      }
    }
    simTokens = mergePhaseSpawnTokensBack(simTokens, phaseRes.spawnTokens);
    simSpawning = syncSpawnStateFromPhase(
      simSpawning,
      phaseRes.reserveByType,
      phaseRes.nextSequenceByType,
      phaseRes.state.enemies,
    );
    simEnemies = Object.values(phaseRes.state.enemies);
  }

  return contested;
}

/**
 * Simulação pura (read-only) de todos os ataques iminentes em zonas contestadas
 * (2+ sobreviventes visíveis e vivos):
 * - Se houver `pendingExtraActivationWounds`, simula a fila pendente de Ativações Extras.
 * - Caso contrário, simula a Fase dos Zumbis principal (ataques iniciais + 2ª ação de Corredores).
 */
export function previewPendingWoundAttacks(
  state: SoloMatchState,
): readonly PreviewWoundAttackRecord[] {
  const pendingExtra = state.pendingExtraActivationWounds;
  if (pendingExtra !== null && pendingExtra !== undefined) {
    return previewExtraActivationContestedAttacks({
      state,
      enemies: state.match.enemies,
      characters: state.match.characters,
      spawning: state.match.spawning,
      spawnTokens: state.spawnTokens,
      mission: state.match.mission,
      queue: pendingExtra.queue,
      noiseByZoneOverride: pendingExtra.noiseByZoneOverride,
      tieBreakDirection: pendingExtra.tieBreakDirection,
    });
  }

  const survivorTargets = buildSurvivorTargets(state, state.match.characters);
  const livingRecord = Object.fromEntries(
    state.match.enemies.filter((e) => e.health > 0).map((e) => [e.id, e]),
  );
  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingRecord,
    survivors: survivorTargets,
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: state.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
    spawnTokens: toPhaseSpawnTokens(state.spawnTokens),
    reserveByType: buildReserveByType(state.match.spawning),
    nextSequenceByType: state.match.spawning.nextSequenceByType,
    survivorCount: state.match.participants.length,
  });

  const contested: PreviewWoundAttackRecord[] = [];
  for (const atk of phaseRes.attacks) {
    if (countVisibleLivingSurvivorsInZone(survivorTargets, atk.zoneId) >= 2) {
      contested.push({
        zoneId: atk.zoneId,
        enemyTypeId: atk.enemyTypeId,
        ignoresArmor: atk.ignoresArmor,
        step: atk.step === "runner_second_action" ? "runner_second_action" : "first_action",
      });
    }
  }
  return contested;
}
