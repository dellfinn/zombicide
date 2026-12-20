import {
  CORE_SURVIVOR_DEFINITIONS,
  createSurvivorState,
  isCoreSurvivorId,
  type CharacterDefinition,
  type CharacterState,
} from '../../characters/index.ts'
import {
  BLACK_PLAGUE_ENEMY_DEFINITIONS,
  type EnemyState,
} from '../../enemies/index.ts'
import { checkInventoryConservation } from '../../inventory/index.ts'
import { createSeededRandom } from '../../random/index.ts'
import {
  DEFAULT_CHARACTER_CATALOG,
  createPlayableMatch,
  getScenarioSpec,
} from '../../scenarios/index.ts'
import {
  applySevenPlusSurvivorsScaling,
  BLACK_PLAGUE_ZOMBIE_DECK,
  checkPoolConservation,
  createZombieDeckState,
  resolveSpawn,
  type BoardSpawnToken,
} from '../../spawning/index.ts'
import type {
  SoloDifficulty,
  SoloDifficultyMeta,
  SoloMatchConfig,
  SoloMatchState,
} from '../types.ts'
import { syncNavigationEntities } from './stateSync.ts'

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

function createExtraSurvivorDef(id: string, index: number): CharacterDefinition {
  return {
    id,
    name: `Sobrevivente ${index}`,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ['short-sword'],
    skills: [
      {
        id: 'plus_1_die_combat',
        skillId: 'plus_1_die_combat',
        name: '+1 dado: Combate',
        description: 'Adiciona +1 dado em ataques de combate.',
        trigger: 'before_attack',
        unlockAt: 'blue',
        effect: { kind: 'bonus_dice', value: 1 },
      },
      {
        id: 'plus_1_action',
        skillId: 'plus_1_action',
        name: '+1 Ação',
        description: '+1 ação no início do turno.',
        trigger: 'on_turn_start',
        unlockAt: 'yellow',
        effect: { kind: 'bonus_actions', value: 1 },
      },
    ],
  }
}

/**
 * Cria uma partida Single Player pura, determinística e pronta para jogar,
 * suportando 1 a 9+ sobreviventes, distribuição cooperativa de equipamento inicial,
 * baralho oficial de 54 cartas de Zumbi e todas as 10 categorias de regras Black Plague.
 */
export function createSoloMatch(config: SoloMatchConfig): SoloMatchState {
  const difficulty: SoloDifficulty = config.difficulty ?? 'normal'
  const meta = SOLO_DIFFICULTY_META[difficulty]

  const requestedIds =
    config.characterIds.length > 0
      ? config.characterIds
      : DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(c => c.id)

  if (requestedIds.length < 1) {
    throw new Error('Modo single player exige ao menos 1 sobrevivente.')
  }

  const uniqueIds = new Set(requestedIds)
  if (uniqueIds.size !== requestedIds.length) {
    throw new Error('Não é permitido selecionar sobreviventes duplicados no modo single player.')
  }

  const seed = Number.isInteger(config.seed) ? (config.seed as number) : 2026

  const baseCatalog: CharacterDefinition[] = config.characterCatalog
    ? [...config.characterCatalog]
    : Object.values(CORE_SURVIVOR_DEFINITIONS)
  const catalogIds = new Set(baseCatalog.map(c => c.id))
  let extraCounter = baseCatalog.length + 1
  for (const id of requestedIds) {
    if (!catalogIds.has(id)) {
      baseCatalog.push(createExtraSurvivorDef(id, extraCounter))
      catalogIds.add(id)
      extraCounter += 1
    }
  }

  const participants = requestedIds.map((characterId, idx) => ({
    playerId: `solo-${idx + 1}`,
    characterId,
  }))

  const baseMatch = createPlayableMatch({
    scenarioId: config.scenarioId,
    seed,
    participants,
    matchId: config.matchId ?? `solo-${String(config.scenarioId)}-${seed}`,
    characterCatalog: JSON.parse(JSON.stringify(baseCatalog)) as CharacterDefinition[],
    ...(config.startingEquipmentAssignment
      ? { startingEquipmentAssignment: config.startingEquipmentAssignment }
      : {}),
  })

  const upgradedCharacters: Record<string, CharacterState> = { ...baseMatch.characters }
  for (const p of baseMatch.participants) {
    if (isCoreSurvivorId(p.characterId)) {
      const prev = baseMatch.characters[p.characterId]
      upgradedCharacters[p.characterId] = createSurvivorState(p.characterId, {
        controllerId: prev.controllerId,
        zoneId: prev.zoneId,
        xp: prev.xp,
        pressureLevel: prev.pressureLevel,
      })
    }
  }

  const excludeNecro = baseMatch.missionDefinition.officialQuest?.excludeNecromancerCards === true
  const deckCards = excludeNecro
    ? BLACK_PLAGUE_ZOMBIE_DECK.filter(c => c.category !== 'necromancer')
    : BLACK_PLAGUE_ZOMBIE_DECK
  const zombieDeckRng = createSeededRandom(seed ^ 0x5a01b1e)
  const zombieDeck = createZombieDeckState({
    cards: deckCards,
    random: zombieDeckRng,
    shuffle: true,
  })

  let spawnTokens: BoardSpawnToken[] = baseMatch.spawnZones.map((zoneId, idx) => ({
    id: `spawn-std-${idx + 1}`,
    zoneId,
    kind: 'standard',
    color: 'red',
    active: true,
    clockwiseOrder: idx,
  }))

  for (const cs of baseMatch.missionDefinition.coloredSpawnZones ?? []) {
    spawnTokens.push({
      id: `spawn-colored-${cs.color}-${cs.zoneId}`,
      zoneId: cs.zoneId,
      kind: 'colored',
      color: cs.color,
      active: cs.initiallyActive,
      clockwiseOrder: spawnTokens.length,
    })
  }

  if (participants.length >= 7) {
    spawnTokens = [...applySevenPlusSurvivorsScaling(spawnTokens, participants.length)]
  }

  let spawning = baseMatch.spawning
  const initialEnemies: EnemyState[] = []
  const scenarioSpec = getScenarioSpec(baseMatch.scenarioNumber)
  const specInitialEnemies = scenarioSpec.initialEnemies ?? []

  for (const preset of specInitialEnemies) {
    const presetSpawn = resolveSpawn(spawning, {
      typeId: preset.typeId,
      zoneId: preset.zoneId,
      count: 1,
      exhaustionPolicy: 'cap_to_available',
    })
    if (presetSpawn.ok) {
      spawning = presetSpawn.state
      for (const rec of presetSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  const shouldSpawnGenericWave =
    !config.skipDifficultyInitialWave && (specInitialEnemies.length === 0 || difficulty !== 'normal')

  if (shouldSpawnGenericWave) {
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
    throw new Error('Falha de conservação de cartas no setup solo.')
  }

  const syncedNav = syncNavigationEntities(
    baseMatch.navigation,
    upgradedCharacters,
    baseMatch.activePlayerId,
  )

  return {
    mode: 'singleplayer',
    difficulty,
    match: {
      ...baseMatch,
      navigation: syncedNav,
      characters: upgradedCharacters,
      enemyDefinitions: {
        ...baseMatch.enemyDefinitions,
        ...BLACK_PLAGUE_ENEMY_DEFINITIONS,
      },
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
    lastDoorAttempt: null,
    lastRoundResolution: null,
    firstPlayerIndex: 0,
    zombieDeck,
    spawnTokens,
    dragonBileTokens: [],
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    pendingNecromancerKillRewards: [],
    pendingSearchLoot: null,
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
  }
}
