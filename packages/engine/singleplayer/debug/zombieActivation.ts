import type { CharacterState } from "../../characters/index.ts";
import { resolveZombiesPhase, type EnemyState } from "../../enemies/index.ts";
import { createTrackedSeededRandom } from "../../persistence/index.ts";
import {
  mergePhaseSpawnTokensBack,
  syncNavigationEntities,
  syncSpawnStateFromPhase,
  toPhaseSpawnTokens,
} from "../solo/stateSync.ts";
import type { SoloMatchState } from "../types.ts";
import { nextEventId, type DebugSimulationEvent, type DebugStepSummary } from "./types.ts";
import {
  applyPostActivationMissionEffects,
  collectMovesAndSplits,
  processZombieAttacks,
  type ZombiePhaseResult,
} from "./zombieActivationHelpers.ts";

function buildPhaseInput(
  state: SoloMatchState,
  workingCharacters: Readonly<Record<string, CharacterState>>,
  livingEnemyRecord: Readonly<Record<string, EnemyState>>,
) {
  return {
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingEnemyRecord,
    survivors: Object.fromEntries(
      state.match.participants.map((p) => {
        const ch = workingCharacters[p.characterId];
        return [
          p.characterId,
          {
            id: p.characterId,
            zoneId:
              state.match.navigation.entities[p.characterId]?.zoneId ??
              ch.zoneId ??
              state.match.missionDefinition.startZoneId,
            health: ch.health,
            invisible:
              state.invisibleSurvivorIds.includes(p.characterId) || Boolean(ch.rottenActive),
          },
        ];
      }),
    ),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: state.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
    spawnTokens: toPhaseSpawnTokens(state.spawnTokens),
    reserveByType: Object.fromEntries(
      Object.entries(state.match.spawning.pools).map(([k, v]) => [k, v.available]),
    ),
    nextSequenceByType: state.match.spawning.nextSequenceByType,
    survivorCount: state.match.participants.length,
  };
}

function buildNextActivationState(
  state: SoloMatchState,
  phaseRes: ZombiePhaseResult,
  rngCallsConsumed: number,
  workingCharacters: Record<string, CharacterState>,
  atkRes: ReturnType<typeof processZombieAttacks>,
  extinguishedLights: readonly string[],
  events: DebugSimulationEvent[],
): SoloMatchState {
  const workingSpawnTokens = mergePhaseSpawnTokensBack(state.spawnTokens, phaseRes.spawnTokens);
  const workingSpawning = syncSpawnStateFromPhase(
    state.match.spawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  );
  const postMission = applyPostActivationMissionEffects(
    state,
    phaseRes,
    extinguishedLights,
    workingCharacters,
    atkRes.inventories,
    workingSpawnTokens,
    events,
  );
  return {
    ...state,
    rngCallsConsumed,
    spawnTokens: workingSpawnTokens,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        workingCharacters,
        state.match.activePlayerId,
      ),
      mission: postMission.mission,
      pressure: postMission.pressure,
      characters: workingCharacters,
      inventories: atkRes.inventories,
      equipmentDeck: atkRes.equipmentDeck,
      spawning: workingSpawning,
      enemies: Object.values(phaseRes.state.enemies),
    },
  };
}

type DebugZombieActivationMode = "full" | "attacks_only" | "moves_only";

function buildActivationStepSummary(
  nextState: SoloMatchState,
  phaseRes: ZombiePhaseResult,
  atkRes: ReturnType<typeof processZombieAttacks>,
  moveRes: ReturnType<typeof collectMovesAndSplits>,
  events: readonly DebugSimulationEvent[],
  mode: DebugZombieActivationMode,
): DebugStepSummary {
  const deathSuffix =
    atkRes.newlyDeadSurvivorIds.length > 0
      ? `, ${atkRes.newlyDeadSurvivorIds.length} morte(s)!`
      : ".";
  const emptyTitle =
    mode === "attacks_only"
      ? "Ataque dos Zumbis concluído"
      : mode === "moves_only"
        ? "Movimento dos Zumbis concluído"
        : "Ativação dos Zumbis concluída";
  const emptyDetail =
    mode === "attacks_only"
      ? "Nenhum zumbi estava na mesma zona de um sobrevivente para atacar."
      : mode === "moves_only"
        ? "Nenhum zumbi se moveu."
        : "Nenhum zumbi atacou ou se moveu.";
  const fallback: DebugSimulationEvent[] = [
    {
      id: nextEventId("phase1"),
      category: "phase",
      title: emptyTitle,
      detail: emptyDetail,
    },
  ];
  const message =
    mode === "attacks_only"
      ? `Ataque dos Zumbis (Só Dar Dano): ${atkRes.enemyAttacks.length} ataque(s)${deathSuffix}`
      : mode === "moves_only"
        ? `Movimento dos Zumbis (Só Andar): ${moveRes.enemyMoves.length} movimento(s).`
        : `Passo 1 (Ativação dos Zumbis): ${phaseRes.activatedEnemyIds.length} ativado(s), ${atkRes.enemyAttacks.length} ataque(s), ${moveRes.enemyMoves.length} movimento(s)${deathSuffix}`;
  return {
    ok: true,
    state: nextState,
    message,
    events: events.length > 0 ? events : fallback,
    drawnCards: [],
    enemyMoves: moveRes.enemyMoves,
    enemyAttacks: atkRes.enemyAttacks,
    spawnedEnemies: [],
    newlyDeadSurvivorIds: atkRes.newlyDeadSurvivorIds,
    extraActivations: phaseRes.extraActivationTypes,
  };
}

function runZombieActivationWithMode(
  state: SoloMatchState,
  mode: DebugZombieActivationMode,
): DebugStepSummary {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters };
  const events: DebugSimulationEvent[] = [];
  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter((e) => e.health > 0).map((e) => [e.id, e]),
  );

  const phaseRes = resolveZombiesPhase({
    ...buildPhaseInput(state, workingCharacters, livingEnemyRecord),
    mode,
  });
  const atkRes = processZombieAttacks(
    state,
    phaseRes,
    livingEnemyRecord,
    rng.next,
    workingCharacters,
    events,
  );
  const moveRes = collectMovesAndSplits(phaseRes, livingEnemyRecord, events);
  const nextState = buildNextActivationState(
    state,
    phaseRes,
    rng.checkpoint().callsConsumed,
    workingCharacters,
    atkRes,
    moveRes.extinguishedLights,
    events,
  );
  return buildActivationStepSummary(nextState, phaseRes, atkRes, moveRes, events, mode);
}

/**
 * Executa isoladamente o Passo 1 da Fase dos Zumbis (Ataques -> Movimentos com Splitting -> 2ª Ação de Corredor -> Cabals),
 * retornando telemetria detalhada de cada ataque, rolagem de armadura, morte e movimento.
 */
export function debugRunZombieActivationStep(state: SoloMatchState): DebugStepSummary {
  return runZombieActivationWithMode(state, "full");
}

/**
 * Executa isoladamente apenas os ataques dos zumbis (dar dano e rolagens de armadura), sem movimentá-los.
 */
export function debugRunZombieAttackStep(state: SoloMatchState): DebugStepSummary {
  return runZombieActivationWithMode(state, "attacks_only");
}

/**
 * Executa isoladamente apenas o movimento dos zumbis (com Splitting e 2ª ação de Corredor), sem causar dano.
 */
export function debugRunZombieMoveStep(state: SoloMatchState): DebugStepSummary {
  return runZombieActivationWithMode(state, "moves_only");
}
