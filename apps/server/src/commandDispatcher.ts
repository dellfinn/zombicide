import { createHash } from 'node:crypto'
import {
  discardItem,
  equipItem,
  searchItem,
  tradeItems,
  unequipItem,
} from '../../../packages/engine/inventory/index.ts'
import {
  PERSISTENCE_SCHEMA_VERSION,
  type PersistedMatchSnapshot,
  type TrackedRandom,
} from '../../../packages/engine/persistence/index.ts'
import {
  advanceToNextRound,
  completeEnemyPhase,
  endPlayerTurn,
  finishMatch,
  type TurnMatchState,
} from '../../../packages/engine/turns/index.ts'
import { InMemoryMatchStore, type MatchPersistenceStore } from '../persistence.ts'
import {
  isPlainObject,
  type MatchDomainEvent,
  type MultiplayerErrorCode,
  type OperationResult,
  type PublicMatchState,
  type PublicSeatState,
  type RoomCommandRejectedMessage,
  type RoomMatchStateMessage,
} from './types.ts'

export interface ProcessedCommandEntry {
  readonly payloadHash: string | null
  readonly revision: number
  readonly lastEvent?: MatchDomainEvent
}

export interface RoomRuntimeState {
  readonly roomCode: string
  hostPlayerId: string
  match: TurnMatchState
  reservesByType: Record<string, number>
  rng: TrackedRandom
  processedCommandIds: string[]
  commandLog: Map<string, ProcessedCommandEntry>
  lastEvent?: MatchDomainEvent
  lastActivityAt: number
}

export interface DispatchCommandInput {
  readonly playerId: string
  readonly commandId: string
  readonly expectedRevision: number
  readonly payload: Record<string, unknown>
}

export interface DispatchCommandOutput {
  readonly matchState: RoomMatchStateMessage
  readonly idempotentReplay: boolean
}

export interface CommandDispatcherOptions {
  readonly store?: MatchPersistenceStore
  readonly now?: () => number
}

