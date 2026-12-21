import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionState,
} from "./types.ts";
import { evaluateMissionOutcome } from "./internal/evaluation.ts";
import {
  handleEndRound,
  handleExtinguishLight,
  handleLightBeacon,
} from "./internal/handlers/beaconsAndLights.ts";
import {
  handleConsolidateSpawnZones,
  handleMarkSurvivorDead,
  handleRecordEnemyKill,
  handleRecordNecromancerEscape,
  handleRecordSurvivorXp,
  handleSetZoneZombieCount,
  handleTriggerDragonFire,
  handleUpdateTeamFood,
} from "./internal/handlers/combatAndPressure.ts";
import {
  handleEscapeSurvivor,
  handleMoveCart,
  handleMoveSurvivor,
} from "./internal/handlers/movementAndEscort.ts";
import {
  handleOpenColoredDoor,
  handleTakeObjective,
  handleTakeVaultArtifact,
} from "./internal/handlers/objectivesAndVaults.ts";

export { createMissionState, resetMissionState } from "./internal/state.ts";
export { evaluateMissionOutcome } from "./internal/evaluation.ts";

function dispatchMissionCommand(
  definition: MissionDefinition,
  state: MissionState,
  command: MissionCommand,
): MissionCommandResult {
  switch (command.type) {
    case "LIGHT_BEACON":
      return handleLightBeacon(definition, state, command);
    case "EXTINGUISH_LIGHT":
      return handleExtinguishLight(definition, state, command);
    case "MOVE_SURVIVOR":
      return handleMoveSurvivor(definition, state, command);
    case "MOVE_CART":
      return handleMoveCart(definition, state, command);
    case "TAKE_OBJECTIVE":
      return handleTakeObjective(definition, state, command);
    case "OPEN_COLORED_DOOR":
      return handleOpenColoredDoor(definition, state, command);
    case "TAKE_VAULT_ARTIFACT":
      return handleTakeVaultArtifact(definition, state, command);
    case "RECORD_ENEMY_KILL":
      return handleRecordEnemyKill(state, command);
    case "RECORD_SURVIVOR_XP":
      return handleRecordSurvivorXp(state, command);
    case "UPDATE_TEAM_FOOD":
      return handleUpdateTeamFood(state, command);
    case "SET_ZONE_ZOMBIE_COUNT":
      return handleSetZoneZombieCount(definition, state, command);
    case "ESCAPE_SURVIVOR":
      return handleEscapeSurvivor(definition, state, command);
    case "CONSOLIDATE_SPAWN_ZONES":
      return handleConsolidateSpawnZones(definition, state, command);
    case "TRIGGER_DRAGON_FIRE":
      return handleTriggerDragonFire(definition, state, command);
    case "RECORD_NECROMANCER_ESCAPE":
      return handleRecordNecromancerEscape(definition, state, command);
    case "MARK_SURVIVOR_DEAD":
      return handleMarkSurvivorDead(state, command);
    case "END_ROUND":
      return handleEndRound(definition, state);
  }
  return {
    ok: false,
    state,
    errorMessage: "Comando de missão inválido.",
    events: [],
  };
}

export function applyMissionCommand(
  definition: MissionDefinition,
  state: MissionState,
  command: MissionCommand,
): MissionCommandResult {
  if (state.status !== "in_progress") {
    return {
      ok: false,
      state,
      errorCode: "MISSION_ALREADY_ENDED",
      errorMessage: `Missão "${definition.id}" já encerrada (${state.status}).`,
      events: [],
    };
  }

  const handled = dispatchMissionCommand(definition, state, command);
  if (!handled.ok) {
    return handled;
  }

  const isEndOfRound = command.type === "END_ROUND";
  const outcome = evaluateMissionOutcome(definition, handled.state, isEndOfRound);
  return {
    ok: true,
    state: outcome.state,
    events: [...handled.events, ...outcome.events],
  };
}
