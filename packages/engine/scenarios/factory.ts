import { assembleBoardGraph } from '../board/index.ts'
import {
  createCharacterState,
  createPressureState,
  type CharacterDefinition,
  type CharacterState,
} from '../characters/index.ts'
import {
  createEquipmentDeck,
  type CreateDeckEntry,
  type ItemDefinition,
  type ItemInstance,
} from '../equipment/index.ts'
import {
  checkInventoryConservation,
  createInventory,
  type InventoryState,
} from '../inventory/index.ts'
import {
  createMissionState,
  validateMissionDefinition,
  type MissionDefinition,
} from '../missions/index.ts'
import {
  compareIds,
  createNavigationState,
  getZone,
  validateGraph,
  type MovingEntity,
} from '../navigation/index.ts'
import { createSeededRandom } from '../random/index.ts'
import { checkPoolConservation, createSpawnState } from '../spawning/index.ts'
import { getScenarioSpec } from './catalog.ts'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ENEMY_DEFINITIONS,
  DEFAULT_EQUIPMENT_ENTRIES,
  DEFAULT_ITEM_DEFINITIONS,
} from './defaults.ts'
import { TILE_DEFINITIONS } from './tiles.ts'
import type {
  CreatePlayableMatchInput,
  MatchParticipant,
  PlayableMatchState,
} from './types.ts'

function resolveParticipants(
  input: CreatePlayableMatchInput,
  catalog: readonly CharacterDefinition[],
): {
  readonly participants: readonly MatchParticipant[]
  readonly definitionsById: Readonly<Record<string, CharacterDefinition>>
} {
  if (input.participants.length === 0) {
    throw new Error('É necessário ao menos um participante para iniciar a partida.')
  }
  if (catalog.length === 0) {
    throw new Error('Catálogo de personagens não pode ser vazio.')
  }

  const catalogById: Record<string, CharacterDefinition> = {}
  for (const def of catalog) {
    if (catalogById[def.id]) {
      throw new Error(`Personagem duplicado no catálogo: "${def.id}".`)
    }
    catalogById[def.id] = def
  }

  const usedPlayerIds = new Set<string>()
  const usedCharacterIds = new Set<string>()
  const participants: MatchParticipant[] = []
  const definitionsById: Record<string, CharacterDefinition> = {}

  // Primeiro reserva explicitamente os characterIds informados para evitar colisão com seleção automática
  for (const p of input.participants) {
    const playerId = p.playerId.trim()
    if (!playerId) {
      throw new Error('playerId não pode ser vazio.')
    }
    if (usedPlayerIds.has(playerId)) {
      throw new Error(`playerId duplicado na partida: "${playerId}".`)
    }
    usedPlayerIds.add(playerId)

    if (p.characterId !== undefined) {
      if (!catalogById[p.characterId]) {
        throw new Error(`Personagem não encontrado no catálogo: "${p.characterId}".`)
      }
      if (usedCharacterIds.has(p.characterId)) {
        throw new Error(`Personagem duplicado entre participantes: "${p.characterId}".`)
      }
      usedCharacterIds.add(p.characterId)
    }
  }

  const autoPool = catalog.filter(def => !usedCharacterIds.has(def.id))
  let autoCursor = 0

  for (const p of input.participants) {
    const playerId = p.playerId.trim()
    let selectedDef: CharacterDefinition | undefined

    if (p.characterId !== undefined) {
      selectedDef = catalogById[p.characterId]
    } else {
      selectedDef = autoPool[autoCursor]
      autoCursor++
      if (!selectedDef) {
        throw new Error(
          `Participantes excedem a quantidade de personagens disponíveis (${catalog.length}).`,
        )
      }
      usedCharacterIds.add(selectedDef.id)
    }

    definitionsById[selectedDef.id] = structuredClone(selectedDef)
    participants.push({
      playerId,
      characterId: selectedDef.id,
      displayName: p.displayName?.trim() || selectedDef.name,
    })
  }

  return { participants, definitionsById }
}

