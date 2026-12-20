import {
  awardSurvivorXp,
  getSurvivorCombatModifiers,
  resolveAfterAttackHook,
  type CharacterState,
} from '../../../characters/index.ts'
import {
  placeDragonBileToken,
  reloadWeapons,
  resolveCombatAttack,
  resolveDragonFireIgnition,
  type AttackKind,
  type CombatZoneEnemy,
  type CombatZoneSurvivor,
  type ZombieCategory,
} from '../../../combat/index.ts'
import { discardEquipmentCard } from '../../../equipment/index.ts'
import { discardItemFree, type InventoryState } from '../../../inventory/index.ts'
import { applyMissionCommand, evaluateMissionOutcome } from '../../../missions/index.ts'
import {
  compareIds,
  getDistance,
  hasLineOfSight,
  type ZoneId,
} from '../../../navigation/index.ts'
import { createTrackedSeededRandom } from '../../../persistence/index.ts'
import { returnSpawnedEnemyToReserve } from '../../../spawning/index.ts'
import type {
  SoloCombatSummary,
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from '../../types.ts'
import {
  addNoise,
  consumeActionOrTypedFree,
  handleSurvivorDeaths,
  isSurvivorEscaped,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../stateSync.ts'
import {
  buildReloadableWeaponsList,
  findReachableAttackMode,
  getArmorAndShieldInfo,
  getEquippedWeaponEntries,
  type EquippedWeaponEntry,
} from '../weapons.ts'
import type { SoloCommandContext } from './context.ts'

export function handleReloadWeapon(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'reload_weapon' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const combatMods = getSurvivorCombatModifiers(activeChar, { actionType: 'ranged' })
  const apCost = combatMods.freeReload ? 0 : 1
  if (activeChar.actionsRemaining < apCost) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para recarregar.`,
    }
  }

  const reloadables = buildReloadableWeaponsList(state)
  const targetWeaponId =
    command.weaponInstanceId ??
    reloadables.find(w => w.ownerSurvivorId === activeCharId && w.unloaded)?.instanceId

  if (!targetWeaponId) {
    return {
      ok: false,
      state,
      errorCode: 'WEAPON_ALREADY_LOADED',
      message: `${actorName} não possui armas descarregadas para recarregar.`,
    }
  }

  const primaryTarget = reloadables.find(w => w.instanceId === targetWeaponId)
  const dualPartner =
    primaryTarget && primaryTarget.dual
      ? reloadables.find(
          w =>
            w.instanceId !== primaryTarget.instanceId &&
            w.ownerSurvivorId === activeCharId &&
            w.cardId === primaryTarget.cardId &&
            w.dual &&
            w.unloaded,
        )
      : undefined
  const targetIds = dualPartner
    ? [targetWeaponId, dualPartner.instanceId]
    : [targetWeaponId]

  const reloadRes = reloadWeapons(reloadables, targetIds)
  if (!reloadRes.ok) {
    return {
      ok: false,
      state,
      errorCode: reloadRes.errorCode ?? 'RELOAD_FAILED',
      message: reloadRes.errorMessage ?? 'Não foi possível recarregar a arma.',
    }
  }

  const reloadedSet = new Set(reloadRes.reloadedWeaponIds)
  const nextUnloaded = state.unloadedWeaponIds.filter(id => !reloadedSet.has(id))
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - apCost),
    },
  }

  return {
    ok: true,
    state: {
      ...state,
      unloadedWeaponIds: nextUnloaded,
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
      },
    },
    message: `${actorName} recarregou ${reloadRes.reloadedWeaponIds.length} arma(s) (${apCost === 0 ? 'gratuito' : '-1 ação'}).`,
  }
}

export function handleThrowDragonBile(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'throw_dragon_bile' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para lançar Bile de Dragão.`,
    }
  }
  const inv = state.match.inventories[activeCharId]
  const bileCard = inv.hands.find(i => i.definitionId === 'dragon-bile')
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99
  const los =
    actorZone === command.targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 })

  const placeRes = placeDragonBileToken(state.dragonBileTokens, command.targetZoneId, 4, {
    replaceTokenId: command.replaceTokenId,
    distance,
    hasLineOfSight: los,
    hasDragonBileInHand: Boolean(bileCard),
  })
  if (!placeRes.ok) {
    return {
      ok: false,
      state,
      errorCode: placeRes.errorCode ?? 'DRAGON_BILE_FAILED',
      message: placeRes.errorMessage ?? 'Não foi possível lançar Bile de Dragão.',
    }
  }

  let nextInv = inv
  let nextDeck = state.match.equipmentDeck
  if (bileCard) {
    const disc = discardItemFree(inv, bileCard.instanceId)
    if (disc.ok && disc.discardedCard) {
      nextInv = disc.inventory
      nextDeck = discardEquipmentCard(nextDeck, disc.discardedCard)
    }
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  }

  return {
    ok: true,
    state: {
      ...state,
      dragonBileTokens: placeRes.tokens,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        equipmentDeck: nextDeck,
        inventories: {
          ...state.match.inventories,
          [activeCharId]: nextInv,
        },
        characters: nextCharacters,
      },
    },
    message: `${actorName} lançou Bile de Dragão na zona ${command.targetZoneId} (silencioso, -1 ação).`,
  }
}

