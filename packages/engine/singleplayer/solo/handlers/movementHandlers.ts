import {
  awardSurvivorXp,
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  getSurvivorFreeActions,
  type CharacterState,
} from '../../../characters/index.ts'
import type { EnemyState } from '../../../enemies/index.ts'
import type { ItemInstance } from '../../../equipment/index.ts'
import {
  getFreeCapacity,
  resolveSearchLoot,
  type InventoryState,
} from '../../../inventory/index.ts'
import { applyMissionCommand, evaluateMissionOutcome } from '../../../missions/index.ts'
import {
  compareIds,
  moveEntity,
  openDoor,
  traceMultiZoneMove,
  type NavigationState,
  type ZoneId,
} from '../../../navigation/index.ts'
import { createTrackedSeededRandom } from '../../../persistence/index.ts'
import { rollDice } from '../../../random/index.ts'
import { resolveBuildingSpawn, resolveSpawn } from '../../../spawning/index.ts'
import type {
  SoloCommand,
  SoloCommandResult,
  SoloDoorAttemptSummary,
  SoloMatchState,
  SoloSpawnedEnemySummary,
} from '../../types.ts'
import { collectBuildingComponent, getMovementCostForZone } from '../queries.ts'
import {
  addNoise,
  highestDangerLevel,
  isSurvivorEscaped,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../stateSync.ts'
import { getBestDoorOpener, getBodyContextForCharacter } from '../weapons.ts'
import { createCommandContext, type SoloCommandContext } from './context.ts'
import { handleEndTurn } from './turnAndZombieHandlers.ts'

export function handleSelectActiveSurvivor(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'select_active_survivor' }>,
): SoloCommandResult {
  const targetParticipant = state.match.participants.find(
    p =>
      (command.playerId !== undefined && p.playerId === command.playerId) ||
      (command.characterId !== undefined && p.characterId === command.characterId),
  )
  if (!targetParticipant) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_SURVIVOR',
      message: 'Sobrevivente não encontrado na partida.',
    }
  }
  const targetChar = state.match.characters[targetParticipant.characterId]
  if (!targetChar || targetChar.health <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'SURVIVOR_DEAD',
      message: `${targetParticipant.displayName} já foi eliminado.`,
    }
  }
  if (isSurvivorEscaped(state.match.mission, targetParticipant.characterId)) {
    return {
      ok: false,
      state,
      errorCode: 'SURVIVOR_ESCAPED',
      message: `${targetParticipant.displayName} já escapou pela Exit Zone.`,
    }
  }
  if (state.activatedPlayerIdsThisRound.includes(targetParticipant.playerId)) {
    return {
      ok: false,
      state,
      errorCode: 'ALREADY_ACTIVATED',
      message: `${targetParticipant.displayName} já concluiu sua ativação nesta rodada.`,
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        activePlayerId: targetParticipant.playerId,
        navigation: syncNavigationEntities(
          state.match.navigation,
          state.match.characters,
          targetParticipant.playerId,
        ),
      },
    },
    message: `Ativação alternada para ${targetParticipant.displayName}.`,
  }
}

