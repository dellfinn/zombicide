import {
  awardSurvivorXp,
  createSurvivorState,
  isCoreSurvivorId,
  type CharacterState,
} from '../../characters/index.ts'
import type { EnemyState } from '../../enemies/index.ts'
import { checkInventoryConservation } from '../../inventory/index.ts'
import { evaluateMissionOutcome, type MissionState } from '../../missions/index.ts'
import type { ZoneId } from '../../navigation/index.ts'
import {
  checkPoolConservation,
  checkZombieDeckConservation,
  resolveSpawn,
  returnSpawnedEnemyToReserve,
  type EnemyTypeId,
  type SpawnState,
} from '../../spawning/index.ts'
import {
  handleSurvivorDeaths,
  highestDangerLevel,
  syncMissionSurvivors,
  syncNavigationEntities,
} from '../solo/stateSync.ts'
import type { SoloMatchState, SoloSpawnedEnemySummary } from '../types.ts'
import {
  emptyResult,
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugInvariantsReport,
  type DebugStepSummary,
} from './types.ts'

export function getDebugInvariants(state: SoloMatchState): DebugInvariantsReport {
  const poolCheck = checkPoolConservation(state.match.spawning)
  const expectedZombieCards = Object.keys(state.zombieDeck.cardsById).length
  const zombieDeckCheck = checkZombieDeckConservation(state.zombieDeck, expectedZombieCards)
  const invCheck = checkInventoryConservation(
    state.match.equipmentDeck,
    Object.values(state.match.inventories),
    state.match.conservation.expectedEquipmentCards,
  )

  return {
    poolValid: poolCheck.valid,
    poolViolations: poolCheck.violations,
    zombieDeckValid: zombieDeckCheck.valid,
    zombieDeckTotal: zombieDeckCheck.totalCards,
    zombieDeckExpected: expectedZombieCards,
    zombieDeckViolations: zombieDeckCheck.violations,
    inventoryValid: invCheck.valid,
    highestDangerLevel: highestDangerLevel(Object.values(state.match.characters)),
  }
}

/**
 * Empilha uma ou mais cartas (`Z01–Z54`) no topo exato da pilha de compras do Zombie Deck,
 * preservando a conservação exata de todas as cartas do baralho (sem duplicar nem perder cartas).
 */
export function stackZombieDeckTop(
  state: SoloMatchState,
  cardIds: readonly string[],
): DebugStepSummary {
  const validIds: string[] = []
  const seen = new Set<string>()
  for (const raw of cardIds) {
    const id = raw.trim().toUpperCase()
    if (!state.zombieDeck.cardsById[id] || seen.has(id)) continue
    seen.add(id)
    validIds.push(id)
  }

  if (validIds.length === 0) {
    return emptyResult(state, 'Nenhuma carta válida selecionada para empilhar no topo.', false)
  }

  const stackedSet = new Set(validIds)
  const remainingDraw = state.zombieDeck.drawPile.filter(id => !stackedSet.has(id))
  const remainingDiscard = state.zombieDeck.discardPile.filter(id => !stackedSet.has(id))

  const nextState: SoloMatchState = {
    ...state,
    zombieDeck: {
      ...state.zombieDeck,
      drawPile: [...validIds, ...remainingDraw],
      discardPile: remainingDiscard,
    },
    match: {
      ...state.match,
      revision: state.match.revision + 1,
    },
  }

  const label = validIds.join(' → ')
  return emptyResult(
    nextState,
    `Cartas empilhadas no topo do Zombie Deck: ${label}.`,
    true,
    [
      {
        id: nextEventId('stack'),
        category: 'card',
        title: `Topo do baralho configurado (${validIds.length})`,
        detail: `Próxima(s) carta(s): ${label}`,
        cardId: validIds[0],
      },
    ],
  )
}

