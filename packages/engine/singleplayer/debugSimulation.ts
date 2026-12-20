import {
  awardSurvivorXp,
  createSurvivorState,
  getSurvivorDefenseModifiers,
  isCoreSurvivorId,
  recordLightLost,
  startSurvivorTurn,
  type CharacterState,
  type DangerLevel,
} from '../characters/index.ts'
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  reloadAllWeaponsEndPhase,
  resolveArmorSave,
  type ReloadableWeaponState,
} from '../combat/index.ts'
import {
  resolveZombiesPhase,
  type EnemyState,
  type PhaseSpawnToken,
} from '../enemies/index.ts'
import {
  discardEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
} from '../equipment/index.ts'
import {
  checkInventoryConservation,
  clearInventoryToDiscard,
  type InventoryState,
} from '../inventory/index.ts'
import {
  applyMissionCommand,
  evaluateMissionOutcome,
  type MissionState,
} from '../missions/index.ts'
import {
  getAccessibleZones,
  type NavigationState,
  type ZoneId,
} from '../navigation/index.ts'
import { createTrackedSeededRandom } from '../persistence/index.ts'
import {
  DEFAULT_ITEM_DEFINITIONS,
  type ScenarioKey,
} from '../scenarios/index.ts'
import {
  checkPoolConservation,
  checkZombieDeckConservation,
  resolveSpawn,
  resolveSpawnStep,
  returnSpawnedEnemyToReserve,
  type BoardSpawnToken,
  type EnemyTypeId,
  type SpawnState,
  type ZombieSpawnCard,
} from '../spawning/index.ts'
import { createSoloMatch, dispatchSoloCommand } from './solo.ts'
import type {
  SoloDifficulty,
  SoloEnemyAttackRecord,
  SoloMatchState,
  SoloSpawnedEnemySummary,
} from './types.ts'

export type DebugScenarioPresetId =
  | 'standard'
  | 'zombie_attack_lethal'
  | 'zombie_movement_and_split'
  | 'double_spawn_chain'
  | 'extra_activation'
  | 'necromancer_spawn'
  | 'building_reveal'
  | 'combat_and_levelup'

export interface DebugScenarioPresetMeta {
  readonly id: DebugScenarioPresetId
  readonly label: string
  readonly description: string
  readonly focusTag: string
}

export const DEBUG_SCENARIO_PRESETS: readonly DebugScenarioPresetMeta[] = [
  {
    id: 'standard',
    label: 'Partida Padrão',
    description: 'Cenário inicial limpo para explorar o gameplay loop completo.',
    focusTag: 'Loop Completo',
  },
  {
    id: 'zombie_attack_lethal',
    label: 'Ataque Letal & Morte',
    description: 'Sobrevivente com 1 HP na mesma zona de uma Abominação (ignora armadura) e Lerdos.',
    focusTag: 'Ataque / Morte',
  },
  {
    id: 'zombie_movement_and_split',
    label: 'Movimento & Splitting',
    description: 'Lerdos, Corredores e Balofos a 1–2 zonas de distância com ruído para validar caminho e 2ª ação.',
    focusTag: 'Movimento IA',
  },
  {
    id: 'double_spawn_chain',
    label: 'Double Spawn Encadeado',
    description: 'Empilha Z47 + Z48 (Entrada em dobro) e cartas padrão no topo do baralho de spawn.',
    focusTag: 'Cartas / Spawn',
  },
  {
    id: 'extra_activation',
    label: 'Ativação Extra (Amarelo)',
    description: 'Sobrevivente no nível Amarelo (7 XP) com Z37 no topo e Lerdos já no tabuleiro.',
    focusTag: 'Extra Activation',
  },
  {
    id: 'necromancer_spawn',
    label: 'Spawn de Necromante',
    description: 'Empilha Z41 (Necromante) no topo do baralho para testar token extra e carta imediata.',
    focusTag: 'Necromante',
  },
  {
    id: 'building_reveal',
    label: 'Porta & Spawn de Prédio',
    description: 'Herói adjacente a uma porta fechada com arma corpo a corpo pronta para abrir.',
    focusTag: 'Porta / Prédio',
  },
  {
    id: 'combat_and_levelup',
    label: 'Combate & Level Up',
    description: 'Herói com 6 XP (a 1 abate do nível Amarelo) diante de zumbis no alcance.',
    focusTag: 'Combate / XP',
  },
]

export type DebugEventCategory =
  | 'attack'
  | 'move'
  | 'spawn'
  | 'card'
  | 'death'
  | 'phase'
  | 'sandbox'
  | 'action'

export interface DebugSimulationEvent {
  readonly id: string
  readonly category: DebugEventCategory
  readonly title: string
  readonly detail: string
  readonly zoneId?: ZoneId
  readonly fromZoneId?: ZoneId
  readonly toZoneId?: ZoneId
  readonly cardId?: string
  readonly enemyId?: string
  readonly survivorId?: string
}

export interface DebugDrawnCardView {
  readonly card: ZombieSpawnCard
  readonly zoneId: ZoneId
  readonly dangerLevel: DangerLevel
  readonly wrapAroundPass: boolean
  readonly reshuffledBeforeDraw: boolean
  readonly effectSummary: string
  readonly spawnedCount: number
  readonly spawnedEnemyIds?: readonly string[]
}

export interface DebugEnemyMoveRecord {
  readonly enemyId: string
  readonly typeId: string
  readonly fromZoneId: ZoneId
  readonly toZoneId: ZoneId
  readonly step: 'first_action' | 'runner_second_action' | 'split'
}

export interface DebugStepSummary {
  readonly ok: boolean
  readonly state: SoloMatchState
  readonly message: string
  readonly events: readonly DebugSimulationEvent[]
  readonly drawnCards: readonly DebugDrawnCardView[]
  readonly enemyMoves: readonly DebugEnemyMoveRecord[]
  readonly enemyAttacks: readonly SoloEnemyAttackRecord[]
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[]
  readonly newlyDeadSurvivorIds: readonly string[]
  readonly extraActivations: readonly string[]
}

export interface DebugInvariantsReport {
  readonly poolValid: boolean
  readonly poolViolations: readonly string[]
  readonly zombieDeckValid: boolean
  readonly zombieDeckTotal: number
  readonly zombieDeckExpected: number
  readonly zombieDeckViolations: readonly string[]
  readonly inventoryValid: boolean
  readonly highestDangerLevel: DangerLevel
}

export interface CreateDebugPresetOptions {
  readonly scenarioId?: ScenarioKey
  readonly difficulty?: SoloDifficulty
  readonly seed?: number
  readonly characterIds?: readonly string[]
}