export function handleMove(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'move' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const originZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const moveCost = getMovementCostForZone(state, activeCharId, command.targetZoneId)

  const hasSpeedBonus = (state.speedBonusMovesByChar[activeCharId] ?? 0) > 0
  const hasPendingHitRun = (activeChar.pendingHitAndRunMoves ?? 0) > 0
  const hasTypedFreeMove = canUseTypedFreeAction(getSurvivorFreeActions(activeChar), 'move')

  if (activeChar.actionsRemaining < moveCost.apCost) {
    const reason =
      moveCost.zombiePenalty > 0
        ? `${actorName} precisa de ${moveCost.apCost} PA para sair desta zona (${moveCost.zombiePenalty} zumbi(s) bloqueando), mas possui apenas ${activeChar.actionsRemaining} PA.`
        : `${actorName} não tem ações restantes neste turno.`
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: reason,
    }
  }

  const syncedNav = syncNavigationEntities(
    state.match.navigation,
    state.match.characters,
    state.match.activePlayerId,
  )

  let finalZoneId = command.targetZoneId
  let stoppedByZombie = false
  let nextNavBase: NavigationState

  if (command.pathZoneIds && command.pathZoneIds.length > 0) {
    const zombieZones = new Set<ZoneId>(
      state.match.enemies.filter(e => e.health > 0).map(e => e.zoneId),
    )
    const trace = traceMultiZoneMove(
      syncedNav.graph,
      originZone,
      command.pathZoneIds,
      zombieZones,
    )
    if (trace.stepsTaken === 0) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_MOVE',
        message: 'Caminho multi-zona inválido ou bloqueado.',
      }
    }
    finalZoneId = trace.stoppedZoneId
    stoppedByZombie = trace.stoppedByZombie
    nextNavBase = syncedNav
  } else {
    const res = moveEntity(
      syncedNav,
      {
        commandId: `solo-move-${state.match.revision + 1}`,
        entityId: activeCharId,
        playerId: state.match.activePlayerId,
        targetZoneId: command.targetZoneId,
      },
      {
        defaultCost: moveCost.apCost,
      },
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_MOVE',
        message: res.errorMessage ?? 'Movimento inválido.',
      }
    }
    nextNavBase = res.state
  }

  const spent = Math.max(0, moveCost.apCost)
  let updatedChar: CharacterState = {
    ...activeChar,
    zoneId: finalZoneId,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - spent),
  }

  let nextSpeedBonus = state.speedBonusMovesByChar
  let nextFreeMoveUsed = state.match.freeMoveUsedByChar

  if (moveCost.usesFreeMove) {
    if (hasSpeedBonus) {
      nextSpeedBonus = {
        ...state.speedBonusMovesByChar,
        [activeCharId]: Math.max(0, (state.speedBonusMovesByChar[activeCharId] ?? 1) - 1),
      }
    } else if (hasPendingHitRun) {
      updatedChar = {
        ...updatedChar,
        pendingHitAndRunMoves: Math.max(0, (updatedChar.pendingHitAndRunMoves ?? 1) - 1),
      }
    } else if (hasTypedFreeMove) {
      const consumed = consumeTypedFreeAction(updatedChar, 'move')
      if (consumed.ok) {
        updatedChar = consumed.survivor
      }
      nextFreeMoveUsed = { ...(state.match.freeMoveUsedByChar ?? {}), [activeCharId]: true }
    } else {
      nextFreeMoveUsed = { ...(state.match.freeMoveUsedByChar ?? {}), [activeCharId]: true }
    }
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: updatedChar,
  }

  const nextNav = syncNavigationEntities(nextNavBase, nextCharacters, state.match.activePlayerId)
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: nextNav,
    characters: nextCharacters,
    freeMoveUsedByChar: nextFreeMoveUsed,
  }

  const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  const nextState: SoloMatchState = {
    ...state,
    speedBonusMovesByChar: nextSpeedBonus,
    freeReorganizeAllowedForCharId: null,
    match: {
      ...nextMatchBase,
      mission: outcome.state,
    },
  }

  const stopNote = stoppedByZombie ? ' (parou ao entrar em zona com zumbis)' : ''
  const suffix =
    outcome.state.status === 'victory'
      ? ` Vitória: ${outcome.state.outcomeReason ?? 'Missão concluída!'}`
      : ''
  const costLabel =
    moveCost.usesFreeMove && spent === 0 ? 'movimento gratuito' : `-${spent} ação`

  return {
    ok: true,
    state: nextState,
    message: `${actorName} moveu para ${finalZoneId}${stopNote} (${costLabel}).${suffix}`,
  }
}