function buildCompleteDeckEntries(
  baseEntries: readonly CreateDeckEntry[],
  characterDefinitions: Readonly<Record<string, CharacterDefinition>>,
): readonly CreateDeckEntry[] {
  const entries = [...baseEntries]
  const knownIds = new Set(entries.map(e => e.definition.id))

  for (const def of Object.values(characterDefinitions)) {
    for (const itemId of def.startingItemIds) {
      if (!knownIds.has(itemId)) {
        const fallbackDef: ItemDefinition | undefined = DEFAULT_ITEM_DEFINITIONS[itemId]
        if (!fallbackDef) {
          throw new Error(
            `Item inicial "${itemId}" do personagem "${def.id}" não possui definição no baralho.`,
          )
        }
        entries.push({ definition: fallbackDef, copies: 0 })
        knownIds.add(itemId)
      }
    }
  }

  return entries
}

/**
 * Fábrica pura e determinística de partida jogável.
 * Monta o tabuleiro modular, valida grafo e missão, distribui personagens e inventários iniciais,
 * embaralha o baralho de equipamentos uma única vez e inicializa as reservas de miniaturas.
 */
export function createPlayableMatch(input: CreatePlayableMatchInput): PlayableMatchState {
  if (!Number.isInteger(input.seed)) {
    throw new Error(`Seed inválida para criação de partida: ${String(input.seed)}.`)
  }

  const spec = getScenarioSpec(input.scenarioId)
  const tileDefinitions = input.tileDefinitions ?? TILE_DEFINITIONS
  const assembled = assembleBoardGraph(tileDefinitions, spec.board.placements)

  if (assembled.mismatches.length > 0) {
    const details = assembled.mismatches.map(m => m.reason).join(' | ')
    throw new Error(
      `Cenário "${spec.id}" apresentou ${assembled.mismatches.length} mismatch(es) de borda: ${details}`,
    )
  }

  const graphValidation = validateGraph(assembled.graph)
  if (!graphValidation.valid) {
    const details = graphValidation.issues.map(i => i.message).join(' | ')
    throw new Error(`Grafo inválido no cenário "${spec.id}": ${details}`)
  }

  for (const spawnZoneId of spec.spawnZones) {
    if (!getZone(assembled.graph, spawnZoneId)) {
      throw new Error(`Zona de spawn "${spawnZoneId}" não existe no grafo do cenário "${spec.id}".`)
    }
  }
  for (const beaconZoneId of spec.beaconZones) {
    if (!getZone(assembled.graph, beaconZoneId)) {
      throw new Error(`Zona de farol "${beaconZoneId}" não existe no grafo do cenário "${spec.id}".`)
    }
  }
  if (spec.exitZoneId !== null && !getZone(assembled.graph, spec.exitZoneId)) {
    throw new Error(`Zona de saída "${spec.exitZoneId}" não existe no grafo do cenário "${spec.id}".`)
  }

  const missionDefinition: MissionDefinition = {
    id: spec.id,
    level: spec.level,
    name: spec.name,
    description: spec.description,
    experimental: spec.experimental,
    graph: assembled.graph,
    startZoneId: spec.startZoneId,
    initialLitZones: [...spec.initialLitZones],
    initialResources: { ...spec.initialResources },
    objective: structuredClone(spec.objective),
  }

  const missionValidation = validateMissionDefinition(missionDefinition)
  if (!missionValidation.valid) {
    throw new Error(
      `Definição de missão inválida no cenário "${spec.id}": ${missionValidation.issues.join(' | ')}`,
    )
  }

  const characterCatalog = input.characterCatalog ?? DEFAULT_CHARACTER_CATALOG
  const { participants, definitionsById } = resolveParticipants(input, characterCatalog)

  const rng = input.random ?? createSeededRandom(input.seed)
  const deckEntries = buildCompleteDeckEntries(
    input.equipmentEntries ?? DEFAULT_EQUIPMENT_ENTRIES,
    definitionsById,
  )
  const equipmentDeck = createEquipmentDeck(deckEntries, rng)

  const characters: Record<string, CharacterState> = {}
  const inventories: Record<string, InventoryState> = {}
  const navEntities: MovingEntity[] = []
  let totalStartingItems = 0

  for (const participant of participants) {
    const def = definitionsById[participant.characterId]
    const charState = createCharacterState(def, {
      controllerId: participant.playerId,
      zoneId: spec.startZoneId,
    })
    characters[def.id] = charState

    const hands: ItemInstance[] = []
    const backpack: ItemInstance[] = []
    let armor: ItemInstance | null = null

    def.startingItemIds.forEach((itemId, idx) => {
      const itemDef = equipmentDeck.definitions[itemId]
      const instance: ItemInstance = {
        instanceId: `starting:${def.id}:${itemId}#${idx + 1}`,
        definitionId: itemId,
      }
      totalStartingItems++
      if (itemDef?.equippableInArmorSlot && armor === null) {
        armor = instance
      } else if (hands.length < 2) {
        hands.push(instance)
      } else {
        backpack.push(instance)
      }
    })

    inventories[def.id] = createInventory(def.id, undefined, {
      hands,
      backpack,
      armor,
    })

    navEntities.push({
      id: def.id,
      zoneId: spec.startZoneId,
      actionsRemaining: charState.actionsRemaining,
      controllerId: participant.playerId,
    })
  }

  const expectedEquipmentCards = equipmentDeck.drawPile.length + totalStartingItems
  const cardConservation = checkInventoryConservation(
    equipmentDeck,
    Object.values(inventories),
    expectedEquipmentCards,
  )
  if (!cardConservation.valid) {
    throw new Error(
      `Falha de conservação de cartas na criação da partida (encontradas=${cardConservation.totalFound}, esperadas=${expectedEquipmentCards}, duplicadas=${cardConservation.duplicateInstanceIds.join(',')}).`,
    )
  }

  const activePlayerId = participants[0].playerId
  const navigation = createNavigationState({
    graph: assembled.graph,
    entities: navEntities,
    activePlayerId,
  })

  const mission = createMissionState(
    missionDefinition,
    participants.map(p => p.characterId),
  )

  const spawning = createSpawnState(spec.initialResources)
  const poolCheck = checkPoolConservation(spawning)
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas: ${poolCheck.violations.join(' | ')}`)
  }

  const doorIds = Object.keys(assembled.graph.doors).sort(compareIds)
  const matchId = input.matchId?.trim() || `${spec.id}-seed-${input.seed}`

  return {
    matchId,
    scenarioNumber: spec.number,
    scenarioId: spec.id,
    seed: input.seed,
    revision: 0,
    phase: 'player_turn',
    round: mission.round,
    activePlayerId,
    turnOrder: participants.map(p => p.playerId),
    board: {
      cols: spec.board.cols,
      rows: spec.board.rows,
      tileFaces: [...spec.tileFaces],
      placements: spec.board.placements.map(p => ({ ...p })),
      zonesLayout: assembled.zonesLayout,
      crossTileConnectionsCount: assembled.crossTileConnectionsCount,
      mismatches: assembled.mismatches,
    },
    navigation,
    missionDefinition,
    mission,
    pressure: createPressureState(spec.id),
    participants,
    characterDefinitions: definitionsById,
    characters,
    inventories,
    equipmentDeck,
    spawnZones: [...spec.spawnZones],
    beaconZones: [...spec.beaconZones],
    exitZoneId: spec.exitZoneId,
    doorIds,
    enemyDefinitions: structuredClone(DEFAULT_ENEMY_DEFINITIONS),
    spawning,
    enemies: [],
    conservation: {
      expectedEquipmentCards,
      expectedMiniaturesByType: { ...spec.initialResources },
    },
    noiseByZone: {},
    revealedZones: Object.values(assembled.graph.zones)
      .filter(z => (z.category !== 'building' && z.category !== 'vault') || z.id === spec.startZoneId)
      .map(z => z.id)
      .sort(compareIds),
    completedTurnPlayerIds: [],
    searchedThisTurnByChar: {},
    freeMoveUsedByChar: {},
  }
}