function canonicalizeValue(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map(item => canonicalizeValue(item)).join(',')}]`
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record).sort()
  const pairs = keys.map(key => `${JSON.stringify(key)}:${canonicalizeValue(record[key])}`)
  return `{${pairs.join(',')}}`
}

export function hashCommandPayload(payload: Record<string, unknown>): string {
  return createHash('sha256').update(canonicalizeValue(payload)).digest('hex')
}

/**
 * Converte o estado interno em visão pública segura:
 * - Remove `deck.drawPile` (nunca vaza ordem futura do baralho).
 * - Não expõe tokens de sessão nem socketId de outros jogadores.
 */
export function toPublicMatchState(
  match: TurnMatchState,
  reservesByType: Readonly<Record<string, number>>,
): PublicMatchState {
  const seats: Record<string, PublicSeatState> = {}
  for (const [playerId, seat] of Object.entries(match.seats)) {
    seats[playerId] = {
      playerId: seat.sessionId,
      playerName: seat.displayName,
      characterId: seat.characterId ?? null,
      ready: seat.ready,
      connected: seat.connected,
    }
  }

  return {
    matchId: match.matchId,
    roomCode: match.roomCode,
    scenarioId: match.scenarioId,
    phase: match.phase,
    round: match.round,
    revision: match.revision,
    started: match.started,
    activePlayerId: match.activeSessionId,
    turnOrder: [...match.turnOrder],
    seats,
    inventories: structuredClone(match.inventories),
    deckRemainingCount: match.deck.drawPile.length,
    discardPile: structuredClone(match.deck.discardPile),
    initialCatalogSize: match.initialCatalogSize,
    reservesByType: { ...reservesByType },
  }
}

export function buildMatchStateMessage(room: RoomRuntimeState): RoomMatchStateMessage {
  return {
    roomCode: room.roomCode,
    revision: room.match.revision,
    state: toPublicMatchState(room.match, room.reservesByType),
    ...(room.lastEvent !== undefined ? { lastEvent: room.lastEvent } : {}),
  }
}

function reject(
  code: MultiplayerErrorCode,
  message: string,
  options: { readonly commandId?: string; readonly currentRevision?: number } = {},
): OperationResult<never> {
  const error: RoomCommandRejectedMessage = {
    code,
    message,
    ...(options.commandId !== undefined ? { commandId: options.commandId } : {}),
    ...(options.currentRevision !== undefined ? { currentRevision: options.currentRevision } : {}),
  }
  return { ok: false, error }
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export class CommandDispatcher {
  private readonly store: MatchPersistenceStore
  private readonly now: () => number

  constructor(options: CommandDispatcherOptions = {}) {
    this.store = options.store ?? new InMemoryMatchStore()
    this.now = options.now ?? (() => Date.now())
  }

  get persistenceStore(): MatchPersistenceStore {
    return this.store
  }

  async saveSnapshot(room: RoomRuntimeState): Promise<void> {
    const snapshot: PersistedMatchSnapshot = {
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: new Date(this.now()).toISOString(),
      match: room.match,
      reservesByType: { ...room.reservesByType },
      rng: room.rng.checkpoint(),
      processedCommandIds: [...room.processedCommandIds],
    }
    await this.store.save(snapshot)
  }

  async loadSnapshot(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    return this.store.load(roomCode)
  }

  async dispatch(
    room: RoomRuntimeState,
    input: DispatchCommandInput,
  ): Promise<OperationResult<DispatchCommandOutput>> {
    const { playerId, commandId, expectedRevision, payload } = input

    if (typeof commandId !== 'string' || commandId.trim().length === 0 || commandId.length > 128) {
      return reject('INVALID_COMMAND', 'commandId inválido.', {
        currentRevision: room.match.revision,
      })
    }
    if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
      return reject('INVALID_COMMAND', 'expectedRevision deve ser um inteiro não negativo.', {
        commandId,
        currentRevision: room.match.revision,
      })
    }
    if (!isPlainObject(payload)) {
      return reject('INVALID_COMMAND', 'Payload do comando deve ser um objeto.', {
        commandId,
        currentRevision: room.match.revision,
      })
    }

    const payloadHash = hashCommandPayload(payload)
    const previous = room.commandLog.get(commandId)
    if (previous) {
      if (previous.payloadHash !== null && previous.payloadHash === payloadHash) {
        return {
          ok: true,
          value: {
            matchState: buildMatchStateMessage(room),
            idempotentReplay: true,
          },
        }
      }
      return reject(
        'COMMAND_ID_CONFLICT',
        `O commandId "${commandId}" já foi utilizado com um payload diferente.`,
        {
          commandId,
          currentRevision: room.match.revision,
        },
      )
    }

    if (expectedRevision !== room.match.revision) {
      return reject(
        'STALE_REVISION',
        `Revisão obsoleta: esperado ${expectedRevision}, atual ${room.match.revision}.`,
        {
          commandId,
          currentRevision: room.match.revision,
        },
      )
    }

    if (!room.match.started) {
      return reject('MATCH_NOT_STARTED', 'A partida ainda não foi iniciada.', {
        commandId,
        currentRevision: room.match.revision,
      })
    }

    if (room.match.phase === 'ended') {
      return reject('MATCH_ALREADY_ENDED', 'A partida já foi encerrada.', {
        commandId,
        currentRevision: room.match.revision,
      })
    }

    const commandType = payload.type
    if (typeof commandType !== 'string' || commandType.trim().length === 0) {
      return reject('INVALID_COMMAND', 'Campo "type" obrigatório no payload do comando.', {
        commandId,
        currentRevision: room.match.revision,
      })
    }

    let nextMatch: TurnMatchState
    let event: MatchDomainEvent

    switch (commandType) {
      case 'end_turn':
      case 'end': {
        const transition = endPlayerTurn(room.match, playerId)
        if (!transition.ok) {
          return reject(
            transition.errorCode ?? 'OUT_OF_TURN',
            transition.errorMessage ?? 'Não foi possível encerrar o turno.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = transition.state
        event = {
          type: 'TURN_ENDED',
          playerId,
          nextActivePlayerId: nextMatch.activeSessionId,
          phase: nextMatch.phase,
          round: nextMatch.round,
        }
        break
      }

      case 'complete_enemy_phase': {
        if (playerId !== room.hostPlayerId && !room.match.seats[playerId]) {
          return reject('NOT_IN_ROOM', 'Jogador não pertence à sala.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const transition = completeEnemyPhase(room.match)
        if (!transition.ok) {
          return reject(
            transition.errorCode ?? 'INVALID_PHASE',
            transition.errorMessage ?? 'Fase dos inimigos não está ativa.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = transition.state
        event = {
          type: 'ENEMY_PHASE_COMPLETED',
          playerId,
          round: nextMatch.round,
        }
        break
      }

      case 'advance_round': {
        const transition = advanceToNextRound(room.match)
        if (!transition.ok) {
          return reject(
            transition.errorCode ?? 'INVALID_PHASE',
            transition.errorMessage ?? 'Não é possível avançar para a próxima rodada.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = transition.state
        event = {
          type: 'ROUND_ADVANCED',
          playerId,
          round: nextMatch.round,
          activePlayerId: nextMatch.activeSessionId,
        }
        break
      }

      case 'search':
      case 'draw': {
        if (room.match.phase !== 'player_turn') {
          return reject('INVALID_PHASE', 'Busca só pode ser executada no turno dos jogadores.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        if (room.match.activeSessionId !== playerId) {
          return reject('OUT_OF_TURN', 'Ação recusada: fora do turno ativo.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const inventory = room.match.inventories[playerId]
        if (!inventory) {
          return reject('INVENTORY_ERROR', 'Inventário do jogador não encontrado.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const preferSlot =
          payload.preferSlot === 'hands' || payload.preferSlot === 'backpack'
            ? payload.preferSlot
            : 'backpack'
        const result = searchItem(room.match.deck, inventory, {
          random: room.rng.next,
          preferSlot,
        })
        if (!result.ok || !result.item) {
          return reject(
            'INVENTORY_ERROR',
            result.errorMessage ?? 'Não foi possível buscar equipamento.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = {
          ...room.match,
          deck: result.deck,
          inventories: {
            ...room.match.inventories,
            [playerId]: result.inventory,
          },
          revision: room.match.revision + 1,
        }
        const drawnEvt = result.events[0]
        event = {
          type: 'ITEM_SEARCHED',
          playerId,
          instanceId: result.item.instanceId,
          definitionId: result.item.definitionId,
          reshuffled: drawnEvt?.type === 'ITEM_DRAWN' ? drawnEvt.reshuffled : false,
        }
        break
      }

      case 'equip': {
        if (room.match.phase !== 'player_turn') {
          return reject('INVALID_PHASE', 'Equipar só é permitido no turno dos jogadores.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        if (room.match.activeSessionId !== playerId) {
          return reject('OUT_OF_TURN', 'Ação recusada: fora do turno ativo.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const instanceId = payload.instanceId
        if (typeof instanceId !== 'string' || instanceId.trim().length === 0) {
          return reject('INVALID_COMMAND', 'Campo "instanceId" obrigatório para equipar.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const targetSlot = payload.targetSlot === 'armor' ? 'armor' : 'hands'
        const inventory = room.match.inventories[playerId]
        if (!inventory) {
          return reject('INVENTORY_ERROR', 'Inventário do jogador não encontrado.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const result = equipItem(inventory, instanceId, targetSlot)
        if (!result.ok) {
          return reject('INVENTORY_ERROR', result.errorMessage ?? 'Não foi possível equipar.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        nextMatch = {
          ...room.match,
          inventories: {
            ...room.match.inventories,
            [playerId]: result.inventory,
          },
          revision: room.match.revision + 1,
        }
        event = {
          type: 'ITEM_EQUIPPED',
          playerId,
          instanceId,
          slot: targetSlot,
        }
        break
      }

      case 'unequip': {
        if (room.match.phase !== 'player_turn') {
          return reject('INVALID_PHASE', 'Desequipar só é permitido no turno dos jogadores.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        if (room.match.activeSessionId !== playerId) {
          return reject('OUT_OF_TURN', 'Ação recusada: fora do turno ativo.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const instanceId = payload.instanceId
        if (typeof instanceId !== 'string' || instanceId.trim().length === 0) {
          return reject('INVALID_COMMAND', 'Campo "instanceId" obrigatório para desequipar.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const inventory = room.match.inventories[playerId]
        if (!inventory) {
          return reject('INVENTORY_ERROR', 'Inventário do jogador não encontrado.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const result = unequipItem(inventory, instanceId)
        if (!result.ok) {
          return reject(
            'INVENTORY_ERROR',
            result.errorMessage ?? 'Não foi possível desequipar.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = {
          ...room.match,
          inventories: {
            ...room.match.inventories,
            [playerId]: result.inventory,
          },
          revision: room.match.revision + 1,
        }
        event = {
          type: 'ITEM_UNEQUIPPED',
          playerId,
          instanceId,
        }
        break
      }

      case 'discard': {
        if (room.match.phase !== 'player_turn') {
          return reject('INVALID_PHASE', 'Descartar só é permitido no turno dos jogadores.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        if (room.match.activeSessionId !== playerId) {
          return reject('OUT_OF_TURN', 'Ação recusada: fora do turno ativo.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const instanceId = payload.instanceId
        if (typeof instanceId !== 'string' || instanceId.trim().length === 0) {
          return reject('INVALID_COMMAND', 'Campo "instanceId" obrigatório para descartar.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const inventory = room.match.inventories[playerId]
        if (!inventory) {
          return reject('INVENTORY_ERROR', 'Inventário do jogador não encontrado.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const result = discardItem(inventory, room.match.deck, instanceId)
        if (!result.ok || !result.deck) {
          return reject(
            'INVENTORY_ERROR',
            result.errorMessage ?? 'Não foi possível descartar o item.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = {
          ...room.match,
          deck: result.deck,
          inventories: {
            ...room.match.inventories,
            [playerId]: result.inventory,
          },
          revision: room.match.revision + 1,
        }
        event = {
          type: 'ITEM_DISCARDED',
          playerId,
          instanceId,
        }
        break
      }

      case 'trade': {
        if (room.match.phase !== 'player_turn') {
          return reject('INVALID_PHASE', 'Troca só é permitida no turno dos jogadores.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        if (room.match.activeSessionId !== playerId) {
          return reject('OUT_OF_TURN', 'Ação recusada: fora do turno ativo.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const targetPlayerId = payload.targetPlayerId
        if (typeof targetPlayerId !== 'string' || targetPlayerId.trim().length === 0) {
          return reject('INVALID_COMMAND', 'Campo "targetPlayerId" obrigatório para troca.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const offerIds = isStringArray(payload.offerInstanceIds) ? payload.offerInstanceIds : []
        const requestIds = isStringArray(payload.requestInstanceIds)
          ? payload.requestInstanceIds
          : []
        if (offerIds.length === 0 && requestIds.length === 0) {
          return reject('INVALID_COMMAND', 'Informe ao menos um item para troca.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const fromInv = room.match.inventories[playerId]
        const toInv = room.match.inventories[targetPlayerId]
        if (!fromInv || !toInv) {
          return reject('INVENTORY_ERROR', 'Inventário de origem ou destino não encontrado.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        const result = tradeItems(fromInv, toInv, offerIds, requestIds)
        if (!result.ok) {
          return reject('INVENTORY_ERROR', result.errorMessage ?? 'Troca recusada.', {
            commandId,
            currentRevision: room.match.revision,
          })
        }
        nextMatch = {
          ...room.match,
          inventories: {
            ...room.match.inventories,
            [playerId]: result.fromInventory,
            [targetPlayerId]: result.toInventory,
          },
          revision: room.match.revision + 1,
        }
        event = {
          type: 'ITEM_TRADED',
          playerId,
          targetPlayerId,
          sentIds: [...offerIds],
          receivedIds: [...requestIds],
        }
        break
      }

      case 'finish_match': {
        if (playerId !== room.hostPlayerId && playerId !== room.match.activeSessionId) {
          return reject(
            'OUT_OF_TURN',
            'Apenas o anfitrião ou jogador ativo pode finalizar a partida.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        const transition = finishMatch(room.match)
        if (!transition.ok) {
          return reject(
            transition.errorCode ?? 'MATCH_ALREADY_ENDED',
            transition.errorMessage ?? 'Partida já encerrada.',
            { commandId, currentRevision: room.match.revision },
          )
        }
        nextMatch = transition.state
        const outcome = payload.outcome === 'defeat' ? 'defeat' : 'victory'
        event = {
          type: 'MATCH_FINISHED',
          playerId,
          outcome,
        }
        break
      }

      default:
        return reject('INVALID_COMMAND', `Tipo de comando não suportado: "${commandType}".`, {
          commandId,
          currentRevision: room.match.revision,
        })
    }

    room.match = nextMatch
    room.lastEvent = event
    room.lastActivityAt = this.now()
    room.processedCommandIds.push(commandId)
    room.commandLog.set(commandId, {
      payloadHash,
      revision: nextMatch.revision,
      lastEvent: event,
    })

    await this.saveSnapshot(room)

    return {
      ok: true,
      value: {
        matchState: buildMatchStateMessage(room),
        idempotentReplay: false,
      },
    }
  }
}