export function debugSpawnEnemy(
  state: SoloMatchState,
  options: { readonly typeId: EnemyTypeId; readonly zoneId: ZoneId; readonly count?: number },
): DebugStepSummary {
  const count = Math.max(1, Math.min(20, Math.floor(options.count ?? 1)))
  if (!state.match.navigation.graph.zones[options.zoneId]) {
    return emptyResult(state, `Zona "${options.zoneId}" não existe neste cenário.`, false)
  }

  const res = resolveSpawn(state.match.spawning, {
    typeId: options.typeId,
    zoneId: options.zoneId,
    count,
    exhaustionPolicy: 'partial_and_extra_activation',
  })

  if (!res.ok) {
    return emptyResult(
      state,
      `Não foi possível spawnar ${options.typeId}: ${res.errorMessage ?? res.errorCode}`,
      false,
    )
  }

  const added: EnemyState[] = res.spawnedEnemies.map(rec => ({
    id: rec.id,
    typeId: rec.typeId,
    zoneId: rec.zoneId,
    health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
    ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
  }))

  const nextEnemies = [...state.match.enemies, ...added]
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: res.state,
    enemies: nextEnemies,
  }
  const nextMission = syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens)

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: nextMission,
    },
  }

  const spawnedSummaries: SoloSpawnedEnemySummary[] = added.map(e => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }))

  const label = getEnemyTypeLabelPt(options.typeId)
  const extraNote = res.extraActivationTriggered
    ? ' (estoque esgotado — dispararia Ativação Extra!)'
    : ''
  const msg = `Spawn manual: ${added.length}× ${label} em ${options.zoneId}.${extraNote}`

  return {
    ok: true,
    state: nextState,
    message: msg,
    events: [
      {
        id: nextEventId('spawn'),
        category: 'spawn',
        title: `Spawn manual: ${added.length}× ${label}`,
        detail: `Zona ${options.zoneId}${extraNote}`,
        zoneId: options.zoneId,
        enemyId: added[0]?.id,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: spawnedSummaries,
    newlyDeadSurvivorIds: [],
    extraActivations: res.extraActivationTriggered ? [options.typeId] : [],
  }
}

export function debugRemoveEnemy(
  state: SoloMatchState,
  enemyId: string,
): DebugStepSummary {
  const existing = state.match.enemies.find(e => e.id === enemyId)
  if (!existing) {
    return emptyResult(state, `Inimigo "${enemyId}" não encontrado no tabuleiro.`, false)
  }

  const nextSpawning = returnSpawnedEnemyToReserve(state.match.spawning, enemyId)
  const nextEnemies = state.match.enemies.filter(e => e.id !== enemyId)
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: nextSpawning,
    enemies: nextEnemies,
  }

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  }

  return emptyResult(
    nextState,
    `${getEnemyTypeLabelPt(existing.typeId)} (${enemyId}) devolvido à reserva.`,
    true,
    [
      {
        id: nextEventId('remove'),
        category: 'sandbox',
        title: `Inimigo removido (${getEnemyTypeLabelPt(existing.typeId)})`,
        detail: `${enemyId} devolvido à reserva da zona ${existing.zoneId}.`,
        zoneId: existing.zoneId,
        enemyId,
      },
    ],
  )
}

export function debugClearEnemiesInZone(
  state: SoloMatchState,
  zoneId: ZoneId,
): DebugStepSummary {
  const targets = state.match.enemies.filter(e => e.health > 0 && e.zoneId === zoneId)
  if (targets.length === 0) {
    return emptyResult(state, `Nenhum zumbi vivo na zona ${zoneId}.`, true)
  }

  let nextSpawning = state.match.spawning
  const removedIds = new Set<string>()
  for (const enemy of targets) {
    nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, enemy.id)
    removedIds.add(enemy.id)
  }
  const nextEnemies = state.match.enemies.filter(e => !removedIds.has(e.id))
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: nextSpawning,
    enemies: nextEnemies,
  }
  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  }

  return emptyResult(
    nextState,
    `${targets.length} zumbi(s) removido(s) da zona ${zoneId} e devolvido(s) à reserva.`,
    true,
    [
      {
        id: nextEventId('clear-zone'),
        category: 'sandbox',
        title: `Zona ${zoneId} limpa (${targets.length})`,
        detail: `${targets.length} zumbi(s) devolvido(s) à reserva.`,
        zoneId,
      },
    ],
  )
}

