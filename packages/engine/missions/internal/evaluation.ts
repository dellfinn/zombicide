/* oxlint-disable max-lines-per-function -- Avaliação de requisitos, vitória e derrota de missões e quests oficiais */
import type {
  MissionDefinition,
  MissionEvent,
  MissionState,
  QuestGoalRequirement,
} from "../types.ts";
import { DEFAULT_NECROMANCER_SPAWN_LIMIT, DEFAULT_RED_DANGER_XP } from "./state.ts";

export function getAllVaultArtifactsTakenCount(state: MissionState): number {
  return Object.values(state.vaults ?? {}).reduce(
    (sum, vault) => sum + vault.takenArtifacts.length,
    0,
  );
}

export function isRequirementSatisfied(
  req: QuestGoalRequirement,
  state: MissionState,
  isEndOfRound: boolean,
): boolean {
  const livingSurvivors = Object.values(state.survivors).filter((s) => s.alive);
  if (livingSurvivors.length === 0) return false;

  switch (req.kind) {
    case "take_all_objectives": {
      const tokens = Object.values(state.objectiveTokens ?? {});
      return tokens.length > 0 && tokens.every((t) => t.taken);
    }
    case "take_specific_objective": {
      const token = state.objectiveTokens?.[req.objectiveId];
      return Boolean(token?.taken);
    }
    case "take_vault_artifacts": {
      return getAllVaultArtifactsTakenCount(state) >= req.count;
    }
    case "kill_enemy_type": {
      return (state.killedEnemiesByType?.[req.enemyType] ?? 0) >= req.count;
    }
    case "reach_danger_level": {
      const minXp = req.minXp ?? DEFAULT_RED_DANGER_XP;
      return livingSurvivors.some((s) => (s.xp ?? 0) >= minXp);
    }
    case "gather_food_cards": {
      const teamFood = state.teamFoodCards ?? {};
      return Object.entries(req.requiredCards).every(
        ([cardId, needed]) => (teamFood[cardId] ?? 0) >= needed,
      );
    }
    case "all_survivors_in_zone_end_phase": {
      if (!isEndOfRound) return false;
      if (
        req.requireAllStartingAlive === true &&
        state.startingSurvivorCount !== undefined &&
        livingSurvivors.length < state.startingSurvivorCount
      ) {
        return false;
      }
      const zombiesInZone = state.zombieCountByZone?.[req.zoneId] ?? 0;
      if (req.requireNoZombies && zombiesInZone > 0) return false;
      return livingSurvivors.every((s) => s.zoneId === req.zoneId);
    }
    case "all_survivors_escape": {
      const zombiesAtExit = state.zombieCountByZone?.[req.exitZoneId] ?? 0;
      const allEscapedIndividually = livingSurvivors.every((s) => s.escaped === true);
      if (allEscapedIndividually) return true;
      if (req.requireNoZombies && zombiesAtExit > 0) return false;
      return livingSurvivors.every((s) => s.escaped === true || s.zoneId === req.exitZoneId);
    }
    case "consolidate_all_spawns_in_zone": {
      const spawns = state.activeSpawnZones ?? [];
      return spawns.length > 0 && spawns.every((z) => z === req.targetZoneId);
    }
    case "trigger_dragon_fire_in_zone": {
      return (state.dragonFireZones ?? []).includes(req.targetZoneId);
    }
  }
  return false;
}

export function advanceOrderedStage(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound: boolean,
): MissionState {
  const official = definition.officialQuest;
  if (!official || official.ordered !== true) {
    return state;
  }
  let stage = state.orderedStageCompleted ?? 0;
  const reqs = official.requirements;
  while (stage < reqs.length && isRequirementSatisfied(reqs[stage], state, isEndOfRound)) {
    stage++;
  }
  if (stage === (state.orderedStageCompleted ?? 0)) {
    return state;
  }
  return {
    ...state,
    orderedStageCompleted: stage,
  };
}

