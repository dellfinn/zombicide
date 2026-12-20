import {
  recordLightLost,
  startSurvivorTurn,
  type CharacterState,
} from '../../../characters/index.ts'
import {
  reloadAllWeaponsEndPhase,
  resolveArmorSave,
} from '../../../combat/index.ts'
import { resolveZombiesPhase, type EnemyState } from '../../../enemies/index.ts'
import type { InventoryState } from '../../../inventory/index.ts'
import { applyMissionCommand, evaluateMissionOutcome } from '../../../missions/index.ts'
import type { ZoneId } from '../../../navigation/index.ts'
import { createTrackedSeededRandom } from '../../../persistence/index.ts'
import {
  resolveSpawnStep,
  type BoardSpawnToken,
  type SpawnState,
} from '../../../spawning/index.ts'
import type {
  SoloCommand,
  SoloCommandResult,
  SoloEnemyAttackRecord,
  SoloEnemyMoveRecord,
  SoloMatchState,
  SoloRoundResolution,
  SoloSpawnedEnemySummary,
} from '../../types.ts'
import {
  handleSurvivorDeaths,
  highestDangerLevel,
  isSurvivorEscaped,
  mergePhaseSpawnTokensBack,
  syncMissionSurvivors,
  syncNavigationEntities,
  syncSpawnStateFromPhase,
  toPhaseSpawnTokens,
} from '../stateSync.ts'
import { buildReloadableWeaponsList, getArmorAndShieldInfo } from '../weapons.ts'
import type { SoloCommandContext } from './context.ts'

