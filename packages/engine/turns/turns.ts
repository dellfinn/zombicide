import { drawEquipmentCard, shuffleInstances, type EquipmentDeck } from '../equipment/index.ts'
import { createInventory, type InventoryState } from '../inventory/index.ts'
import type { RandomSource } from '../random/index.ts'
import type { SessionSeat, TurnMatchState, TurnTransitionResult } from './types.ts'

export const MAX_SEATS = 4
export const INITIAL_CARDS_PER_PLAYER = 2

export function createTurnMatch(input: {
  readonly matchId: string
  readonly roomCode: string
  readonly scenarioId: string
  readonly deck: EquipmentDeck
}): TurnMatchState {
  const initialCatalogSize = input.deck.drawPile.length + input.deck.discardPile.length
  return {
    matchId: input.matchId,
    roomCode: input.roomCode,
    scenarioId: input.scenarioId,
    phase: 'lobby',
    round: 0,
    revision: 0,
    started: false,
    activeSessionId: '',
    turnOrder: [],
    seats: {},
    deck: structuredClone(input.deck),
    inventories: {},
    initialCatalogSize,
  }
}

/**
 * Adiciona ou reconecta um participante usando `sessionId` persistente (independente de socket.id).
 * Reconectar em partida em andamento preserva o assento e NÃO redistribui cartas.
 */
export function joinSeat(
  state: TurnMatchState,
  input: {
    readonly sessionId: string
    readonly displayName: string
    readonly characterId?: string
  },
): TurnTransitionResult {
  if (state.phase === 'ended') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      errorMessage: 'Partida já encerrada.',
    }
  }

  const existing = state.seats[input.sessionId]
  if (existing) {
    const updatedSeat: SessionSeat = {
      ...existing,
      connected: true,
      ...(input.characterId !== undefined ? { characterId: input.characterId } : {}),
    }
    return {
      ok: true,
      state: {
        ...state,
        seats: { ...state.seats, [input.sessionId]: updatedSeat },
        revision: state.revision + 1,
      },
    }
  }

  if (state.started) {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_STARTED',
      errorMessage: 'Não é possível adicionar novos participantes após o início da partida.',
    }
  }

  if (Object.keys(state.seats).length >= MAX_SEATS) {
    return {
      ok: false,
      state,
      errorCode: 'ROOM_FULL',
      errorMessage: 'Sala cheia.',
    }
  }

  const newSeat: SessionSeat = {
    sessionId: input.sessionId,
    displayName: input.displayName,
    ...(input.characterId !== undefined ? { characterId: input.characterId } : {}),
    ready: false,
    connected: true,
  }

  return {
    ok: true,
    state: {
      ...state,
      seats: { ...state.seats, [input.sessionId]: newSeat },
      turnOrder: [...state.turnOrder, input.sessionId],
      revision: state.revision + 1,
    },
  }
}

export function disconnectSeat(
  state: TurnMatchState,
  sessionId: string,
): TurnTransitionResult {
  const existing = state.seats[sessionId]
  if (!existing) return { ok: true, state }
  return {
    ok: true,
    state: {
      ...state,
      seats: {
        ...state.seats,
        [sessionId]: { ...existing, connected: false },
      },
      revision: state.revision + 1,
    },
  }
}

export function setSeatReady(
  state: TurnMatchState,
  sessionId: string,
  ready: boolean,
): TurnTransitionResult {
  if (state.phase !== 'lobby') {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_PHASE',
      errorMessage: 'Prontidão só pode ser alterada no lobby.',
    }
  }
  const existing = state.seats[sessionId]
  if (!existing) {
    return {
      ok: false,
      state,
      errorCode: 'OUT_OF_TURN',
      errorMessage: `Sessão "${sessionId}" não encontrada na sala.`,
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      seats: {
        ...state.seats,
        [sessionId]: { ...existing, ready },
      },
      revision: state.revision + 1,
    },
  }
}

/**
 * Inicia a partida uma única vez: embaralha o baralho, distribui exemplares distintos
 * para cada assento e passa à fase `player_turn` (rodada 1).
 * Repetir o início é recusado sem redistribuir cartas nem incrementar revisão (C04).
 */
