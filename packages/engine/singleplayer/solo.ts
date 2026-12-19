import { rollDice } from '../random/dice.ts'
import {
  awardCharacterXp,
  getSkillsForTrigger,
  recordLightLost,
  type CharacterDefinition,
  type CharacterState,
  type DangerLevel,
} from '../characters/index.ts'
import {
  resolveAttack,
  type AttackKind,
  type CombatAttacker,
  type CombatEnemy,
  type CombatState,
  type WeaponProfile,
} from '../combat/index.ts'
import { activateHorde, type EnemyState } from '../enemies/index.ts'
import type { ItemDefinition } from '../equipment/index.ts'
import {
  checkInventoryConservation,
  discardItem,
  equipItem,
  searchItem,
  unequipItem,
} from '../inventory/index.ts'
import {
  applyMissionCommand,
  evaluateMissionOutcome,
  type MissionState,
} from '../missions/index.ts'
import { moveEntity, openDoor } from '../navigation/index.ts'
import { createTrackedSeededRandom } from '../persistence/index.ts'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  createPlayableMatch,
} from '../scenarios/index.ts'
import {
  checkPoolConservation,
  resolveSpawn,
  returnSpawnedEnemyToReserve,
  type SpawnState,
} from '../spawning/index.ts'
import type {
  SerializedSoloMatch,
  SoloCombatSummary,
  SoloCommand,
  SoloCommandResult,
  SoloDifficulty,
  SoloDifficultyMeta,
  SoloEnemyAttackRecord,
  SoloMatchConfig,
  SoloMatchState,
  SoloRoundResolution,
  SoloSpawnedEnemySummary,
} from './types.ts'

export const SOLO_SCHEMA_VERSION = 1 as const

export const SOLO_DIFFICULTY_META: Readonly<Record<SoloDifficulty, SoloDifficultyMeta>> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    summary: 'Hordas equilibradas para explorar o cenário e aprender o ritmo tático.',
    initialWalkersPerZone: 1,
    initialRunners: 0,
    extraSpawnsPerWave: 0,
  },
  veteran: {
    id: 'veteran',
    label: 'Veterano',
    summary: 'Mais zumbis desde a rodada 1 e ondas mais intensas em níveis maiores.',
    initialWalkersPerZone: 1,
    initialRunners: 1,
    extraSpawnsPerWave: 1,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Pesadelo',
    summary: 'Cerco implacável desde o início; exige coordenação precisa do esquadrão.',
    initialWalkersPerZone: 2,
    initialRunners: 1,
    extraSpawnsPerWave: 2,
  },
}

export function getSoloDifficultyMeta(difficulty: SoloDifficulty): SoloDifficultyMeta {
  return SOLO_DIFFICULTY_META[difficulty]
}

const UNARMED_PROFILE: WeaponProfile = {
  id: 'unarmed-strike',
  name: 'Golpe Improvisado',
  kind: 'melee',
  minRange: 0,
  maxRange: 0,
  dice: 1,
  accuracy: 5,
  damage: 1,
  actionCost: 1,
  requiresLineOfSight: false,
}

const DANGER_ORDER: readonly DangerLevel[] = ['blue', 'yellow', 'orange', 'red']

function highestDangerLevel(characters: readonly CharacterState[]): DangerLevel {
  let maxRank = 0
  for (const ch of characters) {
    if (ch.health <= 0) continue
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel)
    if (rank > maxRank) {
      maxRank = rank
    }
  }
  return DANGER_ORDER[maxRank] ?? 'blue'
}

function toWeaponProfile(itemDef: ItemDefinition): WeaponProfile | null {
  if (itemDef.category !== 'weapon' && itemDef.category !== 'spell') {
    return null
  }
  const meta = (itemDef.metadata ?? {}) as Record<string, unknown>
  const minRange = typeof meta.rangeMin === 'number' ? meta.rangeMin : 0
  const maxRange = typeof meta.rangeMax === 'number' ? meta.rangeMax : 0
  const dice = typeof meta.dice === 'number' ? meta.dice : 1
  const accuracy = typeof meta.accuracy === 'number' ? meta.accuracy : 4
  const damage = typeof meta.damage === 'number' ? meta.damage : 1
  const kind: AttackKind =
    itemDef.category === 'spell' ? 'magic' : maxRange > 0 ? 'ranged' : 'melee'
  return {
    id: itemDef.id,
    name: itemDef.name,
    kind,
    minRange,
    maxRange,
    dice,
    accuracy,
    damage,
    actionCost: 1,
    requiresLineOfSight: maxRange > 0,
  }
}