export function handleIgniteDragonFire(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'ignite_dragon_fire' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para acender Fogo de Dragão.`,
    }
  }
  const inv = state.match.inventories[activeCharId]
  const torchCard = inv.hands.find(i => i.definitionId === 'torch')
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99
  const los =
    actorZone === command.targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 })

  const zombiesInZone: CombatZoneEnemy[] = state.match.enemies
    .filter(e => e.health > 0 && e.zoneId === command.targetZoneId)
    .map(e => ({
      id: e.id,
      category: e.typeId as ZombieCategory,
      rewardXp: state.match.enemyDefinitions[e.typeId]?.rewardXp,
    }))

  const survivorsInZone: CombatZoneSurvivor[] = state.match.participants
    .filter(p => {
      const ch = state.match.characters[p.characterId]
      const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
      return ch.health > 0 && !isSurvivorEscaped(state.match.mission, p.characterId) && z === command.targetZoneId
    })
    .map(p => ({ id: p.characterId }))

  const fireRes = resolveDragonFireIgnition({
    targetZoneId: command.targetZoneId,
    dragonBileTokens: state.dragonBileTokens,
    zombiesInZone,
    survivorsInZone,
    throwerSurvivorId: activeCharId,
    distance,
    hasLineOfSight: los,
    hasTorchInHand: Boolean(torchCard),
  })

  if (!fireRes.ok) {
    return {
      ok: false,
      state,
      errorCode: fireRes.errorCode ?? 'DRAGON_FIRE_FAILED',
      message: fireRes.errorMessage ?? 'Não foi possível acender o Fogo de Dragão.',
    }
  }

  let nextInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
  let nextDeck = state.match.equipmentDeck
  if (torchCard) {
    const disc = discardItemFree(inv, torchCard.instanceId)
    if (disc.ok && disc.discardedCard) {
      nextInventories = { ...nextInventories, [activeCharId]: disc.inventory }
      nextDeck = discardEquipmentCard(nextDeck, disc.discardedCard)
    }
  }

  const killedZombieSet = new Set(fireRes.killedZombieIds)
  const killedSurvivorSet = new Set(fireRes.killedSurvivorIds)
  let nextSpawning = state.match.spawning
  const nextPendingNecro = [...state.pendingNecromancerKillRewards]

  for (const enemy of state.match.enemies) {
    if (killedZombieSet.has(enemy.id)) {
      nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, enemy.id)
      if (enemy.typeId === 'necromancer') {
        nextPendingNecro.push(enemy.id)
      }
    }
  }
  const nextEnemies = state.match.enemies.filter(e => !killedZombieSet.has(e.id))

  const nextCharacters: Record<string, CharacterState> = { ...state.match.characters }
  for (const deadId of killedSurvivorSet) {
    if (nextCharacters[deadId]) {
      nextCharacters[deadId] = { ...nextCharacters[deadId], health: 0 }
    }
  }

  const throwerAfter = nextCharacters[activeCharId]
  if (throwerAfter.health > 0) {
    const spentChar: CharacterState = {
      ...throwerAfter,
      actionsRemaining: Math.max(0, throwerAfter.actionsRemaining - 1),
    }
    nextCharacters[activeCharId] = awardSurvivorXp(
      spentChar,
      fireRes.xpGained,
      activeDef?.skillTree,
    ).survivor
  } else {
    nextCharacters[activeCharId] = {
      ...throwerAfter,
      xp: throwerAfter.xp + fireRes.xpGained,
      actionsRemaining: 0,
    }
  }

  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: nextInventories,
    equipmentDeck: nextDeck,
  })

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
    equipmentDeck: deaths.equipmentDeck,
    inventories: deaths.inventories,
    characters: nextCharacters,
    spawning: nextSpawning,
    enemies: nextEnemies,
  }
  let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  for (const enemy of state.match.enemies) {
    if (killedZombieSet.has(enemy.id)) {
      const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
        type: 'RECORD_ENEMY_KILL',
        survivorId: activeCharId,
        enemyType: enemy.typeId as 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer',
        xpGained: 0,
      })
      if (kRes.ok) nextMission = kRes.state
    }
  }
  const dfMissionRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'TRIGGER_DRAGON_FIRE',
    survivorId: activeCharId,
    zoneId: command.targetZoneId,
  })
  if (dfMissionRes.ok) nextMission = dfMissionRes.state
  const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

  return {
    ok: true,
    state: {
      ...state,
      dragonBileTokens: fireRes.remainingTokens,
      pendingNecromancerKillRewards: nextPendingNecro,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        enemiesEliminated: state.stats.enemiesEliminated + fireRes.killedZombieIds.length,
        totalXpEarned: state.stats.totalXpEarned + fireRes.xpGained,
      },
    },
    message: `${actorName} acendeu Fogo de Dragão na zona ${command.targetZoneId}: ${fireRes.killedZombieIds.length} zumbi(s) incinerado(s), +${fireRes.xpGained} XP (silencioso, -1 ação).`,
  }
}

export function handleAttack(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'attack' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  const livingEnemies = state.match.enemies.filter(e => e.health > 0)
  if (livingEnemies.length === 0) {
    return {
      ok: false,
      state,
      errorCode: 'TARGET_NOT_FOUND',
      message: 'Não há inimigos vivos no tabuleiro para atacar.',
    }
  }

  const inv = state.match.inventories[activeCharId]
  const equippedWeaponPairs = getEquippedWeaponEntries(state, activeCharId)

  if (equippedWeaponPairs.length === 0) {
    return {
      ok: false,
      state,
      errorCode: 'NO_WEAPON_EQUIPPED',
      message: `${actorName} precisa ter uma arma ou feitiço de combate equipado nas mãos para atacar.`,
    }
  }

  const attackerZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId

  let targetEnemy = command.targetEnemyId
    ? livingEnemies.find(e => e.id === command.targetEnemyId)
    : undefined
  let targetZoneId: ZoneId | undefined = command.targetZoneId ?? targetEnemy?.zoneId

  let primaryEntry: EquippedWeaponEntry | undefined
  let resolvedMode: AttackKind | undefined = command.attackMode

  if (command.weaponId) {
    primaryEntry = equippedWeaponPairs.find(
      w => w.profile.id === command.weaponId || w.instance.instanceId === command.weaponId,
    )
    if (!primaryEntry) {
      return {
        ok: false,
        state,
        errorCode: 'NO_WEAPON_EQUIPPED',
        message: `Arma "${command.weaponId}" não está equipada nas mãos.`,
      }
    }
    if (targetZoneId && !resolvedMode) {
      const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
      if (d !== null && Number.isFinite(d)) {
        resolvedMode =
          findReachableAttackMode(state, activeChar, primaryEntry, attackerZone, targetZoneId, d) ??
          undefined
      }
    }
  } else if (targetZoneId) {
    const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
    if (d !== null && Number.isFinite(d)) {
      for (const entry of equippedWeaponPairs) {
        const mode = findReachableAttackMode(
          state,
          activeChar,
          entry,
          attackerZone,
          targetZoneId,
          d,
          command.attackMode,
        )
        if (mode) {
          primaryEntry = entry
          resolvedMode = mode
          break
        }
      }
    }
    primaryEntry = primaryEntry ?? equippedWeaponPairs[0]
  } else {
    for (const entry of equippedWeaponPairs) {
      for (const enemy of livingEnemies) {
        const d = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId)
        if (d === null || !Number.isFinite(d)) continue
        const mode = findReachableAttackMode(
          state,
          activeChar,
          entry,
          attackerZone,
          enemy.zoneId,
          d,
          command.attackMode,
        )
        if (mode) {
          primaryEntry = entry
          resolvedMode = mode
          targetEnemy = enemy
          targetZoneId = enemy.zoneId
          break
        }
      }
      if (primaryEntry) break
    }
    primaryEntry = primaryEntry ?? equippedWeaponPairs[0]
  }

  const chosenWeapon = primaryEntry.profile
  const effectiveMode: AttackKind = resolvedMode ?? chosenWeapon.kind
  const activeModeProfile = chosenWeapon.profiles?.[effectiveMode]

  const actionCheck = consumeActionOrTypedFree(activeChar, effectiveMode, 1)
  if (!actionCheck.ok) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para atacar.`,
    }
  }

  if (!targetZoneId) {
    const minR = activeModeProfile?.minRange ?? chosenWeapon.minRange
    const maxR = activeModeProfile?.maxRange ?? chosenWeapon.maxRange
    const reqLoS = activeModeProfile?.requiresLineOfSight ?? chosenWeapon.requiresLineOfSight
    targetEnemy =
      livingEnemies.find(e => {
        const d = getDistance(state.match.navigation.graph, attackerZone, e.zoneId)
        if (d === null || d < minR || d > maxR) return false
        if (reqLoS && d > 0) {
          return hasLineOfSight(state.match.navigation.graph, attackerZone, e.zoneId, {
            maxRange: maxR,
          })
        }
        return true
      }) ?? livingEnemies[0]
    targetZoneId = targetEnemy?.zoneId
  }

  if (!targetZoneId) {
    return {
      ok: false,
      state,
      errorCode: 'TARGET_NOT_FOUND',
      message: 'Alvo selecionado não encontrado.',
    }
  }

  const enemiesInTargetZone = livingEnemies.filter(e => e.zoneId === targetZoneId)
  if (enemiesInTargetZone.length === 0) {
    return {
      ok: false,
      state,
      errorCode: 'TARGET_NOT_FOUND',
      message: `Não há inimigos vivos na zona ${targetZoneId}.`,
    }
  }

  const secondaryEntry = command.secondaryWeaponId
    ? equippedWeaponPairs.find(
        w =>
          w.instance.instanceId !== primaryEntry.instance.instanceId &&
          (w.profile.id === command.secondaryWeaponId ||
            w.instance.instanceId === command.secondaryWeaponId),
      )
    : equippedWeaponPairs.find(
        w =>
          w.instance.instanceId !== primaryEntry.instance.instanceId &&
          ((chosenWeapon.dual && w.profile.id === chosenWeapon.id) ||
            (effectiveMode === 'melee' && w.profile.id === 'dagger')),
      )

  const distance = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
  const combatMods = getSurvivorCombatModifiers(activeChar, {
    actionType: effectiveMode,
    isDual: Boolean(secondaryEntry && secondaryEntry.profile.id === chosenWeapon.id && chosenWeapon.dual),
    range: distance ?? 0,
    baseDice: activeModeProfile?.dice ?? chosenWeapon.dice,
    baseDamage: activeModeProfile?.damage ?? chosenWeapon.damage,
    baseMinRange: activeModeProfile?.minRange ?? chosenWeapon.minRange,
    baseMaxRange: activeModeProfile?.maxRange ?? chosenWeapon.maxRange,
    targetZoneZombieCount: enemiesInTargetZone.length,
  })

  const effectiveMaxRange =
    (activeModeProfile?.maxRange ?? chosenWeapon.maxRange) + combatMods.maxRangeBonus
  const los =
    attackerZone === targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, attackerZone, targetZoneId, {
      maxRange: effectiveMaxRange,
    })

  const ammoCategory = chosenWeapon.ammoCategory
  const ammoRerollAvailable =
    (ammoCategory === 'arrows' && inv.backpack.some(i => i.definitionId === 'plenty-of-arrows')) ||
    (ammoCategory === 'bolts' && inv.backpack.some(i => i.definitionId === 'plenty-of-bolts'))

  const unloadedSet = new Set(state.unloadedWeaponIds)
  const primaryUnloaded = unloadedSet.has(primaryEntry.instance.instanceId)
  const secondaryUnloaded = secondaryEntry
    ? unloadedSet.has(secondaryEntry.instance.instanceId)
    : false

  const survivorsInTargetZone: CombatZoneSurvivor[] = state.match.participants
    .filter(p => p.characterId !== activeCharId)
    .filter(p => {
      const ch = state.match.characters[p.characterId]
      const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
      return ch.health > 0 && !isSurvivorEscaped(state.match.mission, p.characterId) && z === targetZoneId
    })
    .sort((a, b) => compareIds(a.characterId, b.characterId))
    .map(p => {
      const ch = state.match.characters[p.characterId]
      const armorInfo = getArmorAndShieldInfo(
        state.match.inventories[p.characterId],
        state.match.equipmentDeck.definitions,
        ch,
      )
      return {
        id: p.characterId,
        armorTarget: armorInfo.armorTarget,
        shieldTarget: armorInfo.shieldTarget,
        hasShield: armorInfo.hasShield,
        ironHideBonus: armorInfo.ironHideBonus,
        armorSaveMode: command.armorSaveModeBySurvivor?.[p.characterId],
      }
    })

  const zoneEnemiesInput: CombatZoneEnemy[] = enemiesInTargetZone.map(e => {
    const def = state.match.enemyDefinitions[e.typeId]
    return {
      id: e.id,
      category: e.typeId as ZombieCategory,
      minDamageToKill: def?.minDamageToKill ?? def?.armor ?? 1,
      rewardXp: def?.rewardXp ?? (e.typeId === 'abomination' ? 5 : 1),
    }
  })

  const preferredTargetIds =
    command.preferredTargetIds ??
    (targetEnemy && effectiveMode === 'melee' ? [targetEnemy.id] : undefined)

  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const combatRes = resolveCombatAttack({
    attackerId: activeCharId,
    attackerZoneId: attackerZone,
    targetZoneId,
    enemiesInZone: zoneEnemiesInput,
    survivorsInZone: combatMods.ignoreFriendlyFire ? [] : survivorsInTargetZone,
    weapon: {
      ...chosenWeapon,
      maxRange: effectiveMaxRange,
      ...(combatMods.allowRangeZeroOverride ? { minRange: 0 } : {}),
    },
    ...(secondaryEntry ? { secondaryWeapon: secondaryEntry.profile } : {}),
    attackMode: effectiveMode,
    distance: distance ?? 999,
    hasLineOfSight: los,
    preferredTargetIds,
    fattyAbominationTieBreak: command.fattyAbominationTieBreak,
    friendlyFireTargetOrder: command.friendlyFireTargetOrder,
    ammoRerollAvailable,
    weaponUnloaded: primaryUnloaded,
    secondaryWeaponUnloaded: secondaryUnloaded,
    diceBonus: combatMods.extraDice,
    accuracyModifier: combatMods.diceRollBonus,
    damageBonus: combatMods.damageBonus,
    resolveFriendlyFireArmorSaves: true,
    rng: rng.next,
  })

  if (!combatRes.ok) {
    return {
      ok: false,
      state,
      errorCode: combatRes.errorCode ?? 'ATTACK_FAILED',
      message: combatRes.errorMessage ?? 'Ataque inválido.',
    }
  }

  const eliminatedIds = new Set(combatRes.killedEnemyIds)
  const eliminatedEnemies = combatRes.killedEnemyIds.map(id => {
    const e = state.match.enemies.find(item => item.id === id)
    const def = e ? state.match.enemyDefinitions[e.typeId] : undefined
    return { id, name: def?.name ?? e?.typeId ?? id }
  })

  let nextSpawning = state.match.spawning
  const nextPendingNecro = [...state.pendingNecromancerKillRewards]
  for (const id of combatRes.killedEnemyIds) {
    const e = state.match.enemies.find(item => item.id === id)
    nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, id)
    if (e?.typeId === 'necromancer') {
      nextPendingNecro.push(id)
    }
  }
  const nextEnemies = state.match.enemies.filter(e => !eliminatedIds.has(e.id))

  const nextCharacters: Record<string, CharacterState> = { ...state.match.characters }
  let friendlyFireHits = 0
  for (const ff of combatRes.friendlyFire) {
    friendlyFireHits += ff.wounds
    const victim = nextCharacters[ff.survivorId]
    if (victim && victim.health > 0 && ff.wounds > 0) {
      nextCharacters[ff.survivorId] = {
        ...victim,
        health: Math.max(0, victim.health - ff.wounds),
      }
    }
  }

  const xpAwardRes = awardSurvivorXp(actionCheck.survivor, combatRes.xpGained, activeDef?.skillTree)
  const afterHook = resolveAfterAttackHook(xpAwardRes.survivor, {
    actionType: combatRes.attackKind,
    zombiesKilled: combatRes.killedEnemyIds.length,
    killedLastZombieInZone:
      combatRes.killedEnemyIds.length > 0 && combatRes.survivingEnemyIds.length === 0,
    hitsScored: combatRes.totalHits,
  })
  nextCharacters[activeCharId] = afterHook.survivor

  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: state.match.inventories,
    equipmentDeck: state.match.equipmentDeck,
  })

  const nextUnloaded = combatMods.freeReload
    ? state.unloadedWeaponIds
    : [...new Set([...state.unloadedWeaponIds, ...combatRes.unloadedWeaponIds])]

  const nextNoise = combatRes.noiseGenerated
    ? addNoise(state.match.noiseByZone, attackerZone, 1)
    : (state.match.noiseByZone ?? {})

  const primaryTargetEnemy =
    state.match.enemies.find(e => e.id === combatRes.hitsApplied[0]?.enemyId) ??
    targetEnemy ??
    enemiesInTargetZone[0]
  const primaryTargetDef = state.match.enemyDefinitions[primaryTargetEnemy.typeId]
  const primaryTargetName = primaryTargetDef?.name ?? primaryTargetEnemy.typeId
  const armorBlocked = combatRes.hitsApplied.some(h => h.wasted)
  const totalDamage = combatRes.hitsApplied.reduce((s, h) => s + (h.wasted ? 0 : h.damageDealt), 0)

  const combatSummary: SoloCombatSummary = {
    attackId: `solo-atk-${state.match.revision + 1}`,
    attackerId: activeCharId,
    attackerName: actorName,
    weaponId: chosenWeapon.id,
    weaponName: combatRes.isDualAttack ? `${chosenWeapon.name} (Dupla)` : chosenWeapon.name,
    attackKind: combatRes.attackKind,
    targetZoneId,
    targetEnemyId: primaryTargetEnemy.id,
    targetName: primaryTargetName,
    rolls: combatRes.ammoRerollUsed ? combatRes.ammoRerollRolls : combatRes.initialRolls,
    accuracy: Math.max(
      2,
      (activeModeProfile?.accuracy ?? chosenWeapon.accuracy) - combatMods.diceRollBonus,
    ),
    hits: combatRes.totalHits,
    totalDamage,
    enemyDefeated: combatRes.killedEnemyIds.length > 0,
    xpGained: combatRes.xpGained,
    eliminatedEnemies,
    armorBlocked,
    friendlyFireHits,
    ammoRerollUsed: combatRes.ammoRerollUsed,
    isDualAttack: combatRes.isDualAttack,
    unloadedWeaponIds: combatRes.unloadedWeaponIds,
    noisy: combatRes.noiseGenerated,
    noiseZoneId: combatRes.noiseGenerated ? attackerZone : null,
  }

  const nextNav = syncNavigationEntities(
    state.match.navigation,
    nextCharacters,
    state.match.activePlayerId,
  )

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: nextNav,
    equipmentDeck: deaths.equipmentDeck,
    inventories: deaths.inventories,
    spawning: nextSpawning,
    enemies: nextEnemies,
    characters: nextCharacters,
    noiseByZone: nextNoise,
  }

  let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  for (const id of combatRes.killedEnemyIds) {
    const e = state.match.enemies.find(item => item.id === id)
    if (e) {
      const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
        type: 'RECORD_ENEMY_KILL',
        survivorId: activeCharId,
        enemyType: e.typeId as 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer',
        xpGained: 0,
      })
      if (kRes.ok) nextMission = kRes.state
    }
  }
  const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    unloadedWeaponIds: nextUnloaded,
    pendingNecromancerKillRewards: nextPendingNecro,
    freeReorganizeAllowedForCharId: null,
    match: {
      ...nextMatchBase,
      mission: outcome.state,
    },
    stats: {
      ...state.stats,
      enemiesEliminated: state.stats.enemiesEliminated + combatRes.killedEnemyIds.length,
      totalXpEarned: state.stats.totalXpEarned + combatRes.xpGained,
    },
    lastCombat: combatSummary,
  }

  const elimText =
    eliminatedEnemies.length > 0
      ? ` (${eliminatedEnemies.length} eliminado(s), +${combatRes.xpGained} XP!)`
      : armorBlocked
        ? ' (dano insuficiente contra armadura!)'
        : ''
  const ffText =
    friendlyFireHits > 0 ? ` Fogo amigo: ${friendlyFireHits} ferimento(s) em aliado!` : ''
  const noiseText = combatRes.noiseGenerated ? ' [Barulho]' : ''

  return {
    ok: true,
    state: nextState,
    combat: combatSummary,
    message: `${actorName} atacou ${primaryTargetName} com ${combatSummary.weaponName}: [${combatSummary.rolls.join(', ')}] → ${combatSummary.hits} acerto(s)${elimText}${ffText}${noiseText}`,
  }
}