export function startMatch(
  state: TurnMatchState,
  random: RandomSource,
  options: { readonly requireAllReady?: boolean; readonly cardsPerPlayer?: number } = {},
): TurnTransitionResult {
  if (state.started || state.phase !== 'lobby') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_STARTED',
      errorMessage: 'A partida já foi iniciada.',
    }
  }

  if (state.turnOrder.length === 0) {
    return {
      ok: false,
      state,
      errorCode: 'NOT_ENOUGH_PLAYERS',
      errorMessage: 'É necessário pelo menos um participante para iniciar.',
    }
  }

  if (options.requireAllReady) {
    const allReady = state.turnOrder.every(id => state.seats[id]?.ready)
    if (!allReady) {
      return {
        ok: false,
        state,
        errorCode: 'NOT_ALL_READY',
        errorMessage: 'Todos os participantes devem confirmar prontidão antes do início.',
      }
    }
  }

  const cardsPerPlayer = options.cardsPerPlayer ?? INITIAL_CARDS_PER_PLAYER
  const requiredCards = state.turnOrder.length * cardsPerPlayer
  if (state.deck.drawPile.length < requiredCards) {
    return {
      ok: false,
      state,
      errorCode: 'INSUFFICIENT_CARDS',
      errorMessage: `Cartas insuficientes no baralho (${state.deck.drawPile.length} disponíveis, ${requiredCards} necessárias).`,
    }
  }

  let currentDeck: EquipmentDeck = {
    ...state.deck,
    drawPile: shuffleInstances(state.deck.drawPile, random),
  }
  const inventories: Record<string, InventoryState> = {}

  for (const sessionId of state.turnOrder) {
    const dealt = []
    for (let i = 0; i < cardsPerPlayer; i++) {
      const draw = drawEquipmentCard(currentDeck)
      if (!draw.ok) {
        return {
          ok: false,
          state,
          errorCode: 'INSUFFICIENT_CARDS',
          errorMessage: draw.errorMessage,
        }
      }
      dealt.push(draw.card)
      currentDeck = draw.deck
    }
    inventories[sessionId] = createInventory(sessionId, undefined, { hands: dealt })
  }

  return {
    ok: true,
    state: {
      ...state,
      phase: 'player_turn',
      round: 1,
      started: true,
      activeSessionId: state.turnOrder[0],
      deck: currentDeck,
      inventories,
      revision: state.revision + 1,
    },
  }
}

export function endPlayerTurn(
  state: TurnMatchState,
  sessionId: string,
): TurnTransitionResult {
  if (state.phase === 'ended') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      errorMessage: 'Partida já encerrada.',
    }
  }
  if (state.phase !== 'player_turn') {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_PHASE',
      errorMessage: `Não é possível encerrar turno na fase "${state.phase}".`,
    }
  }
  if (state.activeSessionId !== sessionId) {
    return {
      ok: false,
      state,
      errorCode: 'OUT_OF_TURN',
      errorMessage: `Sessão "${sessionId}" está fora do turno ativo ("${state.activeSessionId}").`,
    }
  }

  const idx = state.turnOrder.indexOf(sessionId)
  const isLastPlayer = idx === state.turnOrder.length - 1

  if (isLastPlayer) {
    return {
      ok: true,
      state: {
        ...state,
        phase: 'enemy_turn',
        activeSessionId: '',
        revision: state.revision + 1,
      },
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      activeSessionId: state.turnOrder[idx + 1],
      revision: state.revision + 1,
    },
  }
}

export function completeEnemyPhase(state: TurnMatchState): TurnTransitionResult {
  if (state.phase !== 'enemy_turn') {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_PHASE',
      errorMessage: `Fase dos inimigos não está ativa (fase atual: "${state.phase}").`,
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      phase: 'round_end',
      revision: state.revision + 1,
    },
  }
}

export function advanceToNextRound(state: TurnMatchState): TurnTransitionResult {
  if (state.phase !== 'round_end') {
    return {
      ok: false,
      state,
      errorCode: 'INVALID_PHASE',
      errorMessage: `Só é possível iniciar nova rodada a partir de "round_end" (atual: "${state.phase}").`,
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      phase: 'player_turn',
      round: state.round + 1,
      activeSessionId: state.turnOrder[0] ?? '',
      revision: state.revision + 1,
    },
  }
}

export function finishMatch(state: TurnMatchState): TurnTransitionResult {
  if (state.phase === 'ended') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      errorMessage: 'Partida já encerrada.',
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      phase: 'ended',
      activeSessionId: '',
      revision: state.revision + 1,
    },
  }
}