export function handleOpenDoor(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'open_door' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes neste turno.`,
    }
  }

  const door = state.match.navigation.graph.doors[command.doorId]
  if (!door) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_DOOR',
      message: `Porta "${command.doorId}" não encontrada.`,
    }
  }
  if (door.state === 'open') {
    return {
      ok: false,
      state,
      errorCode: 'DOOR_ALREADY_OPEN',
      message: `A porta "${command.doorId}" já está aberta.`,
    }
  }

  const coloredDoorDef = (state.match.missionDefinition.coloredDoors ?? []).find(
    d => d.doorId === command.doorId,
  )
  const isColoredUnlocked =
    coloredDoorDef !== undefined &&
    (coloredDoorDef.unlockCondition.kind === 'always_openable' ||
      (state.match.mission.unlockedDoorIds ?? []).includes(command.doorId))

  if (door.state === 'locked' && !isColoredUnlocked) {
    return {
      ok: false,
      state,
      errorCode: 'DOOR_LOCKED',
      message: `A porta "${command.doorId}" está trancada até cumprir o objetivo correspondente da Quest.`,
    }
  }

  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  if (door.zones[0] !== actorZone && door.zones[1] !== actorZone) {
    return {
      ok: false,
      state,
      errorCode: 'NOT_ADJACENT',
      message: `${actorName} precisa estar adjacente à porta para abri-la.`,
    }
  }

  const inv = state.match.inventories[activeCharId]
  const opener = getBestDoorOpener(
    inv,
    state.match.equipmentDeck.definitions,
    activeDef?.bodySlotEquipmentId,
  )
  if (!opener) {
    return {
      ok: false,
      state,
      errorCode: 'NO_DOOR_OPENER',
      message: `${actorName} não possui equipamento nas mãos capaz de abrir portas (equipe uma arma corpo a corpo como Espada, Adaga, Machado ou Martelo).`,
    }
  }

  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  let rolls: readonly number[] = []
  let opened = true

  if (opener.mode === 'roll') {
    const accuracy = opener.accuracy ?? 4
    const rollRes = rollDice(Math.max(1, opener.dice), rng.next, { sides: 6, accuracy })
    rolls = rollRes.rolls
    opened = rollRes.hits > 0
  }

  const nextNoise = opener.noisy
    ? addNoise(state.match.noiseByZone, actorZone, 1)
    : (state.match.noiseByZone ?? {})

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  }

  if (!opened) {
    const syncedNav = syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    )
    const attempt: SoloDoorAttemptSummary = {
      attemptId: `solo-door-${state.match.revision + 1}`,
      actorId: activeCharId,
      actorName,
      doorId: command.doorId,
      itemId: opener.itemId,
      itemName: opener.itemName,
      mode: opener.mode,
      rolls,
      accuracy: opener.accuracy,
      opened: false,
      noisy: opener.noisy,
      noiseZoneId: opener.noisy ? actorZone : null,
      revealedZones: [],
      spawnedEnemies: [],
    }

    return {
      ok: true,
      state: {
        ...state,
        rngCallsConsumed: rng.checkpoint().callsConsumed,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncedNav,
          characters: nextCharacters,
          noiseByZone: nextNoise,
        },
        lastDoorAttempt: attempt,
      },
      doorAttempt: attempt,
      message: `${actorName} tentou arrombar a porta com ${opener.itemName} (dados: [${rolls.join(', ')}], precisava ${opener.accuracy}+) e falhou${opener.noisy ? ' — gerou barulho!' : ''} (-1 ação).`,
    }
  }

  const navForOpen: NavigationState =
    door.state === 'locked' && isColoredUnlocked
      ? {
          ...state.match.navigation,
          graph: {
            ...state.match.navigation.graph,
            doors: {
              ...state.match.navigation.graph.doors,
              [command.doorId]: { ...door, state: 'closed' },
            },
          },
        }
      : state.match.navigation

  const syncedBeforeOpen = syncNavigationEntities(
    navForOpen,
    state.match.characters,
    state.match.activePlayerId,
  )
  const openRes = openDoor(syncedBeforeOpen, {
    commandId: `solo-door-${state.match.revision + 1}`,
    entityId: activeCharId,
    playerId: state.match.activePlayerId,
    doorId: command.doorId,
  })

  if (!openRes.ok) {
    return {
      ok: false,
      state,
      errorCode: openRes.errorCode ?? 'INVALID_DOOR',
      message: openRes.errorMessage ?? 'Não foi possível abrir a porta.',
    }
  }

  const syncedAfterOpen = syncNavigationEntities(
    openRes.state,
    nextCharacters,
    state.match.activePlayerId,
  )

  let nextMission = state.match.mission
  if (coloredDoorDef) {
    const mRes = applyMissionCommand(
      state.match.missionDefinition,
      syncMissionSurvivors(nextMission, state.match, state.spawnTokens),
      { type: 'OPEN_COLORED_DOOR', survivorId: activeCharId, doorId: command.doorId },
    )
    if (mRes.ok) nextMission = mRes.state
  }

  const buildingZones = collectBuildingComponent(syncedAfterOpen.graph, [
    door.zones[0],
    door.zones[1],
  ])
  const prevRevealed = new Set(state.match.revealedZones ?? [])
  const newlyRevealed = buildingZones.filter(z => !prevRevealed.has(z))
  const nextRevealed = [...new Set([...prevRevealed, ...newlyRevealed])].sort(compareIds)

  let nextSpawning = state.match.spawning
  let nextZombieDeck = state.zombieDeck
  let nextSpawnTokens = state.spawnTokens
  let nextEnemies = state.match.enemies
  let spawnedInRooms: SoloSpawnedEnemySummary[] = []
  let skippedVaultZones: readonly ZoneId[] = []
  let drawnSpawnCardIds: readonly string[] = []

  if (newlyRevealed.length > 0) {
    const orderedRooms =
      command.roomOrder && command.roomOrder.length > 0
        ? [
            ...command.roomOrder.filter(z => newlyRevealed.includes(z)),
            ...newlyRevealed.filter(z => !command.roomOrder!.includes(z)),
          ]
        : newlyRevealed

    const topDanger = highestDangerLevel(Object.values(nextCharacters))
    const buildingSpawnRes = resolveBuildingSpawn(
      {
        spawnState: nextSpawning,
        deck: nextZombieDeck,
        spawnTokens: nextSpawnTokens,
      },
      orderedRooms,
      {
        dangerLevel: topDanger,
        random: rng.next,
        graph: syncedAfterOpen.graph,
      },
    )

    nextSpawning = buildingSpawnRes.spawnState
    nextZombieDeck = buildingSpawnRes.deck
    nextSpawnTokens = buildingSpawnRes.spawnTokens
    skippedVaultZones = buildingSpawnRes.skippedVaultZoneIds
    drawnSpawnCardIds = buildingSpawnRes.drawnCards.map(c => c.cardId)

    const addedEnemies: EnemyState[] = buildingSpawnRes.spawnedEnemies.map(rec => {
      const def = state.match.enemyDefinitions[rec.typeId]
      const necroToken =
        rec.typeId === 'necromancer'
          ? nextSpawnTokens.find(t => t.ownerNecromancerId === rec.id)
          : undefined
      return {
        id: rec.id,
        typeId: rec.typeId,
        zoneId: rec.zoneId,
        health: def?.maxHealth ?? 1,
        ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
        ...(necroToken ? { necromancerSpawnTokenId: necroToken.id } : {}),
      }
    })

    nextEnemies = [...nextEnemies, ...addedEnemies]
    spawnedInRooms = addedEnemies.map(e => ({ id: e.id, typeId: e.typeId, zoneId: e.zoneId }))
  }

  const attempt: SoloDoorAttemptSummary = {
    attemptId: `solo-door-${state.match.revision + 1}`,
    actorId: activeCharId,
    actorName,
    doorId: command.doorId,
    itemId: opener.itemId,
    itemName: opener.itemName,
    mode: opener.mode,
    rolls,
    accuracy: opener.accuracy,
    opened: true,
    noisy: opener.noisy,
    noiseZoneId: opener.noisy ? actorZone : null,
    revealedZones: newlyRevealed,
    skippedVaultZones,
    spawnedEnemies: spawnedInRooms,
    drawnSpawnCardIds,
  }

  const rollText = opener.mode === 'roll' ? ` (dados: [${rolls.join(', ')}])` : ' (automático)'
  const spawnText =
    spawnedInRooms.length > 0
      ? ` ${spawnedInRooms.length} zumbi(s) surgiram nos cômodos revelados!`
      : ''
  const noiseText = opener.noisy ? ' Barulho gerado.' : ''

  return {
    ok: true,
    state: {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      zombieDeck: nextZombieDeck,
      spawnTokens: nextSpawnTokens,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncedAfterOpen,
        mission: nextMission,
        characters: nextCharacters,
        noiseByZone: nextNoise,
        revealedZones: nextRevealed,
        spawning: nextSpawning,
        enemies: nextEnemies,
      },
      stats: {
        ...state.stats,
        doorsOpened: state.stats.doorsOpened + 1,
      },
      lastDoorAttempt: attempt,
    },
    doorAttempt: attempt,
    message: `${actorName} abriu a porta com ${opener.itemName}${rollText}.${noiseText}${spawnText} (-1 ação).`,
  }
}

export function handleMakeNoise(
  state: SoloMatchState,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para fazer barulho.`,
    }
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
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
        noiseByZone: addNoise(state.match.noiseByZone, actorZone, 1),
      },
    },
    message: `${actorName} fez barulho na zona ${actorZone} (-1 ação).`,
  }
}