const DANGER_ORDER: readonly DangerLevel[] = ['blue', 'yellow', 'orange', 'red']

const ENEMY_TYPE_LABELS: Readonly<Record<string, string>> = {
  walker: 'Lerdo',
  runner: 'Corredor',
  fatty: 'Balofo',
  abomination: 'Abominação',
  necromancer: 'Necromante',
}

export function getEnemyTypeLabelPt(typeId: string): string {
  return ENEMY_TYPE_LABELS[typeId] ?? typeId
}

export function formatZombieCardEffect(
  card: ZombieSpawnCard,
  dangerLevel: DangerLevel,
): string {
  const effect = card.levels[dangerLevel]
  switch (effect.kind) {
    case 'none':
      if (card.category === 'extra_activation') {
        return 'Ativação extra (sem efeito no Azul)'
      }
      return 'Nenhum zumbi'
    case 'spawn':
      return `${effect.count}× ${getEnemyTypeLabelPt(effect.enemyTypeId)}`
    case 'extra_activation':
      return `Ativação extra: todos os ${getEnemyTypeLabelPt(effect.enemyTypeId)}s`
    case 'necromancer':
      return 'Necromante + Token de Spawn + carta imediata'
    case 'double_spawn':
      return 'Entrada em dobro (2× cartas na próxima zona)'
  }
}

function highestDangerLevelOf(characters: Readonly<Record<string, CharacterState>>): DangerLevel {
  let maxRank = 0
  for (const ch of Object.values(characters)) {
    if (ch.health <= 0) continue
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel)
    if (rank > maxRank) maxRank = rank
  }
  return DANGER_ORDER[maxRank] ?? 'blue'
}

function syncNavEntities(
  navigation: NavigationState,
  characters: Readonly<Record<string, CharacterState>>,
  activePlayerId?: string,
): NavigationState {
  const nextEntities = { ...navigation.entities }
  for (const [charId, charState] of Object.entries(characters)) {
    const existing = nextEntities[charId]
    if (existing) {
      nextEntities[charId] = {
        ...existing,
        zoneId: charState.zoneId,
        actionsRemaining: charState.actionsRemaining,
      }
    }
  }
  return {
    ...navigation,
    ...(activePlayerId !== undefined ? { activePlayerId } : {}),
    entities: nextEntities,
  }
}

function syncMissionState(
  mission: MissionState,
  match: SoloMatchState['match'],
  spawnTokens: readonly BoardSpawnToken[],
): MissionState {
  const nextSurvivors: Record<string, MissionState['survivors'][string]> = {}
  for (const p of match.participants) {
    const ch = match.characters[p.characterId]
    const entity = match.navigation.entities[p.characterId]
    const prev = mission.survivors[p.characterId]
    nextSurvivors[p.characterId] = {
      ...(prev ?? {}),
      id: p.characterId,
      zoneId: entity?.zoneId ?? ch.zoneId ?? match.missionDefinition.startZoneId,
      alive: ch.health > 0,
      xp: ch.xp,
    }
  }

  const zombieCountByZone: Record<ZoneId, number> = {}
  for (const e of match.enemies) {
    if (e.health > 0) {
      zombieCountByZone[e.zoneId] = (zombieCountByZone[e.zoneId] ?? 0) + 1
    }
  }

  const activeSpawnZones = spawnTokens.filter(t => t.active).map(t => t.zoneId)

  return {
    ...mission,
    survivors: nextSurvivors,
    zombieCountByZone,
    activeSpawnZones,
    activeSpawnTokenCount: activeSpawnZones.length,
  }
}

function clearDeadSurvivorInventories(params: {
  readonly prevCharacters: Readonly<Record<string, CharacterState>>
  readonly nextCharacters: Readonly<Record<string, CharacterState>>
  readonly inventories: Readonly<Record<string, InventoryState>>
  readonly equipmentDeck: EquipmentDeck
}): {
  readonly inventories: Readonly<Record<string, InventoryState>>
  readonly equipmentDeck: EquipmentDeck
  readonly newlyDeadIds: readonly string[]
} {
  let nextDeck = params.equipmentDeck
  const nextInventories: Record<string, InventoryState> = { ...params.inventories }
  const newlyDeadIds: string[] = []

  for (const [charId, nextChar] of Object.entries(params.nextCharacters)) {
    const prevHealth = params.prevCharacters[charId]?.health ?? 0
    if (prevHealth > 0 && nextChar.health <= 0) {
      newlyDeadIds.push(charId)
      const inv = nextInventories[charId]
      if (inv) {
        const cleared = clearInventoryToDiscard(inv)
        nextInventories[charId] = cleared.inventory
        for (const card of cleared.discardedCards) {
          nextDeck = discardEquipmentCard(nextDeck, card)
        }
      }
    }
  }

  return {
    inventories: nextInventories,
    equipmentDeck: nextDeck,
    newlyDeadIds,
  }
}

