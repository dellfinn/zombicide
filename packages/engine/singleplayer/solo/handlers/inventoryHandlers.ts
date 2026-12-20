import {
  awardSurvivorXp,
  getSurvivorSearchModifiers,
  type CharacterState,
} from '../../../characters/index.ts'
import {
  discardEquipmentCard,
  drawEquipmentCard,
} from '../../../equipment/index.ts'
import {
  consumeFoodForXp,
  discardItemFree,
  equipItem,
  getFreeCapacity,
  reorganizeInventory,
  resolveSearchLoot,
  searchItem,
  tradeAndReorganize,
  unequipItem,
} from '../../../inventory/index.ts'
import { evaluateMissionOutcome } from '../../../missions/index.ts'
import { createTrackedSeededRandom } from '../../../persistence/index.ts'
import { resolveSpawn } from '../../../spawning/index.ts'
import type {
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from '../../types.ts'
import { canSurvivorSearch } from '../queries.ts'
import {
  consumeActionOrTypedFree,
  resolveDiscardXpBonus,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../stateSync.ts'
import { getBodyContextForCharacter, resolveItemDef } from '../weapons.ts'
import type { SoloCommandContext } from './context.ts'

export function handleSearch(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'search' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const actionCheck = consumeActionOrTypedFree(activeChar, 'search', 1)
  if (!actionCheck.ok) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes neste turno.`,
    }
  }

  const eligibility = canSurvivorSearch(state, activeCharId)
  if (!eligibility.allowed) {
    return {
      ok: false,
      state,
      errorCode: eligibility.code ?? 'SEARCH_NOT_ALLOWED',
      message: eligibility.reason ?? 'Não é possível buscar equipamentos aqui.',
    }
  }

  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const inv = state.match.inventories[activeCharId]
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const hasTorch = inv.hands.some(item => {
    const def = resolveItemDef(state, item.definitionId)
    return Boolean((def?.metadata as Record<string, unknown> | undefined)?.searchBonusCards)
  })
  const searchMods = getSurvivorSearchModifiers(activeChar)
  const drawsTarget = 1 + (hasTorch ? 1 : 0) + searchMods.extraCards

  let currentDeck = state.match.equipmentDeck
  let currentInv = inv
  let nextSpawning = state.match.spawning
  const nextEnemies = [...state.match.enemies]
  let pendingLoot: SoloMatchState['pendingSearchLoot'] = null
  const foundNames: string[] = []
  let ambushCount = 0

  for (let i = 0; i < drawsTarget; i++) {
    const freeSlots = getFreeCapacity(currentInv)
    if (freeSlots > 0) {
      const searchRes = searchItem(currentDeck, currentInv, {
        random: rng.next,
        preferSlot: command.preferSlot ?? 'backpack',
        reshuffleDiscardWhenEmpty: true,
      })
      if (!searchRes.ok || !searchRes.item) {
        if (i === 0) {
          return {
            ok: false,
            state,
            errorCode: searchRes.errorCode ?? 'DECK_EXHAUSTED',
            message: searchRes.errorMessage ?? 'Não foi possível buscar equipamentos nesta zona.',
          }
        }
        break
      }
      currentDeck = searchRes.deck
      currentInv = searchRes.inventory
      if (searchRes.ambush) {
        ambushCount += 1
        const walkerSpawn = resolveSpawn(nextSpawning, {
          typeId: 'walker',
          zoneId: actorZone,
          count: 1,
          exhaustionPolicy: 'partial_and_extra_activation',
        })
        if (walkerSpawn.ok) {
          nextSpawning = walkerSpawn.state
          for (const rec of walkerSpawn.spawnedEnemies) {
            nextEnemies.push({
              id: rec.id,
              typeId: rec.typeId,
              zoneId: rec.zoneId,
              health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
            })
          }
        }
        foundNames.push('Aaahh!! (1 Lerdo surgiu!)')
      } else {
        const itemDef = resolveItemDef(state, searchRes.item.definitionId)
        foundNames.push(itemDef?.name ?? searchRes.item.definitionId)
      }
    } else {
      const drawRes = drawEquipmentCard(currentDeck, {
        random: rng.next,
        reshuffleDiscardWhenEmpty: true,
      })
      if (!drawRes.ok) {
        if (i === 0) {
          return {
            ok: false,
            state,
            errorCode: 'DECK_EXHAUSTED',
            message: drawRes.errorMessage ?? 'Baralho de equipamentos esgotado.',
          }
        }
        break
      }
      currentDeck = drawRes.deck
      if (drawRes.ambush) {
        ambushCount += 1
        const walkerSpawn = resolveSpawn(nextSpawning, {
          typeId: 'walker',
          zoneId: actorZone,
          count: 1,
          exhaustionPolicy: 'partial_and_extra_activation',
        })
        if (walkerSpawn.ok) {
          nextSpawning = walkerSpawn.state
          for (const rec of walkerSpawn.spawnedEnemies) {
            nextEnemies.push({
              id: rec.id,
              typeId: rec.typeId,
              zoneId: rec.zoneId,
              health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
            })
          }
        }
        foundNames.push('Aaahh!! (1 Lerdo surgiu!)')
      } else if (command.discardCardId !== undefined) {
        const lootRes = resolveSearchLoot(
          currentInv,
          drawRes.card,
          command.discardCardId,
          {
            ...getBodyContextForCharacter(state, activeCharId),
            preferSlot: command.preferSlot ?? 'backpack',
          },
        )
        if (!lootRes.ok) {
          return {
            ok: false,
            state,
            errorCode: lootRes.errorCode ?? 'INVENTORY_FULL',
            message: lootRes.errorMessage ?? 'Não foi possível resolver o loot da busca.',
          }
        }
        currentInv = lootRes.inventory
        if (lootRes.discardedCard) {
          currentDeck = discardEquipmentCard(currentDeck, lootRes.discardedCard)
        }
        const itemDef = resolveItemDef(state, drawRes.card.definitionId)
        foundNames.push(itemDef?.name ?? drawRes.card.definitionId)
      } else {
        pendingLoot = {
          survivorId: activeCharId,
          drawnCard: drawRes.card,
          remainingDraws: drawsTarget - i - 1,
        }
        const itemDef = resolveItemDef(state, drawRes.card.definitionId)
        foundNames.push(`${itemDef?.name ?? drawRes.card.definitionId} (escolha descarte)`)
        break
      }
    }
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: actionCheck.survivor,
  }

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    pendingSearchLoot: pendingLoot,
    freeReorganizeAllowedForCharId: activeCharId,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: currentDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: currentInv,
      },
      characters: nextCharacters,
      spawning: nextSpawning,
      enemies: nextEnemies,
      searchedThisTurnByChar: {
        ...(state.match.searchedThisTurnByChar ?? {}),
        [activeCharId]: true,
      },
    },
    stats: {
      ...state.stats,
      searchesPerformed: state.stats.searchesPerformed + 1,
    },
  }

  const costLabel = actionCheck.usedFreeAction ? 'ação gratuita' : '-1 ação'
  return {
    ok: true,
    state: nextState,
    message: `${actorName} vasculhou o cômodo e encontrou ${foundNames.join(' e ')}${ambushCount > 0 ? ' [Emboscada!]' : ''} (${costLabel}).`,
  }
}

export function handleResolveSearchLoot(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'resolve_search_loot' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  const pending = state.pendingSearchLoot
  if (!pending || pending.survivorId !== activeCharId) {
    return {
      ok: false,
      state,
      errorCode: 'NO_PENDING_SEARCH_LOOT',
      message: 'Não há carta pendente de busca para resolver.',
    }
  }
  const lootRes = resolveSearchLoot(
    state.match.inventories[activeCharId],
    pending.drawnCard,
    command.discardCardId,
    {
      ...getBodyContextForCharacter(state, activeCharId),
      ...(command.preferSlot ? { preferSlot: command.preferSlot } : {}),
    },
  )
  if (!lootRes.ok) {
    return {
      ok: false,
      state,
      errorCode: lootRes.errorCode ?? 'INVENTORY_FULL',
      message: lootRes.errorMessage ?? 'Não foi possível resolver o descarte da busca.',
    }
  }
  let nextDeck = state.match.equipmentDeck
  let discardXp = 0
  if (lootRes.discardedCard) {
    nextDeck = discardEquipmentCard(nextDeck, lootRes.discardedCard)
    discardXp = resolveDiscardXpBonus(lootRes.discardedCard, nextDeck.definitions)
  }

  let nextCharacters = state.match.characters
  if (discardXp > 0) {
    const xpRes = awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree)
    nextCharacters = {
      ...state.match.characters,
      [activeCharId]: xpRes.survivor,
    }
  }

  const nextMatchBase = {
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
      [activeCharId]: lootRes.inventory,
    },
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  return {
    ok: true,
    state: {
      ...state,
      pendingSearchLoot: null,
      freeReorganizeAllowedForCharId: activeCharId,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + discardXp,
      },
    },
    message:
      discardXp > 0
        ? `${actorName} resolveu o equipamento encontrado na busca e ganhou +${discardXp} XP pelo descarte.`
        : `${actorName} resolveu o equipamento encontrado na busca.`,
  }
}

export function handleEquip(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'equip' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  const isFree = state.freeReorganizeAllowedForCharId === activeCharId
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para equipar.`,
    }
  }
  const res = equipItem(
    state.match.inventories[activeCharId],
    command.instanceId,
    command.targetSlot ?? 'hands',
    state.match.equipmentDeck.definitions,
    activeDef?.bodySlotEquipmentId
      ? { characterSpecialBodyItemId: activeDef.bodySlotEquipmentId }
      : undefined,
  )
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? 'INVALID_EQUIP',
      message: res.errorMessage ?? 'Não foi possível equipar o item.',
    }
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: isFree
        ? activeChar.actionsRemaining
        : Math.max(0, activeChar.actionsRemaining - 1),
    },
  }
  return {
    ok: true,
    state: {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        inventories: {
          ...state.match.inventories,
          [activeCharId]: res.inventory,
        },
        characters: nextCharacters,
      },
    },
    message: `${actorName} equipou um item (${isFree ? 'reorganização grátis' : '-1 ação'}).`,
  }
}

