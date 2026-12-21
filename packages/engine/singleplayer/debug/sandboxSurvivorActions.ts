import {
  awardSurvivorXp,
  createSurvivorState,
  isCoreSurvivorId,
  type CharacterState,
} from "../../characters/index.ts";
import { evaluateMissionOutcome, type MissionState } from "../../missions/index.ts";
import type { ZoneId } from "../../navigation/index.ts";
import {
  handleSurvivorDeaths,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../solo/stateSync.ts";
import type { SoloMatchState } from "../types.ts";
import { emptyResult, nextEventId, type DebugStepSummary } from "./types.ts";

function buildUpdatedSurvivorState(
  state: SoloMatchState,
  nextCharacters: Record<string, CharacterState>,
  overrides: {
    readonly inventories?: SoloMatchState["match"]["inventories"];
    readonly equipmentDeck?: SoloMatchState["match"]["equipmentDeck"];
    readonly clearDefeatIfAlive?: boolean;
  } = {},
): SoloMatchState {
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    characters: nextCharacters,
    inventories: overrides.inventories ?? state.match.inventories,
    equipmentDeck: overrides.equipmentDeck ?? state.match.equipmentDeck,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
  };
  const syncedMission = syncMissionSurvivors(
    nextMatchBase.mission,
    nextMatchBase,
    state.spawnTokens,
  );
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false);
  const nextMission: MissionState =
    overrides.clearDefeatIfAlive === true && outcome.state.status === "defeat"
      ? { ...outcome.state, status: "in_progress", outcomeReason: undefined }
      : outcome.state;
  return { ...state, match: { ...nextMatchBase, mission: nextMission } };
}

export function debugMoveSurvivor(
  state: SoloMatchState,
  characterId: string,
  targetZoneId: ZoneId,
): DebugStepSummary {
  const ch = state.match.characters[characterId];
  if (ch === undefined) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false);
  }
  if (!(targetZoneId in state.match.navigation.graph.zones)) {
    return emptyResult(state, `Zona "${targetZoneId}" não existe neste cenário.`, false);
  }
  const fromZone = state.match.navigation.entities[characterId]?.zoneId ?? ch.zoneId;
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: { ...ch, zoneId: targetZoneId },
  };
  const nextState = buildUpdatedSurvivorState(state, nextCharacters);
  const name = state.match.characterDefinitions[characterId]?.name ?? characterId;
  return emptyResult(
    nextState,
    `${name} movido (sandbox) de ${fromZone} para ${targetZoneId}.`,
    true,
    [
      {
        id: nextEventId("move-hero"),
        category: "sandbox",
        title: `Teleporte: ${name}`,
        detail: `${fromZone} → ${targetZoneId}`,
        fromZoneId: fromZone,
        toZoneId: targetZoneId,
        zoneId: targetZoneId,
        survivorId: characterId,
      },
    ],
  );
}

function buildHealthSummary(
  state: SoloMatchState,
  nextState: SoloMatchState,
  characterId: string,
  clamped: number,
  maxHealth: number,
  zoneId: ZoneId,
  newlyDeadIds: readonly string[],
): DebugStepSummary {
  const name = state.match.characterDefinitions[characterId]?.name ?? characterId;
  const died = newlyDeadIds.includes(characterId);
  const msg = died
    ? `${name} chegou a 0 HP e morreu (inventário descartado).`
    : `${name} agora tem ${clamped}/${maxHealth} HP.`;
  return {
    ok: true,
    state: nextState,
    message: msg,
    events: [
      {
        id: nextEventId("hp"),
        category: died ? "death" : "sandbox",
        title: died ? `Morte de ${name}` : `HP de ${name}: ${clamped}/${maxHealth}`,
        detail: msg,
        zoneId,
        survivorId: characterId,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: newlyDeadIds,
    extraActivations: [],
  };
}

export function debugSetSurvivorHealth(
  state: SoloMatchState,
  characterId: string,
  health: number,
): DebugStepSummary {
  const ch = state.match.characters[characterId];
  if (ch === undefined) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false);
  }
  const clamped = Math.max(0, Math.min(ch.maxHealth, Math.floor(health)));
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: { ...ch, health: clamped },
  };
  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: state.match.inventories,
    equipmentDeck: state.match.equipmentDeck,
  });
  const nextState = buildUpdatedSurvivorState(state, nextCharacters, {
    inventories: deaths.inventories,
    equipmentDeck: deaths.equipmentDeck,
    clearDefeatIfAlive: clamped > 0,
  });
  return buildHealthSummary(
    state,
    nextState,
    characterId,
    clamped,
    ch.maxHealth,
    ch.zoneId,
    deaths.newlyDeadIds,
  );
}

function computeRebuiltSurvivorXp(
  ch: CharacterState,
  characterId: string,
  sanitizedXp: number,
  skillTree: SoloMatchState["match"]["characterDefinitions"][string]["skillTree"],
): CharacterState {
  if (sanitizedXp >= ch.xp) {
    return awardSurvivorXp(ch, sanitizedXp - ch.xp, skillTree).survivor;
  }
  if (isCoreSurvivorId(characterId)) {
    const fresh = createSurvivorState(characterId, {
      controllerId: ch.controllerId,
      zoneId: ch.zoneId,
      xp: 0,
      pressureLevel: ch.pressureLevel,
    });
    return { ...awardSurvivorXp(fresh, sanitizedXp, skillTree).survivor, health: ch.health };
  }
  const freshBase: CharacterState = {
    ...ch,
    xp: 0,
    dangerLevel: "blue",
    unlockedSkillIds: [],
    pendingSkillChoices: [],
  };
  return awardSurvivorXp(freshBase, sanitizedXp, skillTree).survivor;
}

export function debugSetSurvivorXp(
  state: SoloMatchState,
  characterId: string,
  targetXp: number,
): DebugStepSummary {
  const ch = state.match.characters[characterId];
  const def = state.match.characterDefinitions[characterId];
  if (ch === undefined) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false);
  }
  const sanitizedXp = Math.max(0, Math.min(99, Math.floor(targetXp)));
  const updatedChar = computeRebuiltSurvivorXp(ch, characterId, sanitizedXp, def?.skillTree);
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: updatedChar,
  };
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    characters: nextCharacters,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
  };
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatchBase,
      mission: syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens),
    },
  };
  const name = def?.name ?? characterId;
  return emptyResult(
    nextState,
    `${name}: ${updatedChar.xp} XP (Nível ${updatedChar.dangerLevel.toUpperCase()}).`,
    true,
    [
      {
        id: nextEventId("xp"),
        category: "sandbox",
        title: `XP ajustado: ${name}`,
        detail: `${updatedChar.xp} XP · Nível ${updatedChar.dangerLevel.toUpperCase()} · ${updatedChar.actionsRemaining} PA`,
        survivorId: characterId,
      },
    ],
  );
}