function getArmorInfoForDebug(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>>,
  survivor: CharacterState,
) {
  let armorTarget: number | null = null
  let shieldTarget: number | null = null
  let hasShield = false

  if (inventory?.armor) {
    const def =
      definitions[inventory.armor.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[inventory.armor.definitionId]
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    if (typeof meta.armorRoll === 'number') {
      if (meta.shieldReroll === true) {
        hasShield = true
        shieldTarget = meta.armorRoll
      } else {
        armorTarget = meta.armorRoll
      }
    }
  }

  for (const item of inventory?.hands ?? []) {
    const def =
      definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    if (meta.shieldReroll === true) {
      hasShield = true
      shieldTarget = typeof meta.armorRoll === 'number' ? meta.armorRoll : 4
    }
  }

  const defMods = getSurvivorDefenseModifiers(survivor, {
    hasEquippedArmor: armorTarget !== null,
    equippedArmorTarget: armorTarget,
  })

  return {
    armorTarget: armorTarget ?? defMods.baseArmorTarget,
    shieldTarget,
    hasShield,
    ironHideBonus: armorTarget !== null ? defMods.armorRollBonus : 0,
  }
}

function toPhaseSpawnTokens(tokens: readonly BoardSpawnToken[]): readonly PhaseSpawnToken[] {
  return tokens.map(t => ({
    id: t.id,
    zoneId: t.zoneId,
    kind: t.kind,
    color: t.color,
    active: t.active,
    ...(t.ownerNecromancerId ? { ownerNecromancerId: t.ownerNecromancerId } : {}),
  }))
}

function mergePhaseSpawnTokens(
  existing: readonly BoardSpawnToken[],
  updated: readonly PhaseSpawnToken[],
): readonly BoardSpawnToken[] {
  const byId = new Map(updated.map(t => [t.id, t]))
  return existing.map(token => {
    const next = byId.get(token.id)
    if (!next) return token
    return {
      ...token,
      zoneId: next.zoneId,
      kind: next.kind,
      color: (next.color as BoardSpawnToken['color']) ?? token.color,
      active: next.active ?? token.active,
      ownerNecromancerId: next.ownerNecromancerId,
    }
  })
}

function syncSpawnStateFromEnemies(
  prevSpawning: SpawnState,
  phaseReserve: Readonly<Record<string, number>>,
  phaseNextSeq: Readonly<Record<string, number>>,
  phaseEnemies: Readonly<Record<string, EnemyState>>,
): SpawnState {
  const spawnedList = Object.values(phaseEnemies).map(e => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }))
  const onBoardCountByType: Record<string, number> = {}
  for (const e of spawnedList) {
    onBoardCountByType[e.typeId] = (onBoardCountByType[e.typeId] ?? 0) + 1
  }
  const nextPools: Record<string, SpawnState['pools'][string]> = {}
  for (const [typeId, pool] of Object.entries(prevSpawning.pools)) {
    const onBoard = onBoardCountByType[typeId] ?? 0
    const expectedAvail = Math.max(
      0,
      pool.initialTotal - onBoard - pool.specialReserve - pool.permanentlyRemoved,
    )
    const availFromPhase = phaseReserve[typeId]
    const available =
      availFromPhase !== undefined &&
      availFromPhase + onBoard + pool.specialReserve + pool.permanentlyRemoved === pool.initialTotal
        ? availFromPhase
        : expectedAvail
    nextPools[typeId] = {
      ...pool,
      onBoard,
      available,
    }
  }
  return {
    ...prevSpawning,
    pools: nextPools,
    enemies: spawnedList,
    nextSequenceByType: { ...prevSpawning.nextSequenceByType, ...phaseNextSeq },
  }
}

function emptyResult(
  state: SoloMatchState,
  message: string,
  ok = true,
  events: readonly DebugSimulationEvent[] = [],
): DebugStepSummary {
  return {
    ok,
    state,
    message,
    events,
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  }
}