function getActiveParticipant(state: SoloMatchState) {
  const found = state.match.participants.find(p => p.playerId === state.match.activePlayerId)
  return found ?? state.match.participants[0]
}

function computeBonusActions(def: CharacterDefinition, charState: CharacterState): number {
  const skills = getSkillsForTrigger(charState, def, 'on_turn_start')
  let bonus = 0
  for (const skill of skills) {
    if (skill.effect.kind === 'bonus_actions') {
      bonus += skill.effect.value
    }
  }
  return bonus
}

function computeDamageReduction(def: CharacterDefinition, charState: CharacterState): number {
  const skills = getSkillsForTrigger(charState, def, 'before_damage')
  let reduction = 0
  for (const skill of skills) {
    if (skill.effect.kind === 'damage_reduction') {
      reduction += skill.effect.value
    }
  }
  return reduction
}

function computeAttackModifiers(def: CharacterDefinition, charState: CharacterState): {
  readonly diceBonus: number
  readonly accuracyModifier: number
} {
  const skills = getSkillsForTrigger(charState, def, 'before_attack')
  let diceBonus = 0
  let accuracyModifier = 0
  for (const skill of skills) {
    if (skill.effect.kind === 'bonus_dice') {
      diceBonus += skill.effect.value
    } else if (skill.effect.kind === 'accuracy_modifier') {
      accuracyModifier += skill.effect.value
    }
  }
  return { diceBonus, accuracyModifier }
}

function syncMissionSurvivors(
  mission: MissionState,
  state: SoloMatchState['match'],
): MissionState {
  const nextSurvivors: Record<string, MissionState['survivors'][string]> = {}
  for (const p of state.participants) {
    const ch = state.characters[p.characterId]
    const entity = state.navigation.entities[p.characterId]
    nextSurvivors[p.characterId] = {
      id: p.characterId,
      zoneId: entity?.zoneId ?? state.missionDefinition.startZoneId,
      alive: ch.health > 0,
    }
  }
  return {
    ...mission,
    survivors: nextSurvivors,
  }
}

function spawnEnemyWave(params: {
  readonly spawning: SpawnState
  readonly existingEnemies: readonly EnemyState[]
  readonly enemyDefinitions: SoloMatchState['match']['enemyDefinitions']
  readonly spawnZones: readonly string[]
  readonly dangerLevel: DangerLevel
  readonly difficulty: SoloDifficulty
  readonly rngNext: () => number
}): {
  readonly spawning: SpawnState
  readonly enemies: readonly EnemyState[]
  readonly spawned: readonly SoloSpawnedEnemySummary[]
} {
  let spawning = params.spawning
  const enemies = [...params.existingEnemies]
  const spawned: SoloSpawnedEnemySummary[] = []
  const meta = SOLO_DIFFICULTY_META[params.difficulty]

  if (params.spawnZones.length === 0) {
    return { spawning, enemies, spawned }
  }

  for (const zoneId of params.spawnZones) {
    const roll = Math.floor(params.rngNext() * 6) + 1
    let typeId = 'walker'
    let count = 1 + meta.extraSpawnsPerWave

    if (params.dangerLevel === 'blue') {
      typeId = roll >= 6 && params.difficulty !== 'normal' ? 'runner' : 'walker'
      count = Math.max(1, 1 + (meta.extraSpawnsPerWave > 0 && roll >= 5 ? 1 : 0))
    } else if (params.dangerLevel === 'yellow') {
      typeId = roll >= 5 ? 'runner' : 'walker'
      count = 1 + (roll >= 4 ? 1 : 0) + (meta.extraSpawnsPerWave > 0 ? 1 : 0)
    } else if (params.dangerLevel === 'orange') {
      typeId = roll === 6 ? 'fatty' : roll >= 4 ? 'runner' : 'walker'
      count = typeId === 'fatty' ? 1 : 2 + meta.extraSpawnsPerWave
    } else {
      typeId = roll === 6 ? 'abomination' : roll >= 5 ? 'fatty' : roll >= 3 ? 'runner' : 'walker'
      count = typeId === 'abomination' ? 1 : 2 + meta.extraSpawnsPerWave
    }

    const res = resolveSpawn(spawning, {
      typeId,
      zoneId,
      count,
      exhaustionPolicy: 'cap_to_available',
    })
    if (res.ok) {
      spawning = res.state
      for (const rec of res.spawnedEnemies) {
        const def = params.enemyDefinitions[rec.typeId]
        enemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: def?.maxHealth ?? 1,
        })
        spawned.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
        })
      }
    }
  }

  return { spawning, enemies, spawned }
}