export function handlePickupObjective(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'pickup_objective' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para coletar o objetivo.`,
    }
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const objectiveId =
    command.objectiveId ??
    Object.values(state.match.mission.objectiveTokens ?? {}).find(
      t => !t.taken && t.zoneId === actorZone,
    )?.id

  if (!objectiveId) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_OBJECTIVE',
      message: `Não há token de objetivo disponível na zona ${actorZone}.`,
    }
  }

  const prevToken = state.match.mission.objectiveTokens?.[objectiveId]
  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
  const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'TAKE_OBJECTIVE',
    survivorId: activeCharId,
    objectiveId,
  })
  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? 'INVALID_OBJECTIVE',
      message: missionRes.errorMessage ?? 'Não foi possível coletar o objetivo.',
    }
  }

  const takenEvent = missionRes.events.find(e => e.type === 'OBJECTIVE_TAKEN')
  const xpAwarded = takenEvent && takenEvent.type === 'OBJECTIVE_TAKEN' ? takenEvent.xpAwarded : 5
  const revealedColor =
    takenEvent && takenEvent.type === 'OBJECTIVE_TAKEN' ? takenEvent.color : prevToken?.color ?? 'red'

  const charAfterSpend: CharacterState = {
    ...activeChar,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
  }
  const xpRes = awardSurvivorXp(charAfterSpend, xpAwarded, activeDef?.skillTree)

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: xpRes.survivor,
  }

  const nextDoors = { ...state.match.navigation.graph.doors }
  const unlockedDoors: string[] = []
  for (const ev of missionRes.events) {
    if (ev.type === 'DOOR_UNLOCKED' && nextDoors[ev.doorId]?.state === 'locked') {
      nextDoors[ev.doorId] = { ...nextDoors[ev.doorId], state: 'closed' }
      unlockedDoors.push(ev.doorId)
    }
  }

  const activatedColors = new Set(missionRes.state.activatedSpawnColors ?? [])
  const nextSpawnTokens = state.spawnTokens.map(token =>
    token.kind === 'colored' && activatedColors.has(token.color as 'blue' | 'green')
      ? { ...token, active: true }
      : token,
  )
  const nextActiveSpawnZones = nextSpawnTokens.filter(t => t.active).map(t => t.zoneId)

  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  let nextSpawning = state.match.spawning
  let nextZombieDeck = state.zombieDeck
  let nextEnemies = [...state.match.enemies]
  let nextInventories: Readonly<Record<string, InventoryState>> = state.match.inventories
  let nextEquipmentDeck = state.match.equipmentDeck
  const triggerNotes: string[] = []
  const topDanger = highestDangerLevel(Object.values(nextCharacters))

  for (const ev of missionRes.events) {
    if (ev.type !== 'QUEST_RULE_TRIGGERED') continue
    const targetZone = ev.zoneId ?? actorZone

    if (ev.triggerKind === 'spawn_necromancer_or_abomination') {
      let spawned = resolveSpawn(nextSpawning, {
        typeId: 'necromancer',
        zoneId: targetZone,
        count: 1,
        exhaustionPolicy: 'cap_to_available',
      })
      if (!spawned.ok || spawned.spawnedEnemies.length === 0) {
        spawned = resolveSpawn(nextSpawning, {
          typeId: 'abomination',
          zoneId: targetZone,
          count: 1,
          exhaustionPolicy: 'cap_to_available',
        })
      }
      if (spawned.ok && spawned.spawnedEnemies.length > 0) {
        nextSpawning = spawned.state
        for (const rec of spawned.spawnedEnemies) {
          const def = state.match.enemyDefinitions[rec.typeId]
          nextEnemies.push({
            id: rec.id,
            typeId: rec.typeId,
            zoneId: rec.zoneId,
            health: def?.maxHealth ?? 1,
            ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
          })
          triggerNotes.push(`${def?.name ?? rec.typeId} surgiu em ${rec.zoneId}!`)
        }
      }
    } else if (ev.triggerKind === 'immediate_zombie_spawn') {
      const bRes = resolveBuildingSpawn(
        {
          spawnState: nextSpawning,
          deck: nextZombieDeck,
          spawnTokens: nextSpawnTokens,
        },
        [targetZone],
        {
          dangerLevel: topDanger,
          random: rng.next,
          graph: { ...state.match.navigation.graph, doors: nextDoors },
        },
      )
      nextSpawning = bRes.spawnState
      nextZombieDeck = bRes.deck
      for (const rec of bRes.spawnedEnemies) {
        const def = state.match.enemyDefinitions[rec.typeId]
        nextEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: def?.maxHealth ?? 1,
          ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
        })
      }
      if (bRes.spawnedEnemies.length > 0) {
        triggerNotes.push(`${bRes.spawnedEnemies.length} zumbi(s) surgiram em ${targetZone}!`)
      }
    } else if (ev.triggerKind === 'grant_free_dragon_bile') {
      const inv = nextInventories[activeCharId]
      if (inv && getFreeCapacity(inv) > 0) {
        const inDrawIdx = nextEquipmentDeck.drawPile.findIndex(c => c.definitionId === 'dragon-bile')
        const inDiscardIdx =
          inDrawIdx === -1
            ? nextEquipmentDeck.discardPile.findIndex(c => c.definitionId === 'dragon-bile')
            : -1
        if (inDrawIdx !== -1 || inDiscardIdx !== -1) {
          const card =
            inDrawIdx !== -1
              ? nextEquipmentDeck.drawPile[inDrawIdx]
              : nextEquipmentDeck.discardPile[inDiscardIdx]
          const nextDrawPile =
            inDrawIdx !== -1
              ? nextEquipmentDeck.drawPile.filter((_, i) => i !== inDrawIdx)
              : nextEquipmentDeck.drawPile
          const nextDiscardPile =
            inDiscardIdx !== -1
              ? nextEquipmentDeck.discardPile.filter((_, i) => i !== inDiscardIdx)
              : nextEquipmentDeck.discardPile
          const lootRes = resolveSearchLoot(inv, card, undefined, {
            ...getBodyContextForCharacter(state, activeCharId),
            preferSlot: 'backpack',
          })
          if (lootRes.ok) {
            nextEquipmentDeck = {
              ...nextEquipmentDeck,
              drawPile: nextDrawPile,
              discardPile: nextDiscardPile,
            }
            nextInventories = { ...nextInventories, [activeCharId]: lootRes.inventory }
            triggerNotes.push('Bile de Dragão obtida!')
          }
        }
      }
    }
  }

  const nextNav = syncNavigationEntities(
    {
      ...state.match.navigation,
      graph: { ...state.match.navigation.graph, doors: nextDoors },
    },
    nextCharacters,
    state.match.activePlayerId,
  )

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: nextNav,
    mission: missionRes.state,
    characters: nextCharacters,
    inventories: nextInventories,
    equipmentDeck: nextEquipmentDeck,
    spawning: nextSpawning,
    enemies: nextEnemies,
    spawnZones: nextActiveSpawnZones,
  }
  const reSyncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, nextSpawnTokens)
  const finalOutcome =
    reSyncedMission.status === 'in_progress'
      ? evaluateMissionOutcome(nextMatchBase.missionDefinition, reSyncedMission, false).state
      : reSyncedMission

  const colorLabel =
    revealedColor === 'blue' ? 'Azul' : revealedColor === 'green' ? 'Verde' : 'Vermelho'
  const details: string[] = [`+${xpAwarded} XP`, '-1 ação']
  if (unlockedDoors.length > 0) {
    details.push(`porta ${colorLabel.toLowerCase()} destrancada`)
  }
  if (missionRes.events.some(e => e.type === 'SPAWN_ZONE_ACTIVATED')) {
    details.push(`spawn ${colorLabel.toLowerCase()} ativado`)
  }
  const triggerSuffix = triggerNotes.length > 0 ? ` ${triggerNotes.join(' ')}` : ''
  const victorySuffix =
    finalOutcome.status === 'victory'
      ? ` Vitória: ${finalOutcome.outcomeReason ?? 'Missão concluída!'}`
      : ''

  return {
    ok: true,
    state: {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      zombieDeck: nextZombieDeck,
      spawnTokens: nextSpawnTokens,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: finalOutcome,
      },
      stats: {
        ...state.stats,
        totalXpEarned: state.stats.totalXpEarned + xpAwarded,
      },
    },
    message: `${actorName} coletou o objetivo (${colorLabel}) (${details.join(', ')}).${triggerSuffix}${victorySuffix}`,
  }
}

export function handlePickupVaultArtifact(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'pickup_vault_artifact' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para coletar artefato do cofre.`,
    }
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  const vaultState = command.vaultId
    ? state.match.mission.vaults?.[command.vaultId]
    : Object.values(state.match.mission.vaults ?? {}).find(v => v.zoneId === actorZone)

  if (!vaultState) {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_VAULT',
      message: `Não há Cofre (Vault) na zona ${actorZone}.`,
    }
  }

  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
  const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'TAKE_VAULT_ARTIFACT',
    survivorId: activeCharId,
    vaultId: vaultState.id,
    ...(command.artifactId ? { artifactId: command.artifactId } : {}),
  })
  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? 'NO_VAULT_ARTIFACTS',
      message: missionRes.errorMessage ?? 'Não foi possível coletar artefato do cofre.',
    }
  }

  const artifactEv = missionRes.events.find(e => e.type === 'VAULT_ARTIFACT_TAKEN')
  const artifactId =
    artifactEv && artifactEv.type === 'VAULT_ARTIFACT_TAKEN' ? artifactEv.artifactId : ''

  let nextInv = state.match.inventories[activeCharId]
  if (artifactId) {
    const instance: ItemInstance = {
      instanceId: `vault:${vaultState.id}:${artifactId}#${state.match.revision + 1}`,
      definitionId: artifactId,
    }
    const lootRes = resolveSearchLoot(nextInv, instance, undefined, {
      ...getBodyContextForCharacter(state, activeCharId),
      preferSlot: 'backpack',
    })
    if (lootRes.ok) {
      nextInv = lootRes.inventory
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
      freeReorganizeAllowedForCharId: activeCharId,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        mission: missionRes.state,
        inventories: {
          ...state.match.inventories,
          [activeCharId]: nextInv,
        },
        characters: nextCharacters,
      },
    },
    message: `${actorName} coletou o artefato de cofre ${artifactId} (-1 ação, não conta como Procura).`,
  }
}

