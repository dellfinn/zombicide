import {
  canUseTypedFreeAction,
  getSkillMetadata,
  getSurvivorFreeActions,
  resolveSpecialSkillAction,
  selectTierSkill,
  type CharacterState,
} from '../../../characters/index.ts'
import {
  castEnchantment,
  type CombatZoneEnemy,
  type ZombieCategory,
} from '../../../combat/index.ts'
import { applyMissionCommand, evaluateMissionOutcome } from '../../../missions/index.ts'
import { getDistance, hasLineOfSight } from '../../../navigation/index.ts'
import { resolveNecromancerKillReward } from '../../../spawning/index.ts'
import type {
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from '../../types.ts'
import {
  addNoise,
  consumeActionOrTypedFree,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../stateSync.ts'
import type { SoloCommandContext } from './context.ts'

export function handleCastEnchantment(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'cast_enchantment' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const inv = state.match.inventories[activeCharId]
  const handCopy = command.copyInstanceId
    ? inv.hands.find(i => i.instanceId === command.copyInstanceId)
    : inv.hands.find(i => i.definitionId === command.enchantmentId)

  const isFreeEnchant = canUseTypedFreeAction(getSurvivorFreeActions(activeChar), 'enchantment')
  if (!isFreeEnchant && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para conjurar encantamento.`,
    }
  }

  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const targetSurvivorId = command.targetSurvivorId ?? activeCharId
  const targetChar = state.match.characters[targetSurvivorId]
  const targetZoneId =
    command.targetZoneId ??
    (targetChar
      ? (state.match.navigation.entities[targetSurvivorId]?.zoneId ?? targetChar.zoneId)
      : actorZone)

  const distance = getDistance(state.match.navigation.graph, actorZone, targetZoneId) ?? 99
  const los =
    actorZone === targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, targetZoneId)

  const zombiesInTarget: CombatZoneEnemy[] = state.match.enemies
    .filter(e => e.health > 0 && e.zoneId === targetZoneId)
    .map(e => ({
      id: e.id,
      category: e.typeId as ZombieCategory,
    }))

  const castRes = castEnchantment({
    enchantmentId: command.enchantmentId,
    copyInstanceId: handCopy?.instanceId ?? command.copyInstanceId ?? `${command.enchantmentId}-missing`,
    casterSurvivorId: activeCharId,
    casterZoneId: actorZone,
    equippedInHand: Boolean(handCopy),
    hasLineOfSight: los,
    distance,
    castCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn,
    targetSurvivorId,
    targetSurvivorWounds: targetChar ? Math.max(0, targetChar.maxHealth - targetChar.health) : 0,
    targetZoneId,
    zombiesInTargetZone: zombiesInTarget,
    repulseDestinationZoneId: command.repulseDestinationZoneId,
    graph: state.match.navigation.graph,
    isFreeEnchantmentAction: isFreeEnchant,
  })

  if (!castRes.ok || !castRes.effect) {
    return {
      ok: false,
      state,
      errorCode: castRes.errorCode ?? 'ENCHANTMENT_FAILED',
      message: castRes.errorMessage ?? 'Não foi possível conjurar o encantamento.',
    }
  }

  const actionRes = consumeActionOrTypedFree(activeChar, 'enchantment', castRes.actionCost)
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: actionRes.survivor,
  }
  let nextEnemies = state.match.enemies
  let nextInvisible = state.invisibleSurvivorIds
  let nextSpeedBonus = state.speedBonusMovesByChar

  if (castRes.effect.type === 'HEALING') {
    const healedTarget = nextCharacters[castRes.effect.targetSurvivorId]
    if (healedTarget && healedTarget.health > 0) {
      nextCharacters[castRes.effect.targetSurvivorId] = {
        ...healedTarget,
        health: Math.min(healedTarget.maxHealth, healedTarget.health + castRes.effect.woundsHealed),
      }
    }
  } else if (castRes.effect.type === 'INVISIBILITY') {
    if (!nextInvisible.includes(castRes.effect.targetSurvivorId)) {
      nextInvisible = [...nextInvisible, castRes.effect.targetSurvivorId]
    }
  } else if (castRes.effect.type === 'REPULSE') {
    const pushedSet = new Set(castRes.effect.pushedZombieIds)
    const destZone = castRes.effect.toZoneId
    nextEnemies = state.match.enemies.map(e =>
      pushedSet.has(e.id) ? { ...e, zoneId: destZone } : e,
    )
  } else if (castRes.effect.type === 'SPEED') {
    const tId = castRes.effect.targetSurvivorId
    nextSpeedBonus = {
      ...nextSpeedBonus,
      [tId]: (nextSpeedBonus[tId] ?? 0) + castRes.effect.freeMoveActionsGranted,
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      castEnchantmentCopyIdsThisTurn: castRes.nextCastCopyIdsThisTurn,
      invisibleSurvivorIds: nextInvisible,
      speedBonusMovesByChar: nextSpeedBonus,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        characters: nextCharacters,
        enemies: nextEnemies,
      },
    },
    message: `${actorName} conjurou ${command.enchantmentId} (${castRes.actionCost === 0 ? 'ação gratuita' : '-1 ação'}).`,
  }
}

export function handleChooseNecromancerSpawnRemoval(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'choose_necromancer_spawn_removal' }>,
): SoloCommandResult {
  const killedNecroId = command.necromancerId ?? state.pendingNecromancerKillRewards[0]
  const rewardRes = resolveNecromancerKillReward(
    state.spawnTokens,
    command.tokenId,
    killedNecroId,
  )
  if (!rewardRes.ok) {
    return {
      ok: false,
      state,
      errorCode: rewardRes.errorCode ?? 'TOKEN_NOT_FOUND',
      message: `Não foi possível remover o Spawn Token "${command.tokenId}".`,
    }
  }

  const nextPending =
    killedNecroId !== undefined
      ? state.pendingNecromancerKillRewards.filter((_id, idx) =>
          idx === state.pendingNecromancerKillRewards.indexOf(killedNecroId) ? false : true,
        )
      : state.pendingNecromancerKillRewards.slice(1)

  const nextActiveSpawnZones = rewardRes.spawnTokens.filter(t => t.active).map(t => t.zoneId)
  let nextMission = syncMissionSurvivors(
    state.match.mission,
    state.match,
    rewardRes.spawnTokens,
  )
  const consRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'CONSOLIDATE_SPAWN_ZONES',
    spawnZones: nextActiveSpawnZones,
  })
  if (consRes.ok) nextMission = consRes.state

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
  }
}

export function handleChooseSkill(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'choose_skill' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const targetCharId = command.characterId ?? ctx.activeCharId
  const targetChar = state.match.characters[targetCharId]
  const targetDef = state.match.characterDefinitions[targetCharId]
  if (!targetChar) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_SURVIVOR',
      message: `Sobrevivente "${targetCharId}" não encontrado.`,
    }
  }

  const selectRes = selectTierSkill(
    targetChar,
    command.tier,
    command.skillId,
    targetDef?.skillTree,
  )
  if (!selectRes.ok) {
    return {
      ok: false,
      state,
      errorCode: selectRes.errorCode,
      message: selectRes.message,
    }
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [targetCharId]: selectRes.survivor,
  }

  return {
    ok: true,
    state: {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        characters: nextCharacters,
      },
    },
    message: `${targetDef?.name ?? targetCharId} escolheu a habilidade "${command.skillId}" no nível ${command.tier}.`,
  }
}

export function handleUseSkillAction(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'use_skill_action' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const res = resolveSpecialSkillAction(activeChar, command.request)
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? 'SKILL_ACTION_FAILED',
      message: res.message ?? 'Não foi possível usar a habilidade especial.',
    }
  }

  let updatedActor = res.survivor
  if (res.movedToZoneId) {
    updatedActor = { ...updatedActor, zoneId: res.movedToZoneId }
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: updatedActor,
  }

  if (res.allyGrantedBonusAction && nextCharacters[res.allyGrantedBonusAction]) {
    const ally = nextCharacters[res.allyGrantedBonusAction]
    nextCharacters[res.allyGrantedBonusAction] = {
      ...ally,
      bornLeaderBonusActions: (ally.bornLeaderBonusActions ?? 0) + 1,
    }
  }
  if (res.healedSurvivorId && res.healedWounds && nextCharacters[res.healedSurvivorId]) {
    const healed = nextCharacters[res.healedSurvivorId]
    nextCharacters[res.healedSurvivorId] = {
      ...healed,
      health: Math.min(healed.maxHealth, healed.health + res.healedWounds),
    }
  }

  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const nextNoise =
    res.makesNoise || res.loudZoneId
      ? addNoise(state.match.noiseByZone, res.loudZoneId ?? actorZone, 1)
      : (state.match.noiseByZone ?? {})

  let nextEnemies = state.match.enemies
  if (command.request.skillId === 'shove' && res.affectedZoneId) {
    nextEnemies = state.match.enemies.map(e =>
      e.health > 0 && e.zoneId === actorZone ? { ...e, zoneId: res.affectedZoneId! } : e,
    )
  }

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
    characters: nextCharacters,
    enemies: nextEnemies,
    noiseByZone: nextNoise,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)
  const skillMeta = getSkillMetadata(command.request.skillId)
  const skillLabel = skillMeta?.namePt ?? command.request.skillId

  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
    },
    message: res.movedToZoneId
      ? `${actorName} ativou ${skillLabel} e avançou para ${res.movedToZoneId}!`
      : `${actorName} ativou ${skillLabel}.`,
  }
}
