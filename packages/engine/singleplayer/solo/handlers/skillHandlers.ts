import {
  getSkillMetadata,
  resolveSpecialSkillAction,
  selectTierSkill,
  type CharacterState,
} from "../../../characters/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../../missions/index.ts";
import { resolveNecromancerKillReward } from "../../../spawning/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { addNoise, syncMissionSurvivors, syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";

export { handleCastEnchantment } from "./enchantmentHandler.ts";

export function handleChooseNecromancerSpawnRemoval(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "choose_necromancer_spawn_removal" }>,
): SoloCommandResult {
  const killedNecroId = command.necromancerId ?? state.pendingNecromancerKillRewards[0];
  const rewardRes = resolveNecromancerKillReward(state.spawnTokens, command.tokenId, killedNecroId);
  if (!rewardRes.ok) {
    return {
      ok: false,
      state,
      errorCode: rewardRes.errorCode ?? "TOKEN_NOT_FOUND",
      message: `Não foi possível remover o Spawn Token "${command.tokenId}".`,
    };
  }
  const removeIdx =
    killedNecroId !== undefined ? state.pendingNecromancerKillRewards.indexOf(killedNecroId) : 0;
  const nextPending = state.pendingNecromancerKillRewards.filter((_id, idx) => idx !== removeIdx);
  const nextActiveSpawnZones = rewardRes.spawnTokens.filter((t) => t.active).map((t) => t.zoneId);
  let nextMission = syncMissionSurvivors(state.match.mission, state.match, rewardRes.spawnTokens);
  const consRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: "CONSOLIDATE_SPAWN_ZONES",
    spawnZones: nextActiveSpawnZones,
  });
  if (consRes.ok) nextMission = consRes.state;
  return {
    ok: true,
    state: {
      ...state,
      spawnTokens: rewardRes.spawnTokens,
      pendingNecromancerKillRewards: nextPending,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        spawnZones: nextActiveSpawnZones,
        mission: nextMission,
      },
    },
    message: `Spawn Token "${command.tokenId}" removido como recompensa pela eliminação do Necromante.`,
  };
}

export function handleChooseSkill(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "choose_skill" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const targetCharId = command.characterId ?? ctx.activeCharId;
  const targetChar = state.match.characters[targetCharId];
  const targetDef = state.match.characterDefinitions[targetCharId];
  if (targetChar === undefined) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      message: `Sobrevivente "${targetCharId}" não encontrado.`,
    };
  }
  const selectRes = selectTierSkill(
    targetChar,
    command.tier,
    command.skillId,
    targetDef?.skillTree,
  );
  if (!selectRes.ok) {
    return { ok: false, state, errorCode: selectRes.errorCode, message: selectRes.message };
  }
  return {
    ok: true,
    state: {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        characters: { ...state.match.characters, [targetCharId]: selectRes.survivor },
      },
    },
    message: `${targetDef?.name ?? targetCharId} escolheu a habilidade "${command.skillId}" no nível ${command.tier}.`,
  };
}

function applySkillSideEffects(
  state: SoloMatchState,
  activeCharId: string,
  skillId: string,
  res: ReturnType<typeof resolveSpecialSkillAction>,
) {
  const updatedActor =
    res.movedToZoneId !== undefined ? { ...res.survivor, zoneId: res.movedToZoneId } : res.survivor;
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: updatedActor,
  };
  if (res.allyGrantedBonusAction !== undefined) {
    const ally = nextCharacters[res.allyGrantedBonusAction];
    if (ally !== undefined) {
      nextCharacters[res.allyGrantedBonusAction] = {
        ...ally,
        bornLeaderBonusActions: (ally.bornLeaderBonusActions ?? 0) + 1,
      };
    }
  }
  if (
    res.healedSurvivorId !== undefined &&
    res.healedWounds !== undefined &&
    res.healedWounds > 0
  ) {
    const healed = nextCharacters[res.healedSurvivorId];
    if (healed !== undefined) {
      nextCharacters[res.healedSurvivorId] = {
        ...healed,
        health: Math.min(healed.maxHealth, healed.health + res.healedWounds),
      };
    }
  }
  const actorZone =
    state.match.navigation.entities[activeCharId]?.zoneId ??
    state.match.characters[activeCharId].zoneId;
  const nextNoise =
    res.makesNoise === true || res.loudZoneId !== undefined
      ? addNoise(state.match.noiseByZone, res.loudZoneId ?? actorZone, 1)
      : (state.match.noiseByZone ?? {});
  const nextEnemies =
    skillId === "shove" && res.affectedZoneId !== undefined
      ? state.match.enemies.map((e) =>
          e.health > 0 && e.zoneId === actorZone ? { ...e, zoneId: res.affectedZoneId! } : e,
        )
      : state.match.enemies;
  return { nextCharacters, nextNoise, nextEnemies };
}

export function handleUseSkillAction(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "use_skill_action" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const res = resolveSpecialSkillAction(activeChar, command.request);
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? "SKILL_ACTION_FAILED",
      message: res.message ?? "Não foi possível usar a habilidade especial.",
    };
  }
  const effects = applySkillSideEffects(state, activeCharId, command.request.skillId, res);
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      effects.nextCharacters,
      state.match.activePlayerId,
    ),
    characters: effects.nextCharacters,
    enemies: effects.nextEnemies,
    noiseByZone: effects.nextNoise,
  };
  const outcome = evaluateMissionOutcome(
    nextMatchBase.missionDefinition,
    syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens),
    false,
  );
  const skillLabel = getSkillMetadata(command.request.skillId)?.namePt ?? command.request.skillId;
  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: { ...nextMatchBase, mission: outcome.state },
    },
    message:
      res.movedToZoneId !== undefined
        ? `${actorName} ativou ${skillLabel} e avançou para ${res.movedToZoneId}!`
        : `${actorName} ativou ${skillLabel}.`,
  };
}