export function debugMoveSurvivor(
  state: SoloMatchState,
  characterId: string,
  targetZoneId: ZoneId,
): DebugStepSummary {
  const ch = state.match.characters[characterId]
  if (!ch) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false)
  }
  if (!state.match.navigation.graph.zones[targetZoneId]) {
    return emptyResult(state, `Zona "${targetZoneId}" não existe neste cenário.`, false)
  }

  const fromZone = state.match.navigation.entities[characterId]?.zoneId ?? ch.zoneId
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: {
      ...ch,
      zoneId: targetZoneId,
    },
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
    characters: nextCharacters,
  }
  const syncedMission = syncMissionSurvivors(
    nextMatchBase.mission,
    nextMatchBase,
    state.spawnTokens,
  )
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatchBase,
      mission: outcome.state,
    },
  }

  const name = state.match.characterDefinitions[characterId]?.name ?? characterId
  return emptyResult(
    nextState,
    `${name} movido (sandbox) de ${fromZone} para ${targetZoneId}.`,
    true,
    [
      {
        id: nextEventId('move-hero'),
        category: 'sandbox',
        title: `Teleporte: ${name}`,
        detail: `${fromZone} → ${targetZoneId}`,
        fromZoneId: fromZone,
        toZoneId: targetZoneId,
        zoneId: targetZoneId,
        survivorId: characterId,
      },
    ],
  )
}

export function debugMoveEnemy(
  state: SoloMatchState,
  enemyId: string,
  targetZoneId: ZoneId,
): DebugStepSummary {
  const existing = state.match.enemies.find(e => e.id === enemyId)
  if (!existing) {
    return emptyResult(state, `Inimigo "${enemyId}" não encontrado.`, false)
  }
  if (!state.match.navigation.graph.zones[targetZoneId]) {
    return emptyResult(state, `Zona "${targetZoneId}" não existe neste cenário.`, false)
  }

  const fromZone = existing.zoneId
  const nextEnemies = state.match.enemies.map(e =>
    e.id === enemyId ? { ...e, zoneId: targetZoneId } : e,
  )
  const nextSpawning: SpawnState = {
    ...state.match.spawning,
    enemies: state.match.spawning.enemies.map(e =>
      e.id === enemyId ? { ...e, zoneId: targetZoneId } : e,
    ),
  }
  const nextMatch = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: nextSpawning,
    enemies: nextEnemies,
  }

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatch,
      mission: syncMissionSurvivors(nextMatch.mission, nextMatch, state.spawnTokens),
    },
  }

  return {
    ok: true,
    state: nextState,
    message: `${getEnemyTypeLabelPt(existing.typeId)} (${enemyId}) movido de ${fromZone} para ${targetZoneId}.`,
    events: [
      {
        id: nextEventId('move-enemy'),
        category: 'sandbox',
        title: `Teleporte: ${getEnemyTypeLabelPt(existing.typeId)}`,
        detail: `${enemyId}: ${fromZone} → ${targetZoneId}`,
        fromZoneId: fromZone,
        toZoneId: targetZoneId,
        zoneId: targetZoneId,
        enemyId,
      },
    ],
    drawnCards: [],
    enemyMoves: [
      {
        enemyId,
        typeId: existing.typeId,
        fromZoneId: fromZone,
        toZoneId: targetZoneId,
        step: 'first_action',
      },
    ],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  }
}

export function debugSetSurvivorHealth(
  state: SoloMatchState,
  characterId: string,
  health: number,
): DebugStepSummary {
  const ch = state.match.characters[characterId]
  if (!ch) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false)
  }

  const clamped = Math.max(0, Math.min(ch.maxHealth, Math.floor(health)))
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: {
      ...ch,
      health: clamped,
    },
  }

  const deaths = handleSurvivorDeaths({
    prevCharacters: state.match.characters,
    nextCharacters,
    inventories: state.match.inventories,
    equipmentDeck: state.match.equipmentDeck,
  })

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    characters: nextCharacters,
    inventories: deaths.inventories,
    equipmentDeck: deaths.equipmentDeck,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
  }

  const syncedMission = syncMissionSurvivors(
    nextMatchBase.mission,
    nextMatchBase,
    state.spawnTokens,
  )
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)
  const nextMission: MissionState =
    clamped > 0 && outcome.state.status === 'defeat'
      ? { ...outcome.state, status: 'in_progress', outcomeReason: undefined }
      : outcome.state

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatchBase,
      mission: nextMission,
    },
  }

  const name = state.match.characterDefinitions[characterId]?.name ?? characterId
  const died = deaths.newlyDeadIds.includes(characterId)
  const msg = died
    ? `${name} chegou a 0 HP e morreu (inventário descartado).`
    : `${name} agora tem ${clamped}/${ch.maxHealth} HP.`

  return {
    ok: true,
    state: nextState,
    message: msg,
    events: [
      {
        id: nextEventId('hp'),
        category: died ? 'death' : 'sandbox',
        title: died ? `Morte de ${name}` : `HP de ${name}: ${clamped}/${ch.maxHealth}`,
        detail: msg,
        zoneId: ch.zoneId,
        survivorId: characterId,
      },
    ],
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: deaths.newlyDeadIds,
    extraActivations: [],
  }
}