export function handleEndTurn(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: 'end_turn' }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { actorName } = ctx
  const livingTurnOrder = state.match.turnOrder.filter(playerId => {
    const p = state.match.participants.find(item => item.playerId === playerId)
    return p
      ? state.match.characters[p.characterId].health > 0 &&
          !isSurvivorEscaped(state.match.mission, p.characterId)
      : false
  })

  if (livingTurnOrder.length === 0) {
    const defeatedMission = evaluateMissionOutcome(
      state.match.missionDefinition,
      syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
      true,
    )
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
      message: 'Todos os sobreviventes foram derrotados.',
    }
  }

  const nextActivatedThisRound = [
    ...new Set([...state.activatedPlayerIdsThisRound, state.match.activePlayerId]),
  ]
  const remainingUnactivated = livingTurnOrder.filter(
    pid => !nextActivatedThisRound.includes(pid),
  )

  if (remainingUnactivated.length > 0) {
    const currentPos = livingTurnOrder.indexOf(state.match.activePlayerId)
    let nextPlayerId = remainingUnactivated[0]
    if (currentPos !== -1) {
      for (let offset = 1; offset <= livingTurnOrder.length; offset++) {
        const candidate = livingTurnOrder[(currentPos + offset) % livingTurnOrder.length]
        if (remainingUnactivated.includes(candidate)) {
          nextPlayerId = candidate
          break
        }
      }
    }
    const nextParticipant = state.match.participants.find(p => p.playerId === nextPlayerId)!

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
      message: `Turno de ${actorName} encerrado. Próximo sobrevivente: ${nextParticipant.displayName}.`,
    }
  }

  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  let workingInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
  let workingDeck = state.match.equipmentDeck
  let workingSpawning = state.match.spawning
  let workingZombieDeck = state.zombieDeck
  let workingSpawnTokens: readonly BoardSpawnToken[] = state.spawnTokens
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const enemyMoves: SoloEnemyMoveRecord[] = []
  const extinguishedLights: ZoneId[] = []
  const escapedNecromancerIds: string[] = []
  let totalSplits = 0
  let totalActivatedCount = 0
  let necromancerDefeatTriggered = false

  const buildSurvivorTargets = () =>
    Object.fromEntries(
      state.match.participants
        .filter(p => !isSurvivorEscaped(state.match.mission, p.characterId))
        .map(p => {
        const ch = workingCharacters[p.characterId]
        return [
          p.characterId,
          {
            id: p.characterId,
            zoneId:
              state.match.navigation.entities[p.characterId]?.zoneId ??
              ch.zoneId ??
              state.match.missionDefinition.startZoneId,
            health: ch.health,
            invisible:
              state.invisibleSurvivorIds.includes(p.characterId) || Boolean(ch.rottenActive),
          },
        ]
      }),
    )

  const buildReserveByType = (sp: SpawnState): Readonly<Record<string, number>> =>
    Object.fromEntries(Object.entries(sp.pools).map(([k, v]) => [k, v.available]))

  const applyPhaseAttacks = (attacks: ReturnType<typeof resolveZombiesPhase>['attacks']) => {
    for (const atk of attacks) {
      const targetChar = workingCharacters[atk.targetSurvivorId]
      if (!targetChar || targetChar.health <= 0) continue

      const armorInfo = getArmorAndShieldInfo(
        workingInventories[atk.targetSurvivorId],
        workingDeck.definitions,
        targetChar,
      )
      const saveRes = resolveArmorSave({
        wounds: atk.damage,
        armorTarget: armorInfo.armorTarget,
        shieldTarget: armorInfo.shieldTarget,
        hasShield: armorInfo.hasShield,
        mode: command.armorSaveModeBySurvivor?.[atk.targetSurvivorId],
        ignoresArmor: atk.ignoresArmor,
        ironHideBonus: armorInfo.ironHideBonus,
        rng: rng.next,
      })

      const prevCharactersSnapshot = { ...workingCharacters }
      const applied = saveRes.woundsTaken
      const remainingHealth = Math.max(0, targetChar.health - applied)
      workingCharacters[atk.targetSurvivorId] = {
        ...targetChar,
        health: remainingHealth,
      }

      if (remainingHealth <= 0) {
        const deaths = handleSurvivorDeaths({
          prevCharacters: prevCharactersSnapshot,
          nextCharacters: workingCharacters,
          inventories: workingInventories,
          equipmentDeck: workingDeck,
        })
        workingInventories = deaths.inventories
        workingDeck = deaths.equipmentDeck
      }

      enemyAttacks.push({
        enemyId: atk.enemyId,
        targetSurvivorId: atk.targetSurvivorId,
        zoneId: atk.zoneId,
        damageApplied: applied,
        remainingHealth,
        armorRolls: [...saveRes.initialRolls, ...saveRes.rerollRolls],
        armorThreshold: saveRes.targetUsed,
        blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
        armorIgnored: saveRes.armorIgnored,
        armorSave: saveRes,
      })
    }
  }

  // Step 1 — Ativação Global dos Zumbis
  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const activeSpawnZoneIds = workingSpawnTokens.filter(t => t.active).map(t => t.zoneId)

  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingEnemyRecord,
    survivors: buildSurvivorTargets(),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: activeSpawnZoneIds,
    spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
    reserveByType: buildReserveByType(workingSpawning),
    nextSequenceByType: workingSpawning.nextSequenceByType,
    woundAllocation: command.woundAllocation,
    tieBreakDirection: command.tieBreakDirection,
    survivorCount: state.match.participants.length,
  })

  totalActivatedCount += phaseRes.activatedEnemyIds.length
  totalSplits += phaseRes.splits.length
  applyPhaseAttacks(phaseRes.attacks)
  for (const mv of phaseRes.moves) {
    const typeId =
      phaseRes.state.enemies[mv.enemyId]?.typeId ??
      livingEnemyRecord[mv.enemyId]?.typeId ??
      'walker'
    enemyMoves.push({
      enemyId: mv.enemyId,
      typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action',
    })
  }

  for (const ev of phaseRes.events) {
    if (ev.type === 'LIGHT_EXTINGUISHED' && !extinguishedLights.includes(ev.zoneId)) {
      extinguishedLights.push(ev.zoneId)
    }
  }
  for (const esc of phaseRes.escapedNecromancers) {
    escapedNecromancerIds.push(esc.enemyId)
  }
  if (phaseRes.defeatTriggered) {
    necromancerDefeatTriggered = true
  }

  workingSpawnTokens = mergePhaseSpawnTokensBack(workingSpawnTokens, phaseRes.spawnTokens)
  workingSpawning = syncSpawnStateFromPhase(
    workingSpawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  )
  let currentEnemies: EnemyState[] = Object.values(phaseRes.state.enemies)

  let nextMission = syncMissionSurvivors(
    state.match.mission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: currentEnemies,
    },
    workingSpawnTokens,
  )
  let nextPressure = state.match.pressure

  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'EXTINGUISH_LIGHT',
      zoneId,
    })
    if (extRes.ok) {
      nextMission = extRes.state
      const pressureRes = recordLightLost(nextPressure, workingCharacters, 1)
      nextPressure = pressureRes.pressure
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        workingCharacters[cid] = cstate
      }
    }
  }

  if (escapedNecromancerIds.length > 0 || necromancerDefeatTriggered) {
    const escMissionRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escMissionRes.ok) nextMission = escMissionRes.state
  }

  // Step 2 — Spawn Step oficial com Baralho 54 cartas (Z01–Z54)
  const topDanger = highestDangerLevel(Object.values(workingCharacters))
  const spawnStepRes = resolveSpawnStep(
    {
      spawnState: workingSpawning,
      deck: workingZombieDeck,
      spawnTokens: workingSpawnTokens,
    },
    {
      dangerLevel: topDanger,
      random: rng.next,
      unlockedColors: nextMission.activatedSpawnColors,
      survivorCount: state.match.participants.length,
    },
  )

  workingSpawning = spawnStepRes.spawnState
  workingZombieDeck = spawnStepRes.deck
  workingSpawnTokens = spawnStepRes.spawnTokens

  const spawnedSummaries: SoloSpawnedEnemySummary[] = []
  for (const rec of spawnStepRes.spawnedEnemies) {
    const def = state.match.enemyDefinitions[rec.typeId]
    const necroToken =
      rec.typeId === 'necromancer'
        ? workingSpawnTokens.find(t => t.ownerNecromancerId === rec.id)
        : undefined
    currentEnemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
      ...(necroToken ? { necromancerSpawnTokenId: necroToken.id } : {}),
    })
    spawnedSummaries.push({ id: rec.id, typeId: rec.typeId, zoneId: rec.zoneId })
  }

  // Extra Activations
  const extraActivationQueue: string[] = [
    ...phaseRes.extraActivationTypes,
    ...spawnStepRes.extraActivations.map(ea => ea.enemyTypeId),
  ]
  const extraActivationsResolved: string[] = []

  for (const extraType of extraActivationQueue) {
    const matching = currentEnemies.filter(e => e.health > 0 && e.typeId === extraType)
    if (matching.length === 0) continue

    extraActivationsResolved.push(extraType)
    const extraRes = resolveZombiesPhase({
      graph: state.match.navigation.graph,
      definitions: state.match.enemyDefinitions,
      enemies: Object.fromEntries(currentEnemies.filter(e => e.health > 0).map(e => [e.id, e])),
      survivors: buildSurvivorTargets(),
      litZones: nextMission.litZones,
      noiseByZone: state.match.noiseByZone ?? {},
      spawnZones: workingSpawnTokens.filter(t => t.active).map(t => t.zoneId),
      spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
      reserveByType: buildReserveByType(workingSpawning),
      nextSequenceByType: workingSpawning.nextSequenceByType,
      woundAllocation: command.woundAllocation,
      tieBreakDirection: command.tieBreakDirection,
      survivorCount: state.match.participants.length,
      filterTypeId: extraType,
      skipCabals: true,
    })

    totalActivatedCount += extraRes.activatedEnemyIds.length
    applyPhaseAttacks(extraRes.attacks)
    for (const mv of extraRes.moves) {
      const typeId =
        extraRes.state.enemies[mv.enemyId]?.typeId ??
        currentEnemies.find(e => e.id === mv.enemyId)?.typeId ??
        extraType
      enemyMoves.push({
        enemyId: mv.enemyId,
        typeId,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        step: mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action',
      })
    }
    for (const esc of extraRes.escapedNecromancers) {
      escapedNecromancerIds.push(esc.enemyId)
    }
    if (extraRes.defeatTriggered) {
      necromancerDefeatTriggered = true
    }
    workingSpawnTokens = mergePhaseSpawnTokensBack(workingSpawnTokens, extraRes.spawnTokens)
    workingSpawning = syncSpawnStateFromPhase(
      workingSpawning,
      extraRes.reserveByType,
      extraRes.nextSequenceByType,
      extraRes.state.enemies,
    )
    currentEnemies = Object.values(extraRes.state.enemies)
  }

  nextMission = syncMissionSurvivors(
    nextMission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: currentEnemies,
    },
    workingSpawnTokens,
  )
  if (necromancerDefeatTriggered && nextMission.status === 'in_progress') {
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escRes.ok) nextMission = escRes.state
  }
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok ? endRoundRes.state : nextMission

  // Step 3 — End Phase
  const endPhaseReloadRes = reloadAllWeaponsEndPhase(buildReloadableWeaponsList(state))

  for (const p of state.match.participants) {
    const ch = workingCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && !isSurvivorEscaped(finalMission, p.characterId) && def) {
      workingCharacters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn)
    }
  }

  const aliveTurnOrderNext = state.match.turnOrder.filter(pid => {
    const p = state.match.participants.find(item => item.playerId === pid)
    return p
      ? workingCharacters[p.characterId].health > 0 &&
          !isSurvivorEscaped(finalMission, p.characterId)
      : false
  })
  const nextFirstPlayerIndex =
    aliveTurnOrderNext.length > 0 ? (state.firstPlayerIndex + 1) % aliveTurnOrderNext.length : 0
  const nextFirstPlayerId =
    aliveTurnOrderNext[nextFirstPlayerIndex] ?? state.match.turnOrder[0]

  const syncedNavNewRound = syncNavigationEntities(
    state.match.navigation,
    workingCharacters,
    nextFirstPlayerId,
  )

  const spawnedIdsByCardZone = new Map<string, string[]>()
  for (const ev of spawnStepRes.events) {
    if (ev.type === 'ZOMBIES_SPAWNED') {
      const key = `${ev.cardId}@${ev.zoneId}`
      const prev = spawnedIdsByCardZone.get(key) ?? []
      spawnedIdsByCardZone.set(key, [...prev, ...ev.enemyIds])
    } else if (ev.type === 'NECROMANCER_SPAWNED') {
      const necroKey = `necromancer@${ev.zoneId}`
      const prev = spawnedIdsByCardZone.get(necroKey) ?? []
      const extraFromImmediate = ev.immediateCardId
        ? (spawnedIdsByCardZone.get(`${ev.immediateCardId}@${ev.zoneId}`) ?? [])
        : []
      spawnedIdsByCardZone.set(necroKey, [...prev, ev.enemyId, ...extraFromImmediate])
    }
  }

  const drawnSpawnCards = spawnStepRes.drawnCards.map(rec => {
    const directIds = spawnedIdsByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? []
    const necroIds =
      rec.category === 'necromancer'
        ? (spawnedIdsByCardZone.get(`necromancer@${rec.zoneId}`) ?? [])
        : []
    return {
      cardId: rec.cardId,
      zoneId: rec.zoneId,
      wrapAroundPass: rec.wrapAroundPass,
      reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
      spawnedEnemyIds: [...new Set([...directIds, ...necroIds])],
    }
  })

  const roundResolution: SoloRoundResolution = {
    roundCompleted: state.match.round,
    nextRound: finalMission.round,
    activatedEnemyCount: totalActivatedCount,
    enemyAttacks,
    enemyMoves,
    extinguishedLights,
    spawnedEnemies: spawnedSummaries,
    drawnSpawnCardIds: spawnStepRes.drawnCards.map(c => c.cardId),
    drawnSpawnCards,
    extraActivations: extraActivationsResolved,
    escapedNecromancerIds,
    splitCount: totalSplits,
    reloadedWeaponIds: endPhaseReloadRes.reloadedWeaponIds,
    nextFirstPlayerId,
    pressureLevel: nextPressure.level,
    missionStatus: finalMission.status,
  }

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    firstPlayerIndex: nextFirstPlayerIndex,
    zombieDeck: workingZombieDeck,
    spawnTokens: workingSpawnTokens,
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextFirstPlayerId,
      navigation: syncedNavNewRound,
      mission: finalMission,
      pressure: nextPressure,
      characters: workingCharacters,
      inventories: workingInventories,
      equipmentDeck: workingDeck,
      spawning: workingSpawning,
      enemies: currentEnemies,
      spawnZones: workingSpawnTokens.filter(t => t.active).map(t => t.zoneId),
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
    lastRoundResolution: roundResolution,
  }

  const attackSummary =
    enemyAttacks.length > 0 ? ` ${enemyAttacks.length} ataque(s) contra sobreviventes.` : ''
  const spawnSummary =
    spawnedSummaries.length > 0 ? ` ${spawnedSummaries.length} reforço(s) surgiram.` : ''
  const extraSummary =
    extraActivationsResolved.length > 0
      ? ` Ativação extra: ${extraActivationsResolved.join(', ')}!`
      : ''

  return {
    ok: true,
    state: nextState,
    roundResolution,
    message: `Fim da Rodada ${state.match.round}. Fase dos Zumbis (${roundResolution.activatedEnemyCount} ativação(ões)).${attackSummary}${spawnSummary}${extraSummary}`,
  }
}
