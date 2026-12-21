/* oxlint-disable max-lines-per-function -- Inicialização determinística completa do estado de missão */
import type {
  MissionDefinition,
  MissionState,
  MissionSurvivor,
  ObjectiveTokenState,
  VaultState,
} from "../types.ts";
import { validateMissionDefinition } from "../validation.ts";

export const DEFAULT_RED_DANGER_XP = 43;
export const DEFAULT_NECROMANCER_SPAWN_LIMIT = 6;

export function createMissionState(
  definition: MissionDefinition,
  survivorIds: readonly string[],
): MissionState {
  const validation = validateMissionDefinition(definition);
  if (!validation.valid) {
    throw new Error(`Missão inválida ("${definition.id}"): ${validation.issues.join(" ")}`);
  }
  if (survivorIds.length === 0) {
    throw new Error("A missão precisa de pelo menos um sobrevivente.");
  }

  const survivors: Record<string, MissionSurvivor> = {};
  for (const id of survivorIds) {
    if (Object.hasOwn(survivors, id)) {
      throw new Error(`Sobrevivente duplicado na missão: "${id}"`);
    }
    survivors[id] = {
      id,
      zoneId: definition.startZoneId,
      alive: true,
      xp: 0,
      escaped: false,
      vaultArtifactsTaken: [],
    };
  }

  const objectiveTokens: Record<string, ObjectiveTokenState> = {};
  for (const token of definition.objectiveTokens ?? []) {
    objectiveTokens[token.id] = {
      id: token.id,
      zoneId: token.zoneId,
      color: token.color,
      revealed: token.hiddenColor !== true,
      taken: false,
    };
  }

  const unlockedDoorIds = (definition.coloredDoors ?? [])
    .filter((d) => d.unlockCondition.kind === "always_openable")
    .map((d) => d.doorId);

  const vaults: Record<string, VaultState> = {};
  for (const vault of definition.vaults ?? []) {
    vaults[vault.id] = {
      id: vault.id,
      color: vault.color,
      zoneId: vault.zoneId,
      remainingArtifacts: [...vault.initialArtifacts],
      takenArtifacts: [],
    };
  }

  const activeSpawnZones = definition.activeSpawnZones ? [...definition.activeSpawnZones] : [];
  const initiallyActiveColors = (definition.coloredSpawnZones ?? [])
    .filter((s) => s.initiallyActive)
    .map((s) => s.color);

  return {
    missionId: definition.id,
    status: "in_progress",
    round: 1,
    litZones: [...definition.initialLitZones],
    activeBeaconZones: [],
    beaconHoldRounds: 0,
    ...(definition.objective.kind === "escort_cart"
      ? { cartZoneId: definition.objective.originZoneId }
      : {}),
    survivors,
    pressureLevel: 0,
    objectiveTokens,
    unlockedDoorIds,
    openedDoorIds: [],
    vaults,
    activeSpawnZones,
    activatedSpawnColors: initiallyActiveColors,
    activeSpawnTokenCount: activeSpawnZones.length,
    necromancerEscapeSpawnLimit:
      definition.necromancerEscapeSpawnLimit ?? DEFAULT_NECROMANCER_SPAWN_LIMIT,
    necromancerEscaped: false,
    killedEnemiesByType: {},
    teamFoodCards: {},
    zombieCountByZone: {},
    dragonFireZones: [],
    orderedStageCompleted: 0,
    startingSurvivorCount: survivorIds.length,
  };
}

export function resetMissionState(
  definition: MissionDefinition,
  survivorIds: readonly string[],
): MissionState {
  return createMissionState(definition, survivorIds);
}

export function getExitZoneForMission(definition: MissionDefinition): string | null {
  const official = definition.officialQuest;
  if (official) {
    if (official.finalRequirement?.kind === "all_survivors_escape") {
      return official.finalRequirement.exitZoneId;
    }
    for (const req of official.requirements) {
      if (req.kind === "all_survivors_escape") return req.exitZoneId;
    }
    return null;
  }
  const obj = definition.objective;
  if (obj.kind === "beacon_and_exit") return obj.exitZoneId;
  return null;
}