let eventCounter = 0
function nextEventId(prefix: string): string {
  eventCounter += 1
  return `${prefix}-${eventCounter}`
}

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
    highestDangerLevel: highestDangerLevelOf(state.match.characters),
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
    return emptyResult(state, `Não foi possível spawnar ${options.typeId}: ${res.errorMessage ?? res.errorCode}`, false)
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
  const nextMission = syncMissionState(nextMatch.mission, nextMatch, state.spawnTokens)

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
  const extraNote = res.extraActivationTriggered ? ' (estoque esgotado — dispararia Ativação Extra!)' : ''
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
      mission: syncMissionState(nextMatch.mission, nextMatch, state.spawnTokens),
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
      mission: syncMissionState(nextMatch.mission, nextMatch, state.spawnTokens),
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
  const nextNav = syncNavEntities(state.match.navigation, nextCharacters, state.match.activePlayerId)
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: nextNav,
    characters: nextCharacters,
  }
  const syncedMission = syncMissionState(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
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
      mission: syncMissionState(nextMatch.mission, nextMatch, state.spawnTokens),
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

  const deaths = clearDeadSurvivorInventories({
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
    navigation: syncNavEntities(state.match.navigation, nextCharacters, state.match.activePlayerId),
  }

  const syncedMission = syncMissionState(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
  const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)
  // Se reviveu após derrota no sandbox, permite continuar simulando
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
    navigation: syncNavEntities(state.match.navigation, nextCharacters, state.match.activePlayerId),
  }
  const nextMission = syncMissionState(nextMatchBase.mission, nextMatchBase, state.spawnTokens)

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
    clamped === 0 ? `Ruído limpo na zona ${zoneId}.` : `Ruído na zona ${zoneId} definido para ${clamped}.`,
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

/**
 * Executa isoladamente o Passo 1 da Fase dos Zumbis (Ataques -> Movimentos com Splitting -> 2ª Ação de Corredor -> Cabals),
 * retornando telemetria detalhada de cada ataque, rolagem de armadura, morte e movimento.
 */
export function debugRunZombieActivationStep(state: SoloMatchState): DebugStepSummary {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  let workingInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
  let workingDeck = state.match.equipmentDeck
  let workingSpawning = state.match.spawning
  let workingSpawnTokens = state.spawnTokens
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const newlyDeadSurvivorIds: string[] = []
  const events: DebugSimulationEvent[] = []
  const extinguishedLights: ZoneId[] = []

  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const activeSpawnZoneIds = workingSpawnTokens.filter(t => t.active).map(t => t.zoneId)

  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingEnemyRecord,
    survivors: Object.fromEntries(
      state.match.participants.map(p => {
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
    ),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: activeSpawnZoneIds,
    spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
    reserveByType: Object.fromEntries(
      Object.entries(workingSpawning.pools).map(([k, v]) => [k, v.available]),
    ),
    nextSequenceByType: workingSpawning.nextSequenceByType,
    survivorCount: state.match.participants.length,
  })

  // Processa ataques e rolagens de armadura
  for (const atk of phaseRes.attacks) {
    const targetChar = workingCharacters[atk.targetSurvivorId]
    if (!targetChar || targetChar.health <= 0) continue

    const armorInfo = getArmorInfoForDebug(
      workingInventories[atk.targetSurvivorId],
      workingDeck.definitions,
      targetChar,
    )
    const saveRes = resolveArmorSave({
      wounds: atk.damage,
      armorTarget: armorInfo.armorTarget,
      shieldTarget: armorInfo.shieldTarget,
      hasShield: armorInfo.hasShield,
      ignoresArmor: atk.ignoresArmor,
      ironHideBonus: armorInfo.ironHideBonus,
      rng: rng.next,
    })

    const prevSnapshot = { ...workingCharacters }
    const remainingHealth = Math.max(0, targetChar.health - saveRes.woundsTaken)
    workingCharacters[atk.targetSurvivorId] = {
      ...targetChar,
      health: remainingHealth,
    }

    const survivorName =
      state.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId
    const enemyType = livingEnemyRecord[atk.enemyId]?.typeId ?? 'walker'
    const rolls = [...saveRes.initialRolls, ...saveRes.rerollRolls]
    const armorNote = saveRes.armorIgnored
      ? 'ignora armadura'
      : saveRes.targetUsed !== null
        ? `armadura ${saveRes.targetUsed}+ [${rolls.join(', ')}]${saveRes.woundsPrevented > 0 ? ' BLOQUEOU!' : ''}`
        : 'sem armadura'

    events.push({
      id: nextEventId('atk'),
      category: 'attack',
      title: `${getEnemyTypeLabelPt(enemyType)} atacou ${survivorName}`,
      detail: `Zona ${atk.zoneId} · Dano: ${saveRes.woundsTaken} (${armorNote}) · HP restante: ${remainingHealth}/${targetChar.maxHealth}`,
      zoneId: atk.zoneId,
      enemyId: atk.enemyId,
      survivorId: atk.targetSurvivorId,
    })

    if (remainingHealth <= 0) {
      const deaths = clearDeadSurvivorInventories({
        prevCharacters: prevSnapshot,
        nextCharacters: workingCharacters,
        inventories: workingInventories,
        equipmentDeck: workingDeck,
      })
      workingInventories = deaths.inventories
      workingDeck = deaths.equipmentDeck
      for (const deadId of deaths.newlyDeadIds) {
        newlyDeadSurvivorIds.push(deadId)
        events.push({
          id: nextEventId('death'),
          category: 'death',
          title: `${survivorName} morreu!`,
          detail: `Eliminado por ${getEnemyTypeLabelPt(enemyType)} (${atk.enemyId}) na zona ${atk.zoneId}. Inventário descartado.`,
          zoneId: atk.zoneId,
          survivorId: deadId,
          enemyId: atk.enemyId,
        })
      }
    }

    enemyAttacks.push({
      enemyId: atk.enemyId,
      targetSurvivorId: atk.targetSurvivorId,
      zoneId: atk.zoneId,
      damageApplied: saveRes.woundsTaken,
      remainingHealth,
      armorRolls: rolls,
      armorThreshold: saveRes.targetUsed,
      blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
      armorIgnored: saveRes.armorIgnored,
      armorSave: saveRes,
    })
  }

  // Registra movimentos e splits
  const enemyMoves: DebugEnemyMoveRecord[] = phaseRes.moves.map(mv => {
    const typeId = phaseRes.state.enemies[mv.enemyId]?.typeId ?? livingEnemyRecord[mv.enemyId]?.typeId ?? 'walker'
    const mappedStep: DebugEnemyMoveRecord['step'] =
      mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action'
    events.push({
      id: nextEventId('zmove'),
      category: 'move',
      title: `${getEnemyTypeLabelPt(typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
      detail: `${mv.enemyId} · ${mappedStep === 'runner_second_action' ? '2ª ação de Corredor' : 'Movimento normal'}`,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      zoneId: mv.toZoneId,
      enemyId: mv.enemyId,
    })
    return {
      enemyId: mv.enemyId,
      typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mappedStep,
    }
  })

  for (const sp of phaseRes.splits) {
    events.push({
      id: nextEventId('split'),
      category: 'spawn',
      title: `Splitting na zona ${sp.fromZoneId}`,
      detail: `${getEnemyTypeLabelPt(sp.typeId)} dividiu-se em ${sp.targetZones.join(', ')} (+${sp.addedEnemyIds.length} miniatura(s))`,
      zoneId: sp.fromZoneId,
    })
  }

  for (const ev of phaseRes.events) {
    if (ev.type === 'LIGHT_EXTINGUISHED' && !extinguishedLights.includes(ev.zoneId)) {
      extinguishedLights.push(ev.zoneId)
    }
  }

  workingSpawnTokens = mergePhaseSpawnTokens(workingSpawnTokens, phaseRes.spawnTokens)
  workingSpawning = syncSpawnStateFromEnemies(
    workingSpawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  )
  const currentEnemies = Object.values(phaseRes.state.enemies)

  let nextMission = syncMissionState(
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

  if (phaseRes.escapedNecromancers.length > 0 || phaseRes.defeatTriggered) {
    for (const esc of phaseRes.escapedNecromancers) {
      events.push({
        id: nextEventId('necro-esc'),
        category: 'phase',
        title: `Necromante fugiu (${esc.enemyId})`,
        detail: `Escapou pela zona ${esc.escapeZoneId}.`,
        zoneId: esc.escapeZoneId,
        enemyId: esc.enemyId,
      })
    }
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escRes.ok) nextMission = escRes.state
  }

  const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    spawnTokens: workingSpawnTokens,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavEntities(state.match.navigation, workingCharacters, state.match.activePlayerId),
      mission: outcome.state,
      pressure: nextPressure,
      characters: workingCharacters,
      inventories: workingInventories,
      equipmentDeck: workingDeck,
      spawning: workingSpawning,
      enemies: currentEnemies,
    },
  }

  const msg = `Passo 1 (Ativação dos Zumbis): ${phaseRes.activatedEnemyIds.length} ativado(s), ${enemyAttacks.length} ataque(s), ${enemyMoves.length} movimento(s)${newlyDeadSurvivorIds.length > 0 ? `, ${newlyDeadSurvivorIds.length} morte(s)!` : '.'}`

  return {
    ok: true,
    state: nextState,
    message: msg,
    events:
      events.length > 0
        ? events
        : [
            {
              id: nextEventId('phase1'),
              category: 'phase',
              title: 'Ativação dos Zumbis concluída',
              detail: 'Nenhum zumbi atacou ou se moveu.',
            },
          ],
    drawnCards: [],
    enemyMoves,
    enemyAttacks,
    spawnedEnemies: [],
    newlyDeadSurvivorIds,
    extraActivations: phaseRes.extraActivationTypes,
  }
}

/**
 * Executa isoladamente o Passo 2 da Fase dos Zumbis (Compra de cartas Z01–Z54 em ordem horária
 * nas Spawn Zones ativas, Double Spawn encadeado, wrap-around, Extra Activation e Necromante).
 */
export function debugRunSpawnStep(
  state: SoloMatchState,
  options?: { readonly dangerLevelOverride?: DangerLevel },
): DebugStepSummary {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const dangerLevel = options?.dangerLevelOverride ?? highestDangerLevelOf(state.match.characters)

  const spawnStepRes = resolveSpawnStep(
    {
      spawnState: state.match.spawning,
      deck: state.zombieDeck,
      spawnTokens: state.spawnTokens,
    },
    {
      dangerLevel,
      random: rng.next,
      unlockedColors: state.match.mission.activatedSpawnColors,
      survivorCount: state.match.participants.length,
    },
  )

  const addedEnemies: EnemyState[] = spawnStepRes.spawnedEnemies.map(rec => {
    const def = state.match.enemyDefinitions[rec.typeId]
    const necroToken =
      rec.typeId === 'necromancer'
        ? spawnStepRes.spawnTokens.find(t => t.ownerNecromancerId === rec.id)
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

  const nextEnemies = [...state.match.enemies, ...addedEnemies]
  const nextActiveSpawnZones = spawnStepRes.spawnTokens.filter(t => t.active).map(t => t.zoneId)

  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    spawning: spawnStepRes.spawnState,
    enemies: nextEnemies,
    spawnZones: nextActiveSpawnZones,
  }
  const nextMission = syncMissionState(nextMatchBase.mission, nextMatchBase, spawnStepRes.spawnTokens)

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    zombieDeck: spawnStepRes.deck,
    spawnTokens: spawnStepRes.spawnTokens,
    match: {
      ...nextMatchBase,
      mission: nextMission,
    },
  }

  const events: DebugSimulationEvent[] = []
  const spawnedCountByCardZone = new Map<string, number>()
  const spawnedIdsByCardZone = new Map<string, string[]>()

  for (const ev of spawnStepRes.events) {
    if (ev.type === 'ZOMBIES_SPAWNED') {
      const key = `${ev.cardId}@${ev.zoneId}`
      spawnedCountByCardZone.set(key, (spawnedCountByCardZone.get(key) ?? 0) + ev.count)
      spawnedIdsByCardZone.set(key, [...(spawnedIdsByCardZone.get(key) ?? []), ...ev.enemyIds])
      events.push({
        id: nextEventId('zspawn'),
        category: 'spawn',
        title: `Spawn: ${ev.count}× ${getEnemyTypeLabelPt(ev.enemyTypeId)} (${ev.cardId})`,
        detail: `Zona ${ev.zoneId} · IDs: ${ev.enemyIds.join(', ')}`,
        zoneId: ev.zoneId,
        cardId: ev.cardId,
      })
    } else if (ev.type === 'DOUBLE_SPAWN_QUEUED') {
      events.push({
        id: nextEventId('dbl'),
        category: 'card',
        title: `Double Spawn (${ev.multiplierCards}× na próxima zona)`,
        detail: `${ev.fromZoneId} → ${ev.nextZoneId}${ev.wrappedAround ? ' (wrap-around para 1ª zona!)' : ''}`,
        fromZoneId: ev.fromZoneId,
        toZoneId: ev.nextZoneId,
        zoneId: ev.nextZoneId,
      })
    } else if (ev.type === 'EXTRA_ACTIVATION_IGNORED_BLUE') {
      events.push({
        id: nextEventId('ex-blue'),
        category: 'card',
        title: `Extra Activation ignorada (${ev.cardId})`,
        detail: `Zona ${ev.zoneId}: no nível Azul, cartas de Ativação Extra não têm efeito.`,
        zoneId: ev.zoneId,
        cardId: ev.cardId,
      })
    } else if (ev.type === 'EXTRA_ACTIVATION_TRIGGERED') {
      events.push({
        id: nextEventId('ex-trig'),
        category: 'card',
        title: `Ativação Extra disparada: ${getEnemyTypeLabelPt(ev.enemyTypeId)}`,
        detail: `Motivo: ${ev.reason} · Zona ${ev.zoneId}${ev.cardId ? ` · Carta ${ev.cardId}` : ''}`,
        zoneId: ev.zoneId,
        cardId: ev.cardId,
      })
    } else if (ev.type === 'NECROMANCER_SPAWNED') {
      const necroKey = `necromancer@${ev.zoneId}`
      const extraFromImmediate = ev.immediateCardId
        ? (spawnedIdsByCardZone.get(`${ev.immediateCardId}@${ev.zoneId}`) ?? [])
        : []
      spawnedIdsByCardZone.set(necroKey, [
        ...(spawnedIdsByCardZone.get(necroKey) ?? []),
        ev.enemyId,
        ...extraFromImmediate,
      ])
      events.push({
        id: nextEventId('necro'),
        category: 'spawn',
        title: `Necromante surgiu na zona ${ev.zoneId}!`,
        detail: `Inimigo ${ev.enemyId} + Token ${ev.tokenId}${ev.immediateCardId ? ` + Carta imediata ${ev.immediateCardId}` : ''}`,
        zoneId: ev.zoneId,
        enemyId: ev.enemyId,
      })
    }
  }

  const drawnCards: DebugDrawnCardView[] = spawnStepRes.drawnCards.map(rec => {
    const card = state.zombieDeck.cardsById[rec.cardId]
    const directIds = spawnedIdsByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? []
    const necroIds =
      rec.category === 'necromancer'
        ? (spawnedIdsByCardZone.get(`necromancer@${rec.zoneId}`) ?? [])
        : []
    const spawnedEnemyIds = [...new Set([...directIds, ...necroIds])]
    const spawnedCount = Math.max(
      spawnedCountByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? 0,
      spawnedEnemyIds.length,
    )
    return {
      card,
      zoneId: rec.zoneId,
      dangerLevel,
      wrapAroundPass: rec.wrapAroundPass,
      reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
      effectSummary: formatZombieCardEffect(card, dangerLevel),
      spawnedCount,
      spawnedEnemyIds,
    }
  })

  const spawnedSummaries: SoloSpawnedEnemySummary[] = addedEnemies.map(e => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }))

  const msg = `Passo 2 (Spawn · Nível ${dangerLevel.toUpperCase()}): ${drawnCards.length} carta(s) comprada(s), ${spawnedSummaries.length} zumbi(s) spawnado(s).`

  return {
    ok: true,
    state: nextState,
    message: msg,
    events:
      events.length > 0
        ? events
        : [
            {
              id: nextEventId('spawn-none'),
              category: 'card',
              title: `Spawn concluído (${drawnCards.length} carta(s))`,
              detail: `Nível ${dangerLevel.toUpperCase()}: nenhum zumbi entrou nesta compra.`,
            },
          ],
    drawnCards,
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: spawnedSummaries,
    newlyDeadSurvivorIds: [],
    extraActivations: spawnStepRes.extraActivations.map(e => e.enemyTypeId),
  }
}

/**
 * Compra e resolve 1 carta de spawn isolada em uma zona escolhida (opcionalmente forçando
 * o ID da carta selecionada `Z01–Z54` no topo do baralho antes da compra).
 */
export function debugDrawSpawnCard(
  state: SoloMatchState,
  options: {
    readonly zoneId: ZoneId
    readonly forcedCardId?: string
    readonly dangerLevelOverride?: DangerLevel
  },
): DebugStepSummary {
  if (!state.match.navigation.graph.zones[options.zoneId]) {
    return emptyResult(state, `Zona "${options.zoneId}" não existe neste cenário.`, false)
  }

  let workingState = state
  if (options.forcedCardId) {
    const stacked = stackZombieDeckTop(workingState, [options.forcedCardId])
    if (!stacked.ok) return stacked
    workingState = stacked.state
  }

  // Isola a resolução apenas na zona escolhida usando um token temporário ativo
  const tempToken: BoardSpawnToken = {
    id: `debug-single-draw-${options.zoneId}`,
    zoneId: options.zoneId,
    kind: 'standard',
    color: 'red',
    active: true,
    clockwiseOrder: 0,
  }

  const singleZoneState: SoloMatchState = {
    ...workingState,
    spawnTokens: [tempToken],
  }

  const res = debugRunSpawnStep(singleZoneState, {
    dangerLevelOverride: options.dangerLevelOverride,
  })

  // Preserva tokens originais + eventuais tokens de Necromante recém-criados
  const newNecroTokens = res.state.spawnTokens.filter(t => t.id !== tempToken.id)
  const mergedTokens = [...workingState.spawnTokens, ...newNecroTokens]

  const finalState: SoloMatchState = {
    ...res.state,
    spawnTokens: mergedTokens,
    match: {
      ...res.state.match,
      spawnZones: mergedTokens.filter(t => t.active).map(t => t.zoneId),
    },
  }

  return {
    ...res,
    state: finalState,
    message: `Compra isolada em ${options.zoneId}: ${res.drawnCards.map(c => `${c.card.id} (${c.effectSummary})`).join(', ') || 'nenhuma carta'}.`,
  }
}

/**
 * Executa isoladamente o Passo 3 (End Phase): recarga gratuita de armas, restaura ações (PA),
 * limpa fichas de ruído/invisibilidade, rotaciona First Player Token e avança a rodada.
 */
export function debugRunEndPhase(state: SoloMatchState): DebugStepSummary {
  const unloadedSet = new Set(state.unloadedWeaponIds)
  const reloadables: ReloadableWeaponState[] = []
  for (const [charId, inv] of Object.entries(state.match.inventories)) {
    const allItems = [...inv.hands, ...inv.backpack, ...(inv.armor ? [inv.armor] : [])]
    for (const item of allItems) {
      const canonical = BLACK_PLAGUE_WEAPON_PROFILES[item.definitionId]
      const def =
        state.match.equipmentDeck.definitions[item.definitionId] ??
        DEFAULT_ITEM_DEFINITIONS[item.definitionId]
      const meta = (def?.metadata ?? {}) as Record<string, unknown>
      const reloadRequired = Boolean(canonical?.reloadRequired ?? meta.reloadRequired)
      if (!reloadRequired && !unloadedSet.has(item.instanceId)) continue
      reloadables.push({
        instanceId: item.instanceId,
        cardId: item.definitionId,
        name: def?.name ?? item.definitionId,
        reloadRequired,
        unloaded: unloadedSet.has(item.instanceId),
        dual: Boolean(canonical?.dual ?? meta.dual),
        ownerSurvivorId: charId,
      })
    }
  }
  const reloadRes = reloadAllWeaponsEndPhase(reloadables)

  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  for (const p of state.match.participants) {
    const ch = workingCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && def) {
      workingCharacters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn)
    }
  }

  const aliveTurnOrder = state.match.turnOrder.filter(pid => {
    const p = state.match.participants.find(item => item.playerId === pid)
    return p ? workingCharacters[p.characterId].health > 0 : false
  })
  const nextFirstPlayerIndex =
    aliveTurnOrder.length > 0 ? (state.firstPlayerIndex + 1) % aliveTurnOrder.length : 0
  const nextFirstPlayerId = aliveTurnOrder[nextFirstPlayerIndex] ?? state.match.turnOrder[0]

  const syncedMission = syncMissionState(state.match.mission, state.match, state.spawnTokens)
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok ? endRoundRes.state : { ...syncedMission, round: state.match.round + 1 }

  const nextState: SoloMatchState = {
    ...state,
    firstPlayerIndex: nextFirstPlayerIndex,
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
      navigation: syncNavEntities(state.match.navigation, workingCharacters, nextFirstPlayerId),
      mission: finalMission,
      characters: workingCharacters,
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
  }

  const nextFirstParticipant = state.match.participants.find(p => p.playerId === nextFirstPlayerId)
  const msg = `Passo 3 (End Phase): Rodada ${finalMission.round} iniciada · 1º Jogador: ${nextFirstParticipant?.displayName ?? nextFirstPlayerId} · Ruído limpo · ${reloadRes.reloadedWeaponIds.length} arma(s) recarregada(s).`

  return emptyResult(nextState, msg, true, [
    {
      id: nextEventId('end-phase'),
      category: 'phase',
      title: `End Phase → Rodada ${finalMission.round}`,
      detail: msg,
    },
  ])
}

/**
 * Simula o fim de rodada completo usando o comando real `end_turn` do motor (`dispatchSoloCommand`),
 * passando os turnos restantes dos sobreviventes até acionar toda a Fase dos Zumbis + Spawn + End Phase.
 */
export function debugRunFullRoundEnd(state: SoloMatchState): DebugStepSummary {
  if (state.match.mission.status !== 'in_progress') {
    return emptyResult(
      state,
      `Partida já encerrada (${state.match.mission.status}). Reinicie um preset para simular novamente.`,
      false,
    )
  }

  const prevEnemiesById = new Map(state.match.enemies.map(e => [e.id, e]))
  const prevHealthByChar = new Map(
    Object.entries(state.match.characters).map(([id, c]) => [id, c.health]),
  )
  const dangerLevelBefore = highestDangerLevelOf(state.match.characters)

  let current = state
  let roundResolution: ReturnType<typeof dispatchSoloCommand>['roundResolution'] = undefined
  let guard = 0
  const maxTurns = Math.max(12, state.match.participants.length + 2)

  while (guard < maxTurns && current.match.mission.status === 'in_progress') {
    guard += 1
    const res = dispatchSoloCommand(current, { type: 'end_turn' })
    if (!res.ok) {
      return emptyResult(current, res.message, false)
    }
    current = res.state
    if (res.roundResolution) {
      roundResolution = res.roundResolution
      break
    }
  }

  const events: DebugSimulationEvent[] = []
  const enemyMoves: DebugEnemyMoveRecord[] = []
  const newlyDeadSurvivorIds: string[] = []

  // Detecta movimentos de zumbis (preservando 1ª ação e 2ª ação de Corredor via roundResolution.enemyMoves)
  if (roundResolution?.enemyMoves && roundResolution.enemyMoves.length > 0) {
    for (const mv of roundResolution.enemyMoves) {
      enemyMoves.push({
        enemyId: mv.enemyId,
        typeId: mv.typeId,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        step: mv.step,
      })
      events.push({
        id: nextEventId('full-move'),
        category: 'move',
        title: `${getEnemyTypeLabelPt(mv.typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
        detail: `${mv.enemyId} · ${mv.step === 'runner_second_action' ? '2ª ação de Corredor' : 'Movimento normal'}`,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        zoneId: mv.toZoneId,
        enemyId: mv.enemyId,
      })
    }
  } else {
    for (const enemy of current.match.enemies) {
      const prev = prevEnemiesById.get(enemy.id)
      if (prev && prev.zoneId !== enemy.zoneId) {
        enemyMoves.push({
          enemyId: enemy.id,
          typeId: enemy.typeId,
          fromZoneId: prev.zoneId,
          toZoneId: enemy.zoneId,
          step: 'first_action',
        })
        events.push({
          id: nextEventId('full-move'),
          category: 'move',
          title: `${getEnemyTypeLabelPt(enemy.typeId)} andou (${prev.zoneId} → ${enemy.zoneId})`,
          detail: `${enemy.id} moveu-se na Fase dos Zumbis.`,
          fromZoneId: prev.zoneId,
          toZoneId: enemy.zoneId,
          zoneId: enemy.zoneId,
          enemyId: enemy.id,
        })
      }
    }
  }

  // Ataques e mortes
  const attacks = roundResolution?.enemyAttacks ?? []
  for (const atk of attacks) {
    const survivorName =
      current.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId
    const armorNote = atk.armorIgnored
      ? 'ignora armadura'
      : atk.blockedByArmor
        ? `bloqueado pela armadura (${atk.armorThreshold}+)`
        : atk.armorThreshold
          ? `armadura ${atk.armorThreshold}+ [${(atk.armorRolls ?? []).join(', ')}]`
          : 'sem armadura'
    events.push({
      id: nextEventId('full-atk'),
      category: 'attack',
      title: `Zumbi (${atk.enemyId}) atacou ${survivorName}`,
      detail: `Zona ${atk.zoneId} · Dano: ${atk.damageApplied} (${armorNote}) · HP: ${atk.remainingHealth}`,
      zoneId: atk.zoneId,
      enemyId: atk.enemyId,
      survivorId: atk.targetSurvivorId,
    })
  }

  for (const [charId, ch] of Object.entries(current.match.characters)) {
    const prevHp = prevHealthByChar.get(charId) ?? 0
    if (prevHp > 0 && ch.health <= 0) {
      newlyDeadSurvivorIds.push(charId)
      const name = current.match.characterDefinitions[charId]?.name ?? charId
      events.push({
        id: nextEventId('full-death'),
        category: 'death',
        title: `${name} morreu!`,
        detail: `Eliminado na Rodada ${roundResolution?.roundCompleted ?? state.match.round}. Inventário descartado.`,
        zoneId: ch.zoneId,
        survivorId: charId,
      })
    }
  }

  // Cartas compradas e spawns
  const spawned = roundResolution?.spawnedEnemies ?? []
  const drawnCards: DebugDrawnCardView[] = roundResolution?.drawnSpawnCards
    ? roundResolution.drawnSpawnCards
        .map((rec): DebugDrawnCardView | null => {
          const card = current.zombieDeck.cardsById[rec.cardId]
          if (!card) return null
          return {
            card,
            zoneId: rec.zoneId,
            dangerLevel: dangerLevelBefore,
            wrapAroundPass: rec.wrapAroundPass,
            reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
            effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
            spawnedCount: rec.spawnedEnemyIds.length,
            spawnedEnemyIds: rec.spawnedEnemyIds,
          }
        })
        .filter((c): c is DebugDrawnCardView => c !== null)
    : (roundResolution?.drawnSpawnCardIds ?? [])
        .map((cardId, idx): DebugDrawnCardView | null => {
          const card = current.zombieDeck.cardsById[cardId]
          if (!card) return null
          const activeTokens = current.spawnTokens.filter(t => t.active)
          const zoneId =
            activeTokens[idx % Math.max(1, activeTokens.length)]?.zoneId ??
            current.match.spawnZones[0] ??
            ''
          return {
            card,
            zoneId,
            dangerLevel: dangerLevelBefore,
            wrapAroundPass: idx >= activeTokens.length,
            reshuffledBeforeDraw: false,
            effectSummary: formatZombieCardEffect(card, dangerLevelBefore),
            spawnedCount: 0,
            spawnedEnemyIds: [],
          }
        })
        .filter((c): c is DebugDrawnCardView => c !== null)

  for (const cardView of drawnCards) {
    events.push({
      id: nextEventId('full-card'),
      category: 'card',
      title: `Carta comprada: ${cardView.card.id} (${cardView.card.labelPt})`,
      detail: `Nível ${cardView.dangerLevel.toUpperCase()}: ${cardView.effectSummary}`,
      zoneId: cardView.zoneId,
      cardId: cardView.card.id,
    })
  }

  for (const sp of spawned) {
    events.push({
      id: nextEventId('full-spawn'),
      category: 'spawn',
      title: `Reforço: ${getEnemyTypeLabelPt(sp.typeId)} em ${sp.zoneId}`,
      detail: `Inimigo ${sp.id} entrou no tabuleiro.`,
      zoneId: sp.zoneId,
      enemyId: sp.id,
    })
  }

  const msg = roundResolution
    ? `Fim da Rodada ${roundResolution.roundCompleted} → Rodada ${roundResolution.nextRound}: ${roundResolution.activatedEnemyCount} ativação(ões), ${attacks.length} ataque(s), ${enemyMoves.length} movimento(s), ${drawnCards.length} carta(s), ${spawned.length} reforço(s).`
    : 'Fim de rodada executado.'

  events.push({
    id: nextEventId('full-phase'),
    category: 'phase',
    title: `Rodada ${current.match.round} iniciada`,
    detail: msg,
  })

  return {
    ok: true,
    state: current,
    message: msg,
    events,
    drawnCards,
    enemyMoves,
    enemyAttacks: attacks,
    spawnedEnemies: spawned,
    newlyDeadSurvivorIds,
    extraActivations: roundResolution?.extraActivations ?? [],
  }
}

/**
 * Monta um estado de partida pronto para validar um cenário específico do gameplay loop.
 */
export function createDebugScenarioPreset(
  presetId: DebugScenarioPresetId,
  options: CreateDebugPresetOptions = {},
): DebugStepSummary {
  const scenarioId = options.scenarioId ?? 4
  const difficulty = options.difficulty ?? 'normal'
  const seed = options.seed ?? 2026
  const characterIds = options.characterIds ?? ['clovis', 'nelly', 'baldric']

  let state = createSoloMatch({
    scenarioId,
    difficulty,
    seed,
    characterIds,
    skipDifficultyInitialWave: presetId !== 'standard',
  })

  const firstCharId = state.match.participants[0].characterId
  const startZone = state.match.characters[firstCharId].zoneId
  const graph = state.match.navigation.graph
  const adjacentZones = getAccessibleZones(graph, startZone)
  const secondStepZones = adjacentZones.flatMap(z =>
    getAccessibleZones(graph, z).filter(n => n !== startZone && !adjacentZones.includes(n)),
  )
  const allZones = Object.keys(graph.zones)
  const events: DebugSimulationEvent[] = []

  if (presetId === 'zombie_attack_lethal') {
    state = debugSetSurvivorHealth(state, firstCharId, 1).state
    state = debugSpawnEnemy(state, { typeId: 'abomination', zoneId: startZone, count: 1 }).state
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: startZone, count: 1 }).state
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Ataque Letal & Morte pronto',
      detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} com 1 HP diante de Abominação + Lerdo em ${startZone}. Clique em "1. Ativar Zumbis" ou "Simular Fim de Rodada".`,
      zoneId: startZone,
    })
  } else if (presetId === 'zombie_movement_and_split') {
    const walkerZone = adjacentZones[0] ?? state.match.spawnZones[0] ?? startZone
    const runnerZone = secondStepZones[0] ?? adjacentZones[1] ?? state.match.spawnZones[0] ?? startZone
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: walkerZone, count: 2 }).state
    state = debugSpawnEnemy(state, { typeId: 'runner', zoneId: runnerZone, count: 1 }).state
    state = debugSpawnEnemy(state, { typeId: 'fatty', zoneId: walkerZone, count: 1 }).state
    state = debugSetZoneNoise(state, startZone, 2).state
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Movimento & Splitting pronto',
      detail: `Zumbis em ${walkerZone} e ${runnerZone} atraídos pelo ruído em ${startZone}. Clique em "1. Ativar Zumbis" para ver caminhada e 2ª ação de Corredor.`,
      zoneId: walkerZone,
    })
  } else if (presetId === 'double_spawn_chain') {
    state = stackZombieDeckTop(state, ['Z47', 'Z48', 'Z08', 'Z11', 'Z09', 'Z07']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Double Spawn Encadeado pronto',
      detail: 'Topo do Zombie Deck: Z47 (Double Spawn) → Z48 (Double Spawn) → Z08 → Z11 → Z09 → Z07. Clique em "2. Comprar Cartas & Spawnar".',
      cardId: 'Z47',
    })
  } else if (presetId === 'extra_activation') {
    state = debugSetSurvivorXp(state, firstCharId, 7).state
    const zZone = adjacentZones[0] ?? state.match.spawnZones[0] ?? startZone
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: zZone, count: 2 }).state
    state = stackZombieDeckTop(state, ['Z37', 'Z04', 'Z05']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Ativação Extra (Amarelo) pronto',
      detail: 'Sobrevivente em 7 XP (Amarelo), 2 Lerdos no tabuleiro e Z37 (Extra Activation: Walkers) no topo do baralho.',
      cardId: 'Z37',
    })
  } else if (presetId === 'necromancer_spawn') {
    state = stackZombieDeckTop(state, ['Z41', 'Z08', 'Z06']).state
    events.push({
      id: nextEventId('preset'),
      category: 'card',
      title: 'Preset: Spawn de Necromante pronto',
      detail: 'Z41 (Necromante) no topo do Zombie Deck seguido de Z08. Clique em "2. Comprar Cartas & Spawnar" para ver o Necromante criar um novo Spawn Token e puxar carta imediata.',
      cardId: 'Z41',
    })
  } else if (presetId === 'building_reveal') {
    const closedDoor = Object.values(graph.doors).find(d => d.state === 'closed')
    if (closedDoor) {
      const sideZone = closedDoor.zones[0]
      state = debugMoveSurvivor(state, firstCharId, sideZone).state
      events.push({
        id: nextEventId('preset'),
        category: 'sandbox',
        title: 'Preset: Porta & Spawn de Prédio pronto',
        detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} posicionado em ${sideZone} ao lado da porta fechada ${closedDoor.id}. Use "Abrir Porta" na barra de ações.`,
        zoneId: sideZone,
      })
    } else {
      events.push({
        id: nextEventId('preset'),
        category: 'sandbox',
        title: 'Preset: Porta & Spawn de Prédio',
        detail: `Cenário ${scenarioId} sem porta fechada inicial — selecione outro cenário com edifícios.`,
      })
    }
  } else if (presetId === 'combat_and_levelup') {
    state = debugSetSurvivorXp(state, firstCharId, 6).state
    state = debugSpawnEnemy(state, { typeId: 'walker', zoneId: startZone, count: 2 }).state
    const rangeZone = adjacentZones[0] ?? allZones[0]
    if (rangeZone && rangeZone !== startZone) {
      state = debugSpawnEnemy(state, { typeId: 'runner', zoneId: rangeZone, count: 1 }).state
    }
    events.push({
      id: nextEventId('preset'),
      category: 'sandbox',
      title: 'Preset: Combate & Level Up pronto',
      detail: `${state.match.characterDefinitions[firstCharId]?.name ?? firstCharId} com 6 XP (a 1 abate do nível Amarelo +1 PA) com zumbis em ${startZone}. Clique em "Atacar" na barra do herói.`,
      zoneId: startZone,
    })
  } else {
    events.push({
      id: nextEventId('preset'),
      category: 'phase',
      title: `Partida Padrão (Cenário ${scenarioId})`,
      detail: `${state.match.participants.length} sobrevivente(s), ${state.match.enemies.length} zumbi(s), ${state.spawnTokens.filter(t => t.active).length} Spawn Zone(s) ativa(s).`,
    })
  }

  return emptyResult(state, events[0]?.detail ?? 'Preset carregado.', true, events)
}
