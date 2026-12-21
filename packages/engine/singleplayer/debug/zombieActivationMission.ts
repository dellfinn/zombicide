import { recordLightLost, type CharacterState } from "../../characters/index.ts";
import type { resolveZombiesPhase } from "../../enemies/index.ts";
import type { InventoryState } from "../../inventory/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../missions/index.ts";
import { syncMissionSurvivors } from "../solo/stateSync.ts";
import type { SoloMatchState } from "../types.ts";
import { nextEventId, type DebugSimulationEvent } from "./types.ts";

type ZombiePhaseResult = ReturnType<typeof resolveZombiesPhase>;

function applyExtinguishedLights(
  state: SoloMatchState,
  mission: SoloMatchState["match"]["mission"],
  extinguishedLights: readonly string[],
  workingCharacters: Record<string, CharacterState>,
) {
  let nextMission = mission;
  let nextPressure = state.match.pressure;
  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: "EXTINGUISH_LIGHT",
      zoneId,
    });
    if (!extRes.ok) continue;
    nextMission = extRes.state;
    const pressureRes = recordLightLost(nextPressure, workingCharacters, 1);
    nextPressure = pressureRes.pressure;
    Object.assign(workingCharacters, pressureRes.characters);
  }
  return { mission: nextMission, pressure: nextPressure };
}

export function applyPostActivationMissionEffects(
  state: SoloMatchState,
  phaseRes: ZombiePhaseResult,
  extinguishedLights: readonly string[],
  workingCharacters: Record<string, CharacterState>,
  workingInventories: Readonly<Record<string, InventoryState>>,
  workingSpawnTokens: SoloMatchState["spawnTokens"],
  events: DebugSimulationEvent[],
) {
  const syncedMission = syncMissionSurvivors(
    state.match.mission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: Object.values(phaseRes.state.enemies),
    },
    workingSpawnTokens,
  );
  const litRes = applyExtinguishedLights(
    state,
    syncedMission,
    extinguishedLights,
    workingCharacters,
  );
  let nextMission = litRes.mission;

  if (phaseRes.escapedNecromancers.length > 0 || phaseRes.defeatTriggered) {
    for (const esc of phaseRes.escapedNecromancers) {
      events.push({
        id: nextEventId("necro-esc"),
        category: "phase",
        title: `Necromante fugiu (${esc.enemyId})`,
        detail: `Escapou pela zona ${esc.escapeZoneId}.`,
        zoneId: esc.escapeZoneId,
        enemyId: esc.enemyId,
      });
    }
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: "RECORD_NECROMANCER_ESCAPE",
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    });
    if (escRes.ok) nextMission = escRes.state;
  }

  return {
    mission: evaluateMissionOutcome(state.match.missionDefinition, nextMission, false).state,
    pressure: litRes.pressure,
  };
}