export function handleUnequip(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'unequip' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const isFree = state.freeReorganizeAllowedForCharId === activeCharId
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para guardar o item.`,
    }
  }
  const res = unequipItem(state.match.inventories[activeCharId], command.instanceId)
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? 'INVALID_UNEQUIP',
      message: res.errorMessage ?? 'Não foi possível desequipar o item.',
    }
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: isFree
        ? activeChar.actionsRemaining
        : Math.max(0, activeChar.actionsRemaining - 1),
    },
  }
  return {
    ok: true,
    state: {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        inventories: {
          ...state.match.inventories,
          [activeCharId]: res.inventory,
        },
        characters: nextCharacters,
      },
    },
    message: `${actorName} guardou o item na mochila (${isFree ? 'reorganização grátis' : '-1 ação'}).`,
  }
}

export function handleDiscard(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'discard' | 'discard_item' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  const res = discardItemFree(state.match.inventories[activeCharId], command.instanceId)
  if (!res.ok || !res.discardedCard) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? 'INVALID_DISCARD',
      message: res.errorMessage ?? 'Não foi possível descartar o item.',
    }
  }
  const nextDeck = discardEquipmentCard(state.match.equipmentDeck, res.discardedCard)
  const discardXp = resolveDiscardXpBonus(res.discardedCard, nextDeck.definitions)
  const discardedDef = nextDeck.definitions[res.discardedCard.definitionId]
  const discardedName = discardedDef?.name ?? res.discardedCard.definitionId

  let nextCharacters = state.match.characters
  if (discardXp > 0) {
    const xpRes = awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree)
    nextCharacters = {
      ...state.match.characters,
      [activeCharId]: xpRes.survivor,
    }
  }

  const nextMatchBase = {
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
      [activeCharId]: res.inventory,
    },
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  return {
    ok: true,
    state: {
      ...state,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + discardXp,
      },
    },
    message:
      discardXp > 0
        ? `${actorName} descartou ${discardedName} e ganhou +${discardXp} XP (gratuito).`
        : `${actorName} descartou um item (gratuito).`,
  }
}

export function handleReorganize(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'reorganize' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  const isFree =
    command.free === true || state.freeReorganizeAllowedForCharId === activeCharId
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para reorganizar o inventário.`,
    }
  }
  const reorgRes = reorganizeInventory(
    state.match.inventories[activeCharId],
    command.operations,
    {
      ...getBodyContextForCharacter(state, activeCharId),
      free: isFree,
      reason: isFree ? 'post_search' : 'action',
    },
  )
  if (!reorgRes.ok) {
    return {
      ok: false,
      state,
      errorCode: reorgRes.errorCode ?? 'INVALID_REORGANIZE',
      message: reorgRes.errorMessage ?? 'Não foi possível reorganizar o inventário.',
    }
  }

  let nextDeck = state.match.equipmentDeck
  let discardXp = 0
  for (const card of reorgRes.discardedCards) {
    nextDeck = discardEquipmentCard(nextDeck, card)
    discardXp += resolveDiscardXpBonus(card, nextDeck.definitions)
  }

  const charAfterReorg: CharacterState = {
    ...activeChar,
    actionsRemaining: isFree
      ? activeChar.actionsRemaining
      : Math.max(0, activeChar.actionsRemaining - 1),
  }
  const finalActorChar =
    discardXp > 0
      ? awardSurvivorXp(charAfterReorg, discardXp, activeDef?.skillTree).survivor
      : charAfterReorg

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: finalActorChar,
  }

  const nextMatchBase = {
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
      [activeCharId]: reorgRes.inventory,
    },
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: isFree ? state.freeReorganizeAllowedForCharId : null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + discardXp,
      },
    },
    message:
      discardXp > 0
        ? `${actorName} reorganizou o inventário (${isFree ? 'gratuito' : '-1 ação'}) e ganhou +${discardXp} XP pelo descarte.`
        : `${actorName} reorganizou o inventário (${isFree ? 'gratuito' : '-1 ação'}).`,
  }
}

