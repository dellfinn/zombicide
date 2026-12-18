import {
  compareIds,
  createGraph,
  createNavigationState,
  getAccessibleZones,
  getZone,
  moveEntity,
  openDoor,
  type CommandId,
  type ConnectionInput,
  type DoorId,
  type EntityId,
  type NavigationEvent,
  type NavigationGraph,
  type NavigationState,
  type Zone,
  type ZoneId,
} from './navigation/index.ts'

export const arsenal = ['Foice', 'Lanterna', 'Virote', 'Elixir', 'Broquel', 'Sino']
export const supply = 12
export const capacity = 4
export const defaultActionsPerTurn = 3

export type GamePhase = 'waiting' | 'player_turn' | 'enemy_turn' | 'ended'

export interface GameSettings {
  readonly autoEndTurnWhenOutOfActions: boolean
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  autoEndTurnWhenOutOfActions: true,
}

export interface CreateGameOptions {
  readonly graph?: NavigationGraph
  readonly startZoneId?: ZoneId
  readonly actionsPerTurn?: number
  readonly autoEndTurnWhenOutOfActions?: boolean
}

export type EngineCommand =
  | { readonly type: 'draw'; readonly revision: number; readonly commandId?: CommandId }
  | { readonly type: 'end'; readonly revision: number; readonly commandId?: CommandId }
  | {
      readonly type: 'move'
      readonly to: ZoneId
      readonly entityId?: EntityId
      readonly revision: number
      readonly commandId?: CommandId
    }
  | {
      readonly type: 'open_door'
      readonly doorId: DoorId
      readonly entityId?: EntityId
      readonly revision: number
      readonly commandId?: CommandId
    }
  | {
      readonly type: 'update_settings'
      readonly settings: Partial<GameSettings>
      readonly revision: number
      readonly commandId?: CommandId
    }

export type TurnFinishReason = 'manual' | 'auto_out_of_actions'

export type EngineDomainEvent =
  | (NavigationEvent & { readonly revision: number })
  | { readonly type: 'PLAYER_JOINED'; readonly playerId: string; readonly zoneId: ZoneId; readonly revision: number }
  | { readonly type: 'PLAYER_LEFT'; readonly playerId: string; readonly revision: number }
  | { readonly type: 'ITEM_DRAWN'; readonly playerId: string; readonly card: string; readonly revision: number }
  | {
      readonly type: 'TURN_FINISHED'
      readonly playerId: string
      readonly nextPlayerId: string
      readonly reason?: TurnFinishReason
      readonly revision: number
    }
  | { readonly type: 'SETTINGS_UPDATED'; readonly settings: GameSettings; readonly revision: number }

export function createDefaultGridGraph(): NavigationGraph {
  const zones: Zone[] = Array.from({ length: 9 }, (_, i) => ({
    id: `z${i}`,
    tileId: 'tile-default',
    category: 'street',
  }))

  const connections: ConnectionInput[] = []
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col
      const from = `z${idx}`
      if (col < 2) {
        const to = `z${idx + 1}`
        connections.push({
          id: `c-${from}-${to}`,
          from,
          to,
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
          cost: 1,
          direction: 'east',
        })
      }
      if (row < 2) {
        const to = `z${idx + 3}`
        connections.push({
          id: `c-${from}-${to}`,
          from,
          to,
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
          cost: 1,
          direction: 'south',
        })
      }
    }
  }

  return createGraph({ zones, connections })
}

export function createGame(random = Math.random, options: CreateGameOptions = {}) {
  const deck = Array.from({ length: 24 }, (_, i) => arsenal[i % arsenal.length])
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }

  const graph = options.graph ? structuredClone(options.graph) : createDefaultGridGraph()
  const zoneIds = Object.keys(graph.zones).sort(compareIds)
  const startZoneId = options.startZoneId ?? zoneIds[0] ?? ''
  if (!startZoneId || !getZone(graph, startZoneId)) {
    throw new Error(`Zona inicial inválida: "${startZoneId}"`)
  }

  const actionsPerTurn = options.actionsPerTurn ?? defaultActionsPerTurn
  if (!Number.isInteger(actionsPerTurn) || actionsPerTurn < 1) {
    throw new Error('Quantidade de ações por turno inválida')
  }

  const settings: GameSettings = {
    autoEndTurnWhenOutOfActions:
      options.autoEndTurnWhenOutOfActions ?? DEFAULT_GAME_SETTINGS.autoEndTurnWhenOutOfActions,
  }

  const navigation: NavigationState = createNavigationState({
    graph,
    entities: [],
  })

  return {
    deck,
    players: [] as { id: string; hand: string[] }[],
    enemies: Array<number>(9).fill(0),
    reserve: supply,
    active: '',
    phase: 'waiting' as GamePhase,
    revision: 0,
    drawn: false,
    startZoneId,
    actionsPerTurn,
    settings,
    navigation,
    processedCommandIds: [] as CommandId[],
    events: [] as EngineDomainEvent[],
  }
}

