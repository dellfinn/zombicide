import type { Board, ConnectionId, EntityId, ZoneId } from './board/board.types.ts'
import {
  findZone,
  getEntityZone,
  placeEntityInZone,
  removeEntityFromBoard,
} from './board/board.factory.ts'
import { assertValidBoard } from './board/board.validation.ts'
import { createDefaultGameBoard } from './fixtures/sample-board.ts'
import {
  listAccessibleDestinations,
  moveEntity,
  openDoorForEntity,
} from './movement/movement.service.ts'

export const arsenal = ['Foice', 'Lanterna', 'Virote', 'Elixir', 'Broquel', 'Sino']
export const supply = 12
export const capacity = 4
export const defaultActionsPerTurn = 3

export interface CreateGameOptions {
  readonly board?: Board
  readonly startZoneId?: ZoneId
  readonly actionsPerTurn?: number
}

export type EngineCommand =
  | { readonly type: 'draw'; readonly revision: number }
  | { readonly type: 'end'; readonly revision: number }
  | { readonly type: 'move'; readonly to: ZoneId; readonly revision: number }
  | {
      readonly type: 'open_door'
      readonly targetZoneId?: ZoneId
      readonly connectionId?: ConnectionId
      readonly revision: number
    }

export function createGame(random = Math.random, options: CreateGameOptions = {}) {
  const deck = Array.from({ length: 24 }, (_, i) => arsenal[i % arsenal.length])
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }

  const board = structuredClone(options.board ?? createDefaultGameBoard())
  assertValidBoard(board)

  const startZoneId = options.startZoneId ?? board.zones[0]?.id ?? ''
  if (!startZoneId || !findZone(board, startZoneId)) {
    throw new Error(`Zona inicial inválida: ${startZoneId}`)
  }

  const actionsPerTurn = options.actionsPerTurn ?? defaultActionsPerTurn
  if (!Number.isInteger(actionsPerTurn) || actionsPerTurn < 1) {
    throw new Error('Quantidade de ações por turno inválida')
  }

  return {
    deck,
    players: [] as { id: string; hand: string[] }[],
    enemies: Array<number>(9).fill(0),
    reserve: supply,
    active: '',
    revision: 0,
    drawn: false,
    board,
    startZoneId,
    actionsPerTurn,
    actionsRemaining: actionsPerTurn,
  }
}

export type Game = ReturnType<typeof createGame>

export function snapshot({ deck, ...state }: Game) {
  return structuredClone({ ...state, remaining: deck.length })
}

export function getPlayerZoneId(game: Game, id: EntityId): ZoneId | undefined {
  return getEntityZone(game.board, id)?.id
}

export function getPlayerAccessibleDestinations(
  game: Game,
  id: EntityId,
): readonly ZoneId[] {
  return listAccessibleDestinations(game.board, id)
}

export function join(game: Game, id: string) {
  if (game.players.some(p => p.id === id)) return
  if (game.players.length >= capacity) throw Error('Sala cheia')
  if (game.deck.length < 2) throw Error('Faltam cartas iniciais')
  const nextBoard = placeEntityInZone(game.board, id, game.startZoneId)
  game.players.push({ id, hand: game.deck.splice(0, 2) })
  game.board = nextBoard
  game.active ||= id
  game.revision++
}

export function leave(game: Game, id: string) {
  const i = game.players.findIndex(p => p.id === id)
  if (i < 0) return
  const [player] = game.players.splice(i, 1)
  game.deck.push(...player.hand)
  game.board = removeEntityFromBoard(game.board, id)
  if (id === game.active) {
    game.active = (game.players[i] ?? game.players[0])?.id ?? ''
    game.drawn = false
    game.actionsRemaining = game.actionsPerTurn
  }
  game.revision++
}

export function act(game: Game, id: string, command: unknown) {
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

  switch (command.type) {
    case 'draw': {
      if (game.drawn) throw Error('Compra já realizada')
      const card = game.deck.shift()
      if (!card) throw Error('Baralho esgotado')
      game.players[index].hand.push(card)
      game.drawn = true
      break
    }
    case 'move': {
      if (game.actionsRemaining <= 0) throw Error('Sem ações restantes')
      if (!('to' in command) || typeof command.to !== 'string') {
        throw Error('Destino inválido')
      }
      const result = moveEntity(game.board, id, command.to)
      if (!result.ok) {
        throw Error(result.reason ?? 'Movimento inválido')
      }
      game.board = result.board
      game.actionsRemaining--
      break
    }
    case 'open_door': {
      if (game.actionsRemaining <= 0) throw Error('Sem ações restantes')
      const targetZoneId =
        'targetZoneId' in command && typeof command.targetZoneId === 'string'
          ? command.targetZoneId
          : undefined
      const connectionId =
        'connectionId' in command && typeof command.connectionId === 'string'
          ? command.connectionId
          : undefined
      if (!targetZoneId && !connectionId) {
        throw Error('Alvo do portão inválido')
      }
      const result = openDoorForEntity(game.board, id, {
        targetZoneId,
        connectionId,
      })
      if (!result.ok) {
        throw Error(result.reason ?? 'Não foi possível abrir o portão')
      }
      game.board = result.board
      game.actionsRemaining--
      break
    }
    case 'end':
      game.active = game.players[(index + 1) % game.players.length].id
      game.drawn = false
      game.actionsRemaining = game.actionsPerTurn
      if (game.reserve > 0) {
        const gate = [0, 2, 8, 6][(supply - game.reserve) % 4]
        game.enemies[gate]++
        game.reserve--
      }
      break
    default:
      throw Error('Comando inválido')
  }
  game.revision++
}

export * from './board/board.types.ts'
export * from './board/board.factory.ts'
export * from './board/board.validation.ts'
export * from './graph/graph.types.ts'
export * from './graph/adjacency.ts'
export * from './graph/pathfinding.ts'
export * from './obstacles/doors.ts'
export * from './obstacles/walls.ts'
export * from './visibility/visibility.ts'
export * from './movement/movement.types.ts'
export * from './movement/movement.validation.ts'
export * from './movement/movement.service.ts'
export * from './fixtures/sample-board.ts'