export function isVictorySatisfied(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound: boolean,
): string | null {
  const livingSurvivors = Object.values(state.survivors).filter((s) => s.alive);
  if (livingSurvivors.length === 0) return null;

  const official = definition.officialQuest;
  if (official) {
    if (official.ordered === true) {
      const completedStage = state.orderedStageCompleted ?? 0;
      if (
        completedStage >= official.requirements.length &&
        (!official.finalRequirement ||
          isRequirementSatisfied(official.finalRequirement, state, isEndOfRound))
      ) {
        return `Quest ${official.questNumber} (${official.officialTitle}) concluída com sucesso.`;
      }
      return null;
    }

    const baseSatisfied = official.requirements.every((req) =>
      isRequirementSatisfied(req, state, isEndOfRound),
    );
    if (!baseSatisfied) return null;

    if (
      official.finalRequirement &&
      !isRequirementSatisfied(official.finalRequirement, state, isEndOfRound)
    ) {
      return null;
    }

    return `Quest ${official.questNumber} (${official.officialTitle}) concluída com sucesso.`;
  }

  const obj = definition.objective;
  if (obj.kind === "beacon_and_exit") {
    const beaconLit = state.activeBeaconZones.includes(obj.beaconZoneId);
    const allAtExit = livingSurvivors.every((s) => s.zoneId === obj.exitZoneId);
    if (beaconLit && allAtExit) {
      return "Farol central aceso e todo o grupo alcançou a saída.";
    }
    return null;
  }

  if (obj.kind === "escort_cart") {
    const cartArrived = state.cartZoneId === obj.destinationZoneId;
    const destinationLit = state.litZones.includes(obj.destinationZoneId);
    if (cartArrived && destinationLit) {
      return "Carroça escoltada com sucesso até o ponto iluminado de destino.";
    }
    return null;
  }

  if (obj.kind === "hold_beacons") {
    const bothLit = obj.beaconZoneIds.every((id) => state.activeBeaconZones.includes(id));
    if (bothLit && state.beaconHoldRounds >= obj.requiredRounds) {
      return `Dois faróis mantidos ativos por ${obj.requiredRounds} rodada(s).`;
    }
    return null;
  }

  return null;
}

/**
 * Avalia vitória PRIMEIRO e derrota depois (C11).
 * Quando `isEndOfRound` é true, verifica condições de End Phase (luzes em cenários legados,
 * ou fase final de Quests oficiais como Famine).
 * Também avalia derrota imediata por fuga de Necromante com >= 6 (ou limite escalado) Spawn Tokens.
 */
export function evaluateMissionOutcome(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound = false,
): { readonly state: MissionState; readonly events: readonly MissionEvent[] } {
  if (state.status !== "in_progress") {
    return { state, events: [] };
  }

  const progressedState = advanceOrderedStage(definition, state, isEndOfRound);

  // 1. Resolver a vitória primeiro (regra explícita de C11)
  const victoryReason = isVictorySatisfied(definition, progressedState, isEndOfRound);
  if (victoryReason !== null) {
    return {
      state: {
        ...progressedState,
        status: "victory",
        outcomeReason: victoryReason,
      },
      events: [
        {
          type: "MISSION_COMPLETED",
          missionId: definition.id,
          reason: victoryReason,
        },
      ],
    };
  }

  // 2. Depois avaliar condições de derrota
  const livingSurvivors = Object.values(progressedState.survivors).filter((s) => s.alive);
  if (livingSurvivors.length === 0) {
    const reason = "Todos os sobreviventes foram derrotados.";
    return {
      state: { ...progressedState, status: "defeat", outcomeReason: reason },
      events: [{ type: "GAME_OVER", missionId: definition.id, reason }],
    };
  }

  const official = definition.officialQuest;
  if (
    official?.failOnAnySurvivorDeath === true &&
    progressedState.startingSurvivorCount !== undefined &&
    livingSurvivors.length < progressedState.startingSurvivorCount
  ) {
    const reason = `Um sobrevivente inicial foi eliminado na Quest ${official.questNumber} (${official.officialTitle}).`;
    return {
      state: { ...progressedState, status: "defeat", outcomeReason: reason },
      events: [{ type: "GAME_OVER", missionId: definition.id, reason }],
    };
  }

  const spawnLimit =
    progressedState.necromancerEscapeSpawnLimit ??
    definition.necromancerEscapeSpawnLimit ??
    DEFAULT_NECROMANCER_SPAWN_LIMIT;
  if (
    progressedState.necromancerEscaped === true &&
    (progressedState.activeSpawnTokenCount ?? 0) >= spawnLimit
  ) {
    const reason = `Um Necromante escapou com ${progressedState.activeSpawnTokenCount} Spawn Tokens no tabuleiro (limite: ${spawnLimit}).`;
    return {
      state: { ...progressedState, status: "defeat", outcomeReason: reason },
      events: [{ type: "GAME_OVER", missionId: definition.id, reason }],
    };
  }

  if (!official && isEndOfRound && progressedState.litZones.length === 0) {
    const reason = "Todas as luzes se apagaram ao fim da rodada.";
    return {
      state: { ...progressedState, status: "defeat", outcomeReason: reason },
      events: [{ type: "GAME_OVER", missionId: definition.id, reason }],
    };
  }

  return { state: progressedState, events: [] };
}