export function handleEscapeExit(
  state: SoloMatchState,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para escapar.`,
    }
  }
  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
  const escRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'ESCAPE_SURVIVOR',
    survivorId: activeCharId,
  })
  if (!escRes.ok) {
    return {
      ok: false,
      state,
      errorCode: escRes.errorCode ?? 'ESCAPE_FAILED',
      message: escRes.errorMessage ?? 'Não foi possível escapar pela Exit Zone.',
    }
  }
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: 0,
    },
  }
  const escapedState: SoloMatchState = {
    ...state,
    freeReorganizeAllowedForCharId: null,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      mission: escRes.state,
      characters: nextCharacters,
    },
  }
  if (escRes.state.status !== 'in_progress') {
    return {
      ok: true,
      state: escapedState,
      message: `${actorName} escapou pela Exit Zone! Vitória: ${escRes.state.outcomeReason ?? 'Missão concluída!'}`,
    }
  }
  const endTurnRes = handleEndTurn(
    escapedState,
    { type: 'end_turn' },
    createCommandContext(escapedState),
  )
  if (endTurnRes.ok) {
    return {
      ok: true,
      state: endTurnRes.state,
      ...(endTurnRes.roundResolution ? { roundResolution: endTurnRes.roundResolution } : {}),
      message: `${actorName} escapou pela Exit Zone! ${endTurnRes.message}`,
    }
  }
  return {
    ok: true,
    state: escapedState,
    message: `${actorName} escapou pela Exit Zone!`,
  }
}

export function handleInteract(
  state: SoloMatchState,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx
  const currentZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
  if (!state.match.beaconZones.includes(currentZone)) {
    const untakenObjective = Object.values(state.match.mission.objectiveTokens ?? {}).find(
      t => !t.taken && t.zoneId === currentZone,
    )
    if (untakenObjective) {
      return handlePickupObjective(
        state,
        { type: 'pickup_objective', objectiveId: untakenObjective.id },
        ctx,
      )
    }
  }

  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_ACTIONS',
      message: `${actorName} não tem ações restantes para interagir.`,
    }
  }

  const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
  const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'LIGHT_BEACON',
    survivorId: activeCharId,
    zoneId: currentZone,
  })

  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? 'INTERACT_FAILED',
      message: missionRes.errorMessage ?? 'Não há interação disponível nesta zona.',
    }
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  }

  const nextState: SoloMatchState = {
    ...state,
    freeReorganizeAllowedForCharId: null,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      mission: missionRes.state,
      characters: nextCharacters,
    },
  }

  return {
    ok: true,
    state: nextState,
    message: `${actorName} acendeu o farol na zona ${currentZone}!`,
  }
}