export function debugSetSurvivorXp(
  state: SoloMatchState,
  characterId: string,
  targetXp: number,
): DebugStepSummary {
  const ch = state.match.characters[characterId]
  const def = state.match.characterDefinitions[characterId]
  if (!ch) {
    return emptyResult(state, `Sobrevivente "${characterId}" não encontrado.`, false)
  }

  const sanitizedXp = Math.max(0, Math.min(99, Math.floor(targetXp)))
  let updatedChar: CharacterState

  if (sanitizedXp >= ch.xp) {
    updatedChar = awardSurvivorXp(ch, sanitizedXp - ch.xp, def?.skillTree).survivor
  } else if (isCoreSurvivorId(characterId)) {
    const fresh = createSurvivorState(characterId, {
      controllerId: ch.controllerId,
      zoneId: ch.zoneId,
      xp: 0,
      pressureLevel: ch.pressureLevel,
    })
    updatedChar = {
      ...awardSurvivorXp(fresh, sanitizedXp, def?.skillTree).survivor,
      health: ch.health,
    }
  } else {
    const freshBase: CharacterState = {
      ...ch,
      xp: 0,
      dangerLevel: 'blue',
      unlockedSkillIds: [],
      pendingSkillChoices: [],
    }
    updatedChar = awardSurvivorXp(freshBase, sanitizedXp, def?.skillTree).survivor
  }

  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [characterId]: updatedChar,
  }
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    characters: nextCharacters,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
  }
  const nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...nextMatchBase,
      mission: nextMission,
    },
  }

  const name = def?.name ?? characterId
  return emptyResult(
    nextState,
    `${name}: ${updatedChar.xp} XP (Nível ${updatedChar.dangerLevel.toUpperCase()}).`,
    true,
    [
      {
        id: nextEventId('xp'),
        category: 'sandbox',
        title: `XP ajustado: ${name}`,
        detail: `${updatedChar.xp} XP · Nível ${updatedChar.dangerLevel.toUpperCase()} · ${updatedChar.actionsRemaining} PA`,
        survivorId: characterId,
      },
    ],
  )
}

export function debugSetZoneNoise(
  state: SoloMatchState,
  zoneId: ZoneId,
  amount: number,
): DebugStepSummary {
  if (!state.match.navigation.graph.zones[zoneId]) {
    return emptyResult(state, `Zona "${zoneId}" não existe neste cenário.`, false)
  }
  const clamped = Math.max(0, Math.floor(amount))
  const nextNoise: Record<ZoneId, number> = { ...(state.match.noiseByZone ?? {}) }
  if (clamped === 0) {
    delete nextNoise[zoneId]
  } else {
    nextNoise[zoneId] = clamped
  }

  const nextState: SoloMatchState = {
    ...state,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      noiseByZone: nextNoise,
    },
  }

  return emptyResult(
    nextState,
    clamped === 0
      ? `Ruído limpo na zona ${zoneId}.`
      : `Ruído na zona ${zoneId} definido para ${clamped}.`,
    true,
    [
      {
        id: nextEventId('noise'),
        category: 'sandbox',
        title: clamped === 0 ? `Ruído limpo (${zoneId})` : `Ruído +${clamped} (${zoneId})`,
        detail: `Zona ${zoneId} agora tem ${clamped} ficha(s) de ruído.`,
        zoneId,
      },
    ],
  )
}
