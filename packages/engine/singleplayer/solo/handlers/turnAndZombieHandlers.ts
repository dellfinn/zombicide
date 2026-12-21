import { recordLightLost } from "../../../characters/index.ts";
import { resolveZombiesPhase } from "../../../enemies/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../../missions/index.ts";
import { createTrackedSeededRandom } from "../../../persistence/index.ts";
import { resolveSpawnStep } from "../../../spawning/index.ts";
import type {
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
  SoloSpawnedEnemySummary,
} from "../../types.ts";
import {
  highestDangerLevel,
  isSurvivorEscaped,
  syncMissionSurvivors,
  syncNavigationEntities,
  toPhaseSpawnTokens,
} from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";
import { finalizeEndRoundState } from "./turnRoundFinalize.ts";
import {
  applyZombiePhaseOutcome,
  buildReserveByType,
  buildSurvivorTargets,
  createRoundWorkingState,
  runExtraActivations,
  type RoundWorkingState,
} from "./turnRoundPhaseHelpers.ts";

function advanceToNextPlayerInRound(
  state: SoloMatchState,
  actorName: string,
  livingTurnOrder: readonly string[],
  nextActivatedThisRound: readonly string[],
  remainingUnactivated: readonly string[],
): SoloCommandResult {
  const currentPos = livingTurnOrder.indexOf(state.match.activePlayerId);
  let nextPlayerId = remainingUnactivated[0];
  if (currentPos !== -1) {
    for (let offset = 1; offset <= livingTurnOrder.length; offset++) {
      const candidate = livingTurnOrder[(currentPos + offset) % livingTurnOrder.length];
      if (remainingUnactivated.includes(candidate)) {
        nextPlayerId = candidate;
        break;
      }
    }
  }
  const nextParticipant = state.match.participants.find((p) => p.playerId === nextPlayerId);
  const nextName = nextParticipant?.displayName ?? nextPlayerId;
  return {
    ok: true,
    state: {
      ...state,
      castEnchantmentCopyIdsThisTurn: [],
      freeReorganizeAllowedForCharId: null,
      activatedPlayerIdsThisRound: nextActivatedThisRound,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        activePlayerId: nextPlayerId,
        completedTurnPlayerIds: nextActivatedThisRound,
        navigation: syncNavigationEntities(
          state.match.navigation,
          state.match.characters,
          nextPlayerId,
        ),
      },
    },
    message: `Turno de ${actorName} encerrado. Próximo sobrevivente: ${nextName}.`,
  };
}

function applyPostZombieMissionEffects(state: SoloMatchState, working: RoundWorkingState) {
  let nextMission = syncMissionSurvivors(
    state.match.mission,
    {
      ...state.match,
      characters: working.characters,
      inventories: working.inventories,
      enemies: working.enemies,
    },
    working.spawnTokens,
  );
  let nextPressure = state.match.pressure;
  for (const zoneId of working.extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: "EXTINGUISH_LIGHT",
      zoneId,
    });
    if (extRes.ok) {
      nextMission = extRes.state;
      const pressureRes = recordLightLost(nextPressure, working.characters, 1);
      nextPressure = pressureRes.pressure;
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        working.characters[cid] = cstate;
      }
    }
  }
  if (working.escapedNecromancerIds.length > 0 || working.necromancerDefeatTriggered) {
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: "RECORD_NECROMANCER_ESCAPE",
      totalSpawnTokensOnBoard: working.spawnTokens.length,
    });
    if (escRes.ok) nextMission = escRes.state;
  }
  return { nextMission, nextPressure };
}

function runSpawnStepForRound(
  state: SoloMatchState,
  working: RoundWorkingState,
  unlockedColors: readonly ("blue" | "green")[] | undefined,
  rngNext: () => number,
) {
  const spawnStepRes = resolveSpawnStep(
    { spawnState: working.spawning, deck: working.zombieDeck, spawnTokens: working.spawnTokens },
    {
      dangerLevel: highestDangerLevel(Object.values(working.characters)),
      random: rngNext,
      unlockedColors,
      survivorCount: state.match.participants.length,
    },
  );
  working.spawning = spawnStepRes.spawnState;
  working.zombieDeck = spawnStepRes.deck;
  working.spawnTokens = spawnStepRes.spawnTokens;
  const spawnedSummaries: SoloSpawnedEnemySummary[] = [];
  for (const rec of spawnStepRes.spawnedEnemies) {
    const def = state.match.enemyDefinitions[rec.typeId];
    const necroToken =
      rec.typeId === "necromancer"
        ? working.spawnTokens.find((t) => t.ownerNecromancerId === rec.id)
        : undefined;
    working.enemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === "necromancer" ? { entrySpawnZoneId: rec.zoneId } : {}),
      ...(necroToken !== undefined ? { necromancerSpawnTokenId: necroToken.id } : {}),
    });
    spawnedSummaries.push({ id: rec.id, typeId: rec.typeId, zoneId: rec.zoneId });
  }
  return { spawnStepRes, spawnedSummaries };
}