export type Game = ReturnType<typeof createGame>

export function snapshot({ deck, ...state }: Game) {
  return structuredClone({ ...state, remaining: deck.length })
}

export function getPlayerZoneId(game: Game, id: EntityId): ZoneId | undefined {
  return game.navigation.entities[id]?.zoneId
}

export function getPlayerActionsRemaining(game: Game, id: EntityId): number | undefined {
  return game.navigation.entities[id]?.actionsRemaining
}

export function getPlayerAccessibleDestinations(game: Game, id: EntityId): readonly ZoneId[] {
  const zoneId = getPlayerZoneId(game, id)
  if (!zoneId) return []
  return getAccessibleZones(game.navigation.graph, zoneId)
}

export function join(game: Game, id: string) {
  if (game.phase === 'ended') throw Error('Partida encerrada')
  if (game.players.some(p => p.id === id)) return
  if (game.players.length >= capacity) throw Error('Sala cheia')
  if (game.deck.length < 2) throw Error('Faltam cartas iniciais')

  game.players.push({ id, hand: game.deck.splice(0, 2) })
  game.active ||= id
  game.phase = 'player_turn'
  game.navigation = {
    ...game.navigation,
    activePlayerId: game.active,
    entities: {
      ...game.navigation.entities,
      [id]: {
        id,
        zoneId: game.startZoneId,
        actionsRemaining: game.actionsPerTurn,
        controllerId: id,
      },
    },
  }
  game.revision++
  game.events.push({
    type: 'PLAYER_JOINED',
    playerId: id,
    zoneId: game.startZoneId,
    revision: game.revision,
  })
}

export function leave(game: Game, id: string) {
  const i = game.players.findIndex(p => p.id === id)
  if (i < 0) return
  const [player] = game.players.splice(i, 1)
  game.deck.push(...player.hand)

  const remainingEntities = { ...game.navigation.entities }
  delete remainingEntities[id]

  if (id === game.active) {
    game.active = (game.players[i] ?? game.players[0])?.id ?? ''
    game.drawn = false
    if (game.active && remainingEntities[game.active]) {
      remainingEntities[game.active] = {
        ...remainingEntities[game.active],
        actionsRemaining: game.actionsPerTurn,
      }
    }
  }

  game.phase = game.players.length === 0 ? 'waiting' : game.phase
  game.navigation = {
    ...game.navigation,
    ...(game.active ? { activePlayerId: game.active } : { activePlayerId: undefined }),
    entities: remainingEntities,
  }
  game.revision++
  game.events.push({
    type: 'PLAYER_LEFT',
    playerId: id,
    revision: game.revision,
  })
}

function finishTurnTransition(
  game: Game,
  index: number,
  playerId: string,
  nextRevision: number,
  emittedEvents: EngineDomainEvent[],
  reason: TurnFinishReason,
) {
  const nextPlayerId = game.players[(index + 1) % game.players.length].id
  game.active = nextPlayerId
  game.drawn = false
  const nextEntities = { ...game.navigation.entities }
  if (nextEntities[nextPlayerId]) {
    nextEntities[nextPlayerId] = {
      ...nextEntities[nextPlayerId],
      actionsRemaining: game.actionsPerTurn,
    }
  }
  game.navigation = {
    ...game.navigation,
    activePlayerId: nextPlayerId,
    entities: nextEntities,
  }
  if (game.reserve > 0) {
    const gate = [0, 2, 8, 6][(supply - game.reserve) % 4]
    game.enemies[gate]++
    game.reserve--
  }
  emittedEvents.push({
    type: 'TURN_FINISHED',
    playerId,
    nextPlayerId,
    reason,
    revision: nextRevision,
  })
}