/**
 * Cria uma partida Single Player pura, determinística e pronta para jogar,
 * com 1 a 6 sobreviventes controlados pelo mesmo jogador e onda inicial de inimigos.
 */
export function createSoloMatch(config: SoloMatchConfig): SoloMatchState {
  const difficulty: SoloDifficulty = config.difficulty ?? 'normal'
  const meta = SOLO_DIFFICULTY_META[difficulty]

  const requestedIds =
    config.characterIds.length > 0
      ? config.characterIds
      : DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(c => c.id)

  if (requestedIds.length < 1 || requestedIds.length > 6) {
    throw new Error('Modo single player aceita entre 1 e 6 sobreviventes.')
  }

  const uniqueIds = new Set(requestedIds)
  if (uniqueIds.size !== requestedIds.length) {
    throw new Error('Não é permitido selecionar sobreviventes duplicados no modo single player.')
  }

  const seed = Number.isInteger(config.seed) ? (config.seed as number) : 2026
  const participants = requestedIds.map((characterId, idx) => ({
    playerId: `solo-${idx + 1}`,
    characterId,
  }))

  const baseMatch = createPlayableMatch({
    scenarioId: config.scenarioId,
    seed,
    participants,
    matchId: config.matchId ?? `solo-${String(config.scenarioId)}-${seed}`,
  })

  // Spawna onda inicial nas zonas de spawn respeitando o estoque finito
  let spawning = baseMatch.spawning
  const initialEnemies: EnemyState[] = []
  const activeSpawnZones = baseMatch.spawnZones.slice(0, 2)

  for (const zoneId of activeSpawnZones) {
    const walkerSpawn = resolveSpawn(spawning, {
      typeId: 'walker',
      zoneId,
      count: meta.initialWalkersPerZone,
      exhaustionPolicy: 'cap_to_available',
    })
    if (walkerSpawn.ok) {
      spawning = walkerSpawn.state
      for (const rec of walkerSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  if (meta.initialRunners > 0 && baseMatch.spawnZones.length > 0) {
    const runnerZone = baseMatch.spawnZones[baseMatch.spawnZones.length - 1]
    const runnerSpawn = resolveSpawn(spawning, {
      typeId: 'runner',
      zoneId: runnerZone,
      count: meta.initialRunners,
      exhaustionPolicy: 'cap_to_available',
    })
    if (runnerSpawn.ok) {
      spawning = runnerSpawn.state
      for (const rec of runnerSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  const poolCheck = checkPoolConservation(spawning)
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas no setup solo: ${poolCheck.violations.join(' | ')}`)
  }

  const cardCheck = checkInventoryConservation(
    baseMatch.equipmentDeck,
    Object.values(baseMatch.inventories),
    baseMatch.conservation.expectedEquipmentCards,
  )
  if (!cardCheck.valid) {
    throw new Error(`Falha de conservação de cartas no setup solo.`)
  }

  return {
    mode: 'singleplayer',
    difficulty,
    match: {
      ...baseMatch,
      spawning,
      enemies: initialEnemies,
    },
    rngCallsConsumed: 0,
    stats: {
      enemiesEliminated: 0,
      totalXpEarned: 0,
      searchesPerformed: 0,
      doorsOpened: 0,
      roundsCompleted: 0,
    },
    lastCombat: null,
    lastRoundResolution: null,
  }
}

/**
 * Despacha um comando no modo Single Player preservando todas as invariantes do motor:
 * revisão monotônica, conservação de cartas e miniaturas, RNG rastreável e bloqueio pós-fim.
 */
export function dispatchSoloCommand(
  state: SoloMatchState,
  command: SoloCommand,
): SoloCommandResult {
  // Navegação mantém um saldo próprio. Reconciliar também saves anteriores a esta regra.
  const result = resolveSoloCommand(syncActions(state), command)
  if (!result.ok) return { ...result, state }
  return { ...result, state: syncActions(result.state) }
}

function syncActions(state: SoloMatchState): SoloMatchState {
  const { match } = state
  const { navigation } = match
  const entities = { ...navigation.entities }
  let changed = false
  for (const [id, character] of Object.entries(match.characters)) {
    if (entities[id] && entities[id].actionsRemaining !== character.actionsRemaining) {
      entities[id] = { ...entities[id], actionsRemaining: character.actionsRemaining }
      changed = true
    }
  }
  return changed ? { ...state, match: { ...match, navigation: { ...navigation, entities } } } : state
}

function addNoise(state: SoloMatchState, zone: string) {
  return { ...state.noiseByZone, [zone]: (state.noiseByZone?.[zone] ?? 0) + 1 }
}

function resolveSoloCommand(state: SoloMatchState, command: SoloCommand): SoloCommandResult {
  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      message: `A partida já foi encerrada (${state.match.mission.status === 'victory' ? 'Vitória' : 'Derrota'}).`,
    }
  }

  const activeParticipant = getActiveParticipant(state)
  const activeCharId = activeParticipant.characterId
  const activeChar = state.match.characters[activeCharId]
  const activeDef = state.match.characterDefinitions[activeCharId]
  const actorName = activeDef?.name ?? activeParticipant.displayName

  const zone = state.match.navigation.entities[activeCharId].zoneId
  if (command.type === 'move') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const res = moveEntity(state.match.navigation, {
      commandId: `solo-move-${state.match.revision + 1}`,
      entityId: activeCharId,
      playerId: state.match.activePlayerId,
      targetZoneId: command.targetZoneId,
    })

    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_MOVE',
        message: res.errorMessage ?? 'Movimento inválido.',
      }
    }

    const spent = Math.max(1, res.costApplied)
    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: res.state,
      characters: {
        ...state.match.characters,
        [activeCharId]: {
          ...activeChar,
          zoneId: command.targetZoneId,
          actionsRemaining: Math.max(0, activeChar.actionsRemaining - spent),
        },
      },
    }

    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
    }

    const suffix =
      outcome.state.status === 'victory'
        ? ` Vitória: ${outcome.state.outcomeReason ?? 'Missão concluída!'}`
        : ''

    return {
      ok: true,
      state: nextState,
      message: `${actorName} moveu para ${command.targetZoneId} (-${spent} ação).${suffix}`,
    }
  }

  if (command.type === 'open_door') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const res = openDoor(state.match.navigation, {
      commandId: `solo-door-${state.match.revision + 1}`,
      entityId: activeCharId,
      playerId: state.match.activePlayerId,
      doorId: command.doorId,
    })

    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_DOOR',
        message: res.errorMessage ?? 'Não foi possível abrir o portão.',
      }
    }

    const tools = state.match.inventories[activeCharId].hands
      .map(item => state.match.equipmentDeck.definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId])
      .filter(item => item?.metadata?.opensDoor)
    const weapon = tools.find(item => item.metadata?.automaticDoor) ?? tools[0]
    if (!weapon) {
      return { ok: false, state, errorCode: 'NO_DOOR_TOOL', message: 'Equipe uma arma capaz de abrir portas.' }
    }
    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const automatic = weapon.metadata?.automaticDoor === true
    const accuracy = Number(weapon.metadata?.accuracy)
    const { rolls, hits } = automatic ? { rolls: [], hits: 0 }
      : rollDice(Number(weapon.metadata?.dice), rng.next, { accuracy })
    const opened = automatic || hits > 0
    const noisy = weapon.metadata?.silentDoor !== true
    const attempt = automatic ? 'sem rolagem' : `[${rolls.join(', ')}] • precisa de ${accuracy}+`
    return {
      ok: true,
      doorAttempt: { weaponName: weapon.name, opened, rolls, hits, accuracy },
      state: {
        ...state,
        rngCallsConsumed: rng.checkpoint().callsConsumed,
        noiseByZone: noisy ? addNoise(state, zone) : state.noiseByZone,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: opened ? res.state : state.match.navigation,
          characters: {
            ...state.match.characters,
            [activeCharId]: { ...activeChar, actionsRemaining: activeChar.actionsRemaining - 1 },
          },
        },
        stats: { ...state.stats, doorsOpened: state.stats.doorsOpened + Number(opened) },
      },
      message: `${actorName} • ${weapon.name} ${attempt} • porta ${opened ? 'aberta' : 'fechada'}${noisy ? ' • +1 barulho' : ''}.`,
    }
  }

  if (command.type === 'search') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    if (state.match.navigation.graph.zones[zone]?.category !== 'building') {
      return { ok: false, state, errorCode: 'SEARCH_OUTSIDE', message: 'Entre numa construção para vasculhar.' }
    }
    if (state.match.enemies.some(e => e.health > 0 && e.zoneId === zone)) {
      return { ok: false, state, errorCode: 'SEARCH_OCCUPIED', message: 'Elimine os zumbis da zona para vasculhar.' }
    }
    if (state.searchedBy?.includes(activeCharId)) {
      return { ok: false, state, errorCode: 'ALREADY_SEARCHED', message: `${actorName} já vasculhou neste turno.` }
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const searchRes = searchItem(
      state.match.equipmentDeck,
      state.match.inventories[activeCharId],
      { random: rng.next, preferSlot: command.preferSlot ?? 'backpack' },
    )

    if (!searchRes.ok || !searchRes.item) {
      return {
        ok: false,
        state,
        errorCode: searchRes.errorCode ?? 'DECK_EXHAUSTED',
        message: searchRes.errorMessage ?? 'Não foi possível buscar equipamentos nesta zona.',
      }
    }

    const itemDef =
      state.match.equipmentDeck.definitions[searchRes.item.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[searchRes.item.definitionId]

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      searchedBy: [...(state.searchedBy ?? []), activeCharId],
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        equipmentDeck: searchRes.deck,
        inventories: {
          ...state.match.inventories,
          [activeCharId]: searchRes.inventory,
        },
        characters: {
          ...state.match.characters,
          [activeCharId]: {
            ...activeChar,
            actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
          },
        },
      },
      stats: {
        ...state.stats,
        searchesPerformed: state.stats.searchesPerformed + 1,
      },
    }

    return {
      ok: true,
      state: nextState,
      message: `${actorName} buscou e encontrou ${itemDef?.name ?? searchRes.item.definitionId} (-1 ação).`,
    }
  }

  if (command.type === 'equip') {
    if (activeChar.actionsRemaining <= 0) {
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
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_EQUIP',
        message: res.errorMessage ?? 'Não foi possível equipar o item.',
      }
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: {
            ...state.match.characters,
            [activeCharId]: {
              ...activeChar,
              actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
            },
          },
        },
      },
      message: `${actorName} equipou um item (-1 ação).`,
    }
  }

  if (command.type === 'unequip') {
    if (activeChar.actionsRemaining <= 0) {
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
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: {
            ...state.match.characters,
            [activeCharId]: {
              ...activeChar,
              actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
            },
          },
        },
      },
      message: `${actorName} guardou o item na mochila (-1 ação).`,
    }
  }

  if (command.type === 'discard') {
    const res = discardItem(
      state.match.inventories[activeCharId],
      state.match.equipmentDeck,
      command.instanceId,
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_DISCARD',
        message: res.errorMessage ?? 'Não foi possível descartar o item.',
      }
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          equipmentDeck: res.deck ?? state.match.equipmentDeck,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
        },
      },
      message: `${actorName} descartou um item.`,
    }
  }

  if (command.type === 'attack') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para atacar.`,
      }
    }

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
    const weapons: Record<string, WeaponProfile> = {
      [UNARMED_PROFILE.id]: UNARMED_PROFILE,
    }
    const equippedWeaponIds: string[] = []

    for (const handItem of inv.hands) {
      const def =
        state.match.equipmentDeck.definitions[handItem.definitionId] ??
        DEFAULT_ITEM_DEFINITIONS[handItem.definitionId]
      if (!def) continue
      const profile = toWeaponProfile(def)
      if (profile) {
        weapons[profile.id] = profile
        if (!equippedWeaponIds.includes(profile.id)) {
          equippedWeaponIds.push(profile.id)
        }
      }
    }
    if (equippedWeaponIds.length === 0) {
      equippedWeaponIds.push(UNARMED_PROFILE.id)
    }

    const chosenWeaponId =
      command.weaponId && equippedWeaponIds.includes(command.weaponId)
        ? command.weaponId
        : equippedWeaponIds[0]

    const attackerZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const target =
      command.targetEnemyId
        ? livingEnemies.find(e => e.id === command.targetEnemyId)
        : livingEnemies.find(e => e.zoneId === attackerZone) ?? livingEnemies[0]

    if (!target) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: 'Alvo selecionado não encontrado.',
      }
    }

    const { diceBonus, accuracyModifier } = computeAttackModifiers(activeDef, activeChar)

    const attackers: Record<string, CombatAttacker> = {
      [activeCharId]: {
        id: activeCharId,
        controllerId: state.match.activePlayerId,
        zoneId: attackerZone,
        actionsRemaining: activeChar.actionsRemaining,
        equippedWeaponIds,
        diceBonus,
        accuracyModifier,
      },
    }

    const combatEnemies: Record<string, CombatEnemy> = {}
    for (const enemy of livingEnemies) {
      const def = state.match.enemyDefinitions[enemy.typeId]
      combatEnemies[enemy.id] = {
        id: enemy.id,
        typeId: enemy.typeId,
        zoneId: enemy.zoneId,
        health: enemy.health,
        armor: def?.armor ?? 1,
        rewardXp: def?.maxHealth ?? 1,
      }
    }

    const reservesByType: Record<string, number> = {}
    for (const [typeId, pool] of Object.entries(state.match.spawning.pools)) {
      reservesByType[typeId] = pool.available
    }

    const combatState: CombatState = {
      graph: state.match.navigation.graph,
      activePlayerId: state.match.activePlayerId,
      attackers,
      weapons,
      enemies: combatEnemies,
      reservesByType,
      defeatedEnemyIds: [],
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const attackRes = resolveAttack(
      combatState,
      {
        attackerId: activeCharId,
        playerId: state.match.activePlayerId,
        weaponId: chosenWeaponId,
        targetEnemyId: target.id,
      },
      rng.next,
    )

    if (!attackRes.ok) {
      return {
        ok: false,
        state,
        errorCode: attackRes.errorCode ?? 'ATTACK_REJECTED',
        message: attackRes.errorMessage ?? 'Ataque fora de alcance ou bloqueado.',
      }
    }

    const targetDef = state.match.enemyDefinitions[target.typeId]
    const xpGained = attackRes.enemyDefeated ? (targetDef?.maxHealth ?? 1) : 0
    const nextCharWithXp = awardCharacterXp(activeChar, activeDef, xpGained)
    const spentActions = Math.max(1, attackRes.costApplied)

    let nextSpawning = state.match.spawning
    let nextEnemies: EnemyState[]
    if (attackRes.enemyDefeated) {
      nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, target.id)
      nextEnemies = state.match.enemies.filter(e => e.id !== target.id)
    } else {
      const updatedEnemy = attackRes.state.enemies[target.id]
      nextEnemies = state.match.enemies.map(e =>
        e.id === target.id ? { ...e, health: updatedEnemy?.health ?? e.health } : e,
      )
    }

    const weaponProfile = weapons[chosenWeaponId]
    const noisyAttack = (state.match.equipmentDeck.definitions[chosenWeaponId] ?? DEFAULT_ITEM_DEFINITIONS[chosenWeaponId])?.noisy
    const combatSummary: SoloCombatSummary = {
      attackId: `solo-atk-${state.match.revision + 1}`,
      attackerId: activeCharId,
      attackerName: actorName,
      weaponId: weaponProfile.id,
      weaponName: weaponProfile.name,
      targetEnemyId: target.id,
      targetName: targetDef?.name ?? target.typeId,
      rolls: attackRes.roll?.rolls ?? [],
      accuracy: weaponProfile.accuracy,
      hits: attackRes.roll?.hits ?? 0,
      totalDamage: attackRes.totalDamage,
      enemyDefeated: attackRes.enemyDefeated,
      xpGained,
    }

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        spawning: nextSpawning,
        enemies: nextEnemies,
        characters: {
          ...state.match.characters,
          [activeCharId]: {
            ...nextCharWithXp,
            actionsRemaining: Math.max(0, nextCharWithXp.actionsRemaining - spentActions),
          },
        },
      },
      stats: {
        ...state.stats,
        enemiesEliminated: state.stats.enemiesEliminated + (attackRes.enemyDefeated ? 1 : 0),
        totalXpEarned: state.stats.totalXpEarned + xpGained,
      },
      noiseByZone: noisyAttack ? addNoise(state, zone) : state.noiseByZone,
      lastCombat: combatSummary,
    }

    return {
      ok: true,
      state: nextState,
      combat: combatSummary,
      message: `${actorName} atacou ${combatSummary.targetName} com ${combatSummary.weaponName}: [${combatSummary.rolls.join(', ')}] → ${combatSummary.hits} acerto(s)${combatSummary.enemyDefeated ? ' (eliminado!)' : ''}.`,
    }
  }

  if (command.type === 'interact') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para interagir.`,
      }
    }

    const currentZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const syncedMission = syncMissionSurvivors(state.match.mission, state.match)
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

    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        mission: missionRes.state,
        characters: {
          ...state.match.characters,
          [activeCharId]: {
            ...activeChar,
            actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
          },
        },
      },
    }

    return {
      ok: true,
      state: nextState,
      message: `${actorName} acendeu o farol na zona ${currentZone}!`,
    }
  }

  // --- END TURN (e fase da horda + spawn quando a rodada completa) ---
  const livingTurnOrder = state.match.turnOrder.filter(playerId => {
    const p = state.match.participants.find(item => item.playerId === playerId)
    return p ? state.match.characters[p.characterId].health > 0 : false
  })

  if (livingTurnOrder.length === 0) {
    const defeatedMission = evaluateMissionOutcome(
      state.match.missionDefinition,
      syncMissionSurvivors(state.match.mission, state.match),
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

  const currentPos = livingTurnOrder.indexOf(state.match.activePlayerId)
  const nextPos = currentPos === -1 ? 0 : (currentPos + 1) % livingTurnOrder.length
  const wrappedRound = nextPos === 0
  const nextPlayerId = livingTurnOrder[nextPos]
  const nextParticipant = state.match.participants.find(p => p.playerId === nextPlayerId)!

  if (!wrappedRound) {
    const nextState: SoloMatchState = {
      ...state,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        activePlayerId: nextPlayerId,
        navigation: {
          ...state.match.navigation,
          activePlayerId: nextPlayerId,
        },
      },
    }
    return {
      ok: true,
      state: nextState,
      message: `Turno de ${actorName} encerrado. Próximo sobrevivente: ${nextParticipant.displayName}.`,
    }
  }

  // Fim de rodada: ativar horda -> aplicar dano/luzes -> spawn -> avaliar vitória/derrota -> restaurar ações
  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const survivorRecord = Object.fromEntries(
    state.match.participants.map(p => [
      p.characterId,
      {
        id: p.characterId,
        zoneId:
          state.match.navigation.entities[p.characterId]?.zoneId ??
          state.match.missionDefinition.startZoneId,
        health: state.match.characters[p.characterId].health,
      },
    ]),
  )

  const hordeRes = activateHorde({
    graph: state.match.navigation.graph,
    enemies: livingEnemyRecord,
    definitions: state.match.enemyDefinitions,
    survivors: survivorRecord,
    noiseByZone: state.noiseByZone ?? {},
    litZones: state.match.mission.litZones,
  })

  const updatedCharacters: Record<string, CharacterState> = { ...state.match.characters }
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const extinguishedLights: string[] = []

  for (const decision of hordeRes.decisions) {
    if (decision.action.kind === 'attack_survivor') {
      const targetId = decision.action.targetSurvivorId
      const targetChar = updatedCharacters[targetId]
      const targetDef = state.match.characterDefinitions[targetId]
      if (targetChar && targetChar.health > 0) {
        const reduction = targetDef ? computeDamageReduction(targetDef, targetChar) : 0
        const applied = Math.max(0, decision.action.damage - reduction)
        const remainingHealth = Math.max(0, targetChar.health - applied)
        updatedCharacters[targetId] = {
          ...targetChar,
          health: remainingHealth,
        }
        enemyAttacks.push({
          enemyId: decision.action.enemyId,
          targetSurvivorId: targetId,
          zoneId: decision.action.zoneId,
          damageApplied: applied,
          remainingHealth,
        })
      }
    } else if (decision.action.kind === 'extinguish_light') {
      if (!extinguishedLights.includes(decision.action.zoneId)) {
        extinguishedLights.push(decision.action.zoneId)
      }
    }
  }

  let nextMission = syncMissionSurvivors(state.match.mission, {
    ...state.match,
    characters: updatedCharacters,
  })
  let nextPressure = state.match.pressure

  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'EXTINGUISH_LIGHT',
      zoneId,
    })
    if (extRes.ok) {
      nextMission = extRes.state
      const pressureRes = recordLightLost(nextPressure, updatedCharacters, 1)
      nextPressure = pressureRes.pressure
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        updatedCharacters[cid] = cstate
      }
    }
  }

  // Spawn de novos inimigos usando RNG rastreável
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const topDanger = highestDangerLevel(Object.values(updatedCharacters))
  const waveRes = spawnEnemyWave({
    spawning: state.match.spawning,
    existingEnemies: Object.values(hordeRes.state.enemies),
    enemyDefinitions: state.match.enemyDefinitions,
    spawnZones: state.match.spawnZones,
    dangerLevel: topDanger,
    difficulty: state.difficulty,
    rngNext: rng.next,
  })

  // Avalia fim da rodada na missão (vitória primeiro, depois derrota)
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok ? endRoundRes.state : nextMission

  // Restaura ações dos sobreviventes vivos para a nova rodada
  for (const p of state.match.participants) {
    const ch = updatedCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && def) {
      updatedCharacters[p.characterId] = {
        ...ch,
        actionsRemaining: def.baseActionsPerTurn + computeBonusActions(def, ch),
      }
    }
  }

  // Encontra primeiro sobrevivente vivo da nova rodada
  const nextLivingPlayerId =
    state.match.turnOrder.find(pid => {
      const p = state.match.participants.find(item => item.playerId === pid)
      return p ? updatedCharacters[p.characterId].health > 0 : false
    }) ?? nextPlayerId

  const roundResolution: SoloRoundResolution = {
    roundCompleted: state.match.round,
    nextRound: finalMission.round,
    activatedEnemyCount: hordeRes.activatedEnemyIds.length,
    enemyAttacks,
    extinguishedLights,
    spawnedEnemies: waveRes.spawned,
    pressureLevel: nextPressure.level,
    missionStatus: finalMission.status,
  }

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextLivingPlayerId,
      navigation: {
        ...state.match.navigation,
        activePlayerId: nextLivingPlayerId,
      },
      mission: finalMission,
      pressure: nextPressure,
      characters: updatedCharacters,
      spawning: waveRes.spawning,
      enemies: waveRes.enemies,
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
    searchedBy: [],
    noiseByZone: {},
    lastRoundResolution: roundResolution,
  }

  const attackSummary =
    enemyAttacks.length > 0 ? ` ${enemyAttacks.length} ataque(s) contra sobreviventes.` : ''
  const spawnSummary =
    waveRes.spawned.length > 0 ? ` ${waveRes.spawned.length} reforço(s) surgiram.` : ''

  return {
    ok: true,
    state: nextState,
    roundResolution,
    message: `Fim da Rodada ${state.match.round}. Horda ativada (${hordeRes.activatedEnemyIds.length} inimigo(s)).${attackSummary}${spawnSummary}`,
  }
}

export function serializeSoloMatch(state: SoloMatchState, savedAt = new Date().toISOString()): string {
  const payload: SerializedSoloMatch = {
    schemaVersion: SOLO_SCHEMA_VERSION,
    savedAt,
    state,
  }
  return JSON.stringify(payload)
}

export function deserializeSoloMatch(raw: string): SoloMatchState {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSON de partida single player inválido.')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as SerializedSoloMatch).schemaVersion !== SOLO_SCHEMA_VERSION ||
    typeof (parsed as SerializedSoloMatch).state !== 'object' ||
    (parsed as SerializedSoloMatch).state === null ||
    (parsed as SerializedSoloMatch).state.mode !== 'singleplayer'
  ) {
    throw new Error('Formato ou versão incompatível de partida single player.')
  }

  return (parsed as SerializedSoloMatch).state
}