function executeMainZombiesPhase(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "end_turn" }>,
  working: RoundWorkingState,
  rngNext: () => number,
) {
  const livingRecord = Object.fromEntries(
    state.match.enemies.filter((e) => e.health > 0).map((e) => [e.id, e]),
  );
  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingRecord,
    survivors: buildSurvivorTargets(state, working.characters),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: working.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
    spawnTokens: toPhaseSpawnTokens(working.spawnTokens),
    reserveByType: buildReserveByType(working.spawning),
    nextSequenceByType: working.spawning.nextSequenceByType,
    woundAllocation: command.woundAllocation,
    tieBreakDirection: command.tieBreakDirection,
    survivorCount: state.match.participants.length,
  });
  const typeMap = Object.fromEntries(state.match.enemies.map((e) => [e.id, e.typeId]));
  applyZombiePhaseOutcome(
    working,
    phaseRes,
    typeMap,
    "walker",
    command.armorSaveModeBySurvivor,
    rngNext,
  );
  return phaseRes;
}

function syncEndOfRoundMission(
  state: SoloMatchState,
  working: RoundWorkingState,
  mission: SoloMatchState["match"]["mission"],
) {
  let nextMission = syncMissionSurvivors(
    mission,
    {
      ...state.match,
      characters: working.characters,
      inventories: working.inventories,
      enemies: working.enemies,
    },
    working.spawnTokens,
  );
  if (working.necromancerDefeatTriggered && nextMission.status === "in_progress") {
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: "RECORD_NECROMANCER_ESCAPE",
      totalSpawnTokensOnBoard: working.spawnTokens.length,
    });
    if (escRes.ok) nextMission = escRes.state;
  }
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: "END_ROUND",
  });
  return endRoundRes.ok ? endRoundRes.state : nextMission;
}

function runEndOfRoundZombiesAndSpawns(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "end_turn" }>,
): SoloCommandResult {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const working = createRoundWorkingState(state);
  const phaseRes = executeMainZombiesPhase(state, command, working, rng.next);
  const post = applyPostZombieMissionEffects(state, working);
  const { spawnStepRes, spawnedSummaries } = runSpawnStepForRound(
    state,
    working,
    post.nextMission.activatedSpawnColors,
    rng.next,
  );
  const extraQueue = [
    ...phaseRes.extraActivationTypes,
    ...spawnStepRes.extraActivations.map((ea) => ea.enemyTypeId),
  ];
  const extraActivationsResolved = runExtraActivations({
    state,
    command,
    working,
    nextMission: post.nextMission,
    queue: extraQueue,
    rngNext: rng.next,
  });
  const finalMission = syncEndOfRoundMission(state, working, post.nextMission);
  return finalizeEndRoundState({
    state,
    working,
    finalMission,
    nextPressure: post.nextPressure,
    spawnStepRes,
    spawnedSummaries,
    extraActivationsResolved,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
  });
}

export function handleEndTurn(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "end_turn" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const livingTurnOrder = state.match.turnOrder.filter((playerId) => {
    const p = state.match.participants.find((item) => item.playerId === playerId);
    return (
      p !== undefined &&
      state.match.characters[p.characterId].health > 0 &&
      !isSurvivorEscaped(state.match.mission, p.characterId)
    );
  });
  if (livingTurnOrder.length === 0) {
    const defeatedMission = evaluateMissionOutcome(
      state.match.missionDefinition,
      syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
      true,
    );
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          mission: defeatedMission.state,
        },
      },
      message: "Todos os sobreviventes foram derrotados.",
    };
  }
  const nextActivated = [
    ...new Set([...state.activatedPlayerIdsThisRound, state.match.activePlayerId]),
  ];
  const remaining = livingTurnOrder.filter((pid) => !nextActivated.includes(pid));
  if (remaining.length > 0) {
    return advanceToNextPlayerInRound(
      state,
      ctx.actorName,
      livingTurnOrder,
      nextActivated,
      remaining,
    );
  }
  return runEndOfRoundZombiesAndSpawns(state, command);
}