export function handleTrade(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'trade' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para trocar equipamentos.`,
    }
  }
  const targetChar = state.match.characters[command.targetCharacterId]
  const targetInv = state.match.inventories[command.targetCharacterId]
  if (!targetChar || !targetInv || targetChar.health <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_TARGET',
      message: `Sobrevivente alvo "${command.targetCharacterId}" inválido ou eliminado.`,
    }
  }

  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const targetZone =
    state.match.navigation.entities[command.targetCharacterId]?.zoneId ?? targetChar.zoneId

  const tradeRes = tradeAndReorganize(
    state.match.inventories[activeCharId],
    targetInv,
    {
      giveToB: command.giveToTarget,
      giveToA: command.giveToActor,
      reorganizeA: command.reorganizeActor,
      reorganizeB: command.reorganizeTarget,
      requireSameZone: true,
      zoneIdA: actorZone,
      zoneIdB: targetZone,
      definitions: state.match.equipmentDeck.definitions,
      bodyContextA: getBodyContextForCharacter(state, activeCharId),
      bodyContextB: getBodyContextForCharacter(state, command.targetCharacterId),
    },
  )
  if (!tradeRes.ok) {
    return {
      ok: false,
      state,
      errorCode: tradeRes.errorCode ?? 'INVALID_TRADE',
      message: tradeRes.errorMessage ?? 'Não foi possível concluir a troca de equipamentos.',
    }
  }

  let nextDeck = state.match.equipmentDeck
  for (const card of tradeRes.discardedCards) {
    nextDeck = discardEquipmentCard(nextDeck, card)
  }
  const discardXpA = tradeRes.discardedCardsA.reduce(
    (sum, card) => sum + resolveDiscardXpBonus(card, nextDeck.definitions),
    0,
  )
  const discardXpB = tradeRes.discardedCardsB.reduce(
    (sum, card) => sum + resolveDiscardXpBonus(card, nextDeck.definitions),
    0,
  )
  const actorAfterTrade: CharacterState = {
    ...activeChar,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
  }
  const finalActor =
    discardXpA > 0
      ? awardSurvivorXp(actorAfterTrade, discardXpA, activeDef?.skillTree).survivor
      : actorAfterTrade
  const targetDef = state.match.characterDefinitions[command.targetCharacterId]
  const finalTarget =
    discardXpB > 0
      ? awardSurvivorXp(targetChar, discardXpB, targetDef?.skillTree).survivor
      : targetChar

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: finalActor,
    [command.targetCharacterId]: finalTarget,
  }

  const nextMatchBase = {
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
      [activeCharId]: tradeRes.invA,
      [command.targetCharacterId]: tradeRes.invB,
    },
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: activeCharId,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + discardXpA + discardXpB,
      },
    },
    message: `${actorName} trocou e reorganizou equipamentos com ${state.match.characterDefinitions[command.targetCharacterId]?.name ?? command.targetCharacterId} (-1 ação).`,
  }
}

export function handleConsumeFood(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'consume_food' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para consumir provisões.`,
    }
  }

  const foodRes = consumeFoodForXp(
    state.match.inventories[activeCharId],
    command.instanceId,
    state.match.equipmentDeck.definitions,
  )
  if (!foodRes.ok || !foodRes.discardedCard) {
    return {
      ok: false,
      state,
      errorCode: foodRes.errorCode ?? 'INVALID_ITEM',
      message: foodRes.errorMessage ?? 'Item não é uma provisão consumível.',
    }
  }

  const nextDeck = discardEquipmentCard(state.match.equipmentDeck, foodRes.discardedCard)
  const charAfterSpend: CharacterState = {
    ...activeChar,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
  }
  const xpRes = awardSurvivorXp(charAfterSpend, foodRes.xpGained, activeDef?.skillTree)

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: xpRes.survivor,
  }

  const nextMatchBase = {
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
      [activeCharId]: foodRes.inventory,
    },
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + foodRes.xpGained,
      },
    },
    message: `${actorName} consumiu provisão e ganhou +${foodRes.xpGained} XP (-1 ação).`,
  }
}