function maybeAutoEndTurn(
  game: Game,
  index: number,
  playerId: string,
  entityId: EntityId,
  nextRevision: number,
  emittedEvents: EngineDomainEvent[],
) {
  if (!game.settings.autoEndTurnWhenOutOfActions) return
  if (game.phase !== 'player_turn' || game.players.length === 0) return
  const remaining = game.navigation.entities[entityId]?.actionsRemaining ?? 0
  if (remaining <= 0) {
    finishTurnTransition(game, index, playerId, nextRevision, emittedEvents, 'auto_out_of_actions')
  }
}

export function act(game: Game, id: string, command: unknown) {
  if (game.phase === 'ended') throw Error('Partida encerrada')
  const index = game.players.findIndex(p => p.id === id)
  if (index < 0 || id !== game.active) throw Error('Fora do turno')
  if (
    !command ||
    typeof command !== 'object' ||
    !('revision' in command) ||
    command.revision !== game.revision
  ) {
    throw Error('Estado desatualizado')
  }
  if (!('type' in command)) throw Error('Comando inválido')

  const commandId =
    'commandId' in command && typeof command.commandId === 'string'
      ? command.commandId
      : undefined
  if (commandId !== undefined && game.processedCommandIds.includes(commandId)) {
    throw Error(`Comando duplicado: ${commandId}`)
  }

  const nextRevision = game.revision + 1
  const emittedEvents: EngineDomainEvent[] = []

  switch (command.type) {
    case 'draw': {
      if (game.drawn) throw Error('Compra já realizada')
      const card = game.deck.shift()
      if (!card) throw Error('Baralho esgotado')
      game.players[index].hand.push(card)
      game.drawn = true
      emittedEvents.push({
        type: 'ITEM_DRAWN',
        playerId: id,
        card,
        revision: nextRevision,
      })
      break
    }
    case 'move': {
      if (!('to' in command) || typeof command.to !== 'string') {
        throw Error('Destino inválido')
      }
      const entityId =
        'entityId' in command && typeof command.entityId === 'string'
          ? command.entityId
          : id
      const result = moveEntity(game.navigation, {
        commandId,
        entityId,
        targetZoneId: command.to,
        playerId: id,
      })
      if (!result.ok) {
        throw Error(result.errorMessage ?? 'Movimento inválido')
      }
      game.navigation = result.state
      for (const evt of result.events) {
        emittedEvents.push({ ...evt, revision: nextRevision })
      }
      maybeAutoEndTurn(game, index, id, entityId, nextRevision, emittedEvents)
      break
    }
    case 'open_door': {
      if (!('doorId' in command) || typeof command.doorId !== 'string') {
        throw Error('Porta inválida')
      }
      const entityId =
        'entityId' in command && typeof command.entityId === 'string'
          ? command.entityId
          : id
      const result = openDoor(game.navigation, {
        commandId,
        entityId,
        doorId: command.doorId,
        playerId: id,
      })
      if (!result.ok) {
        throw Error(result.errorMessage ?? 'Não foi possível abrir a porta')
      }
      game.navigation = result.state
      for (const evt of result.events) {
        emittedEvents.push({ ...evt, revision: nextRevision })
      }
      maybeAutoEndTurn(game, index, id, entityId, nextRevision, emittedEvents)
      break
    }
    case 'update_settings': {
      if (!('settings' in command) || !command.settings || typeof command.settings !== 'object') {
        throw Error('Configurações inválidas')
      }
      const patch = command.settings as Partial<GameSettings>
      if (
        patch.autoEndTurnWhenOutOfActions !== undefined &&
        typeof patch.autoEndTurnWhenOutOfActions !== 'boolean'
      ) {
        throw Error('Configuração autoEndTurnWhenOutOfActions inválida')
      }
      game.settings = {
        ...game.settings,
        ...(patch.autoEndTurnWhenOutOfActions !== undefined
          ? { autoEndTurnWhenOutOfActions: patch.autoEndTurnWhenOutOfActions }
          : {}),
      }
      emittedEvents.push({
        type: 'SETTINGS_UPDATED',
        settings: { ...game.settings },
        revision: nextRevision,
      })
      break
    }
    case 'end': {
      finishTurnTransition(game, index, id, nextRevision, emittedEvents, 'manual')
      break
    }
    default:
      throw Error('Comando inválido')
  }

  if (commandId !== undefined) {
    game.processedCommandIds.push(commandId)
  }
  game.revision = nextRevision
  game.events.push(...emittedEvents)
}

export * from './navigation/index.ts'
