import { randomUUID } from 'node:crypto'
import {
  createEquipmentDeck,
  type EquipmentDeck,
  type ItemDefinition,
} from '../../../packages/engine/equipment/index.ts'
import { createTrackedSeededRandom } from '../../../packages/engine/persistence/index.ts'
import {
  createTurnMatch,
  disconnectSeat,
  joinSeat,
  setSeatReady,
  startMatch as engineStartMatch,
} from '../../../packages/engine/turns/index.ts'
import type { MatchPersistenceStore } from '../persistence.ts'
import {
  buildMatchStateMessage,
  CommandDispatcher,
  type DispatchCommandOutput,
  type ProcessedCommandEntry,
  type RoomRuntimeState,
} from './commandDispatcher.ts'
import { SessionManager, type SessionManagerOptions } from './sessionManager.ts'
import {
  ALLOWED_SCENARIO_IDS,
  DEFAULT_CHARACTER_IDS,
  DEFAULT_RESERVES_BY_TYPE,
  normalizeRoomCode,
  type LobbySeat,
  type MultiplayerErrorCode,
  type OperationResult,
  type RoomCommandRejectedMessage,
  type RoomLobbyStateMessage,
  type RoomMatchStateMessage,
  type RoomSessionMessage,
} from './types.ts'

const DEFAULT_EQUIPMENT_CATALOG: readonly ItemDefinition[] = [
  { id: 'foice', name: 'Foice', category: 'weapon', handsRequired: 1 },
  { id: 'lanterna', name: 'Lanterna', category: 'utility', handsRequired: 1 },
  { id: 'virote', name: 'Virote', category: 'weapon', handsRequired: 1 },
  { id: 'elixir', name: 'Elixir', category: 'consumable', handsRequired: 1 },
  { id: 'broquel', name: 'Broquel', category: 'armor', handsRequired: 1, equippableInArmorSlot: true },
  { id: 'sino', name: 'Sino', category: 'utility', handsRequired: 1 },
]

export function createDefaultEquipmentDeck(): EquipmentDeck {
  return createEquipmentDeck(
    DEFAULT_EQUIPMENT_CATALOG.map(definition => ({
      definition,
      copies: 4,
    })),
  )
}

export interface RoomManagerOptions {
  readonly store?: MatchPersistenceStore
  readonly sessionManager?: SessionManager
  readonly sessionOptions?: SessionManagerOptions
  readonly dispatcher?: CommandDispatcher
  readonly availableCharacters?: readonly string[]
  readonly defaultScenarioId?: string
  readonly deckFactory?: () => EquipmentDeck
  readonly seedFactory?: (roomCode: string) => number
  readonly now?: () => number
  readonly idleTtlMs?: number
  readonly requireAllReady?: boolean
}

export interface JoinRoomResult {
  readonly session: RoomSessionMessage
  readonly lobbyState: RoomLobbyStateMessage
  readonly matchState: RoomMatchStateMessage
  readonly reconnected: boolean
}

export interface RoomStateBundle {
  readonly roomCode: string
  readonly lobbyState: RoomLobbyStateMessage
  readonly matchState: RoomMatchStateMessage
}

export interface DisconnectResult {
  readonly roomCode: string
  readonly playerId: string
  readonly lobbyState: RoomLobbyStateMessage
  readonly matchState: RoomMatchStateMessage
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

function defaultSeedFromRoomCode(roomCode: string): number {
  let hash = 2166136261
  for (let i = 0; i < roomCode.length; i++) {
    hash ^= roomCode.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) || 1
}

export class RoomManager {
  readonly sessions: SessionManager
  readonly dispatcher: CommandDispatcher

  private readonly characterCatalog: readonly string[]
  private readonly defaultScenarioId: string
  private readonly deckFactory: () => EquipmentDeck
  private readonly seedFactory: (roomCode: string) => number
  private readonly now: () => number
  private readonly idleTtlMs: number
  private readonly requireAllReady: boolean

  private readonly rooms = new Map<string, RoomRuntimeState>()
  private readonly queues = new Map<string, Promise<unknown>>()

  constructor(options: RoomManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now())
    this.idleTtlMs = options.idleTtlMs ?? 30 * 60 * 1000
    this.sessions =
      options.sessionManager ??
      new SessionManager({
        ...options.sessionOptions,
        now: this.now,
        idleTtlMs: this.idleTtlMs,
      })
    this.dispatcher =
      options.dispatcher ??
      new CommandDispatcher({
        store: options.store,
        now: this.now,
      })
    this.characterCatalog = options.availableCharacters ?? DEFAULT_CHARACTER_IDS
    this.defaultScenarioId = options.defaultScenarioId ?? '1'
    this.deckFactory = options.deckFactory ?? createDefaultEquipmentDeck
    this.seedFactory = options.seedFactory ?? defaultSeedFromRoomCode
    this.requireAllReady = options.requireAllReady ?? true
  }

  private enqueueRoom<T>(roomCode: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(roomCode) ?? Promise.resolve()
    const next = previous.catch(() => undefined).then(task)
    const tail = next.finally(() => {
      if (this.queues.get(roomCode) === tail) {
        this.queues.delete(roomCode)
      }
    })
    this.queues.set(roomCode, tail)
    return next
  }

  private buildLobbyState(room: RoomRuntimeState): RoomLobbyStateMessage {
    const picked = new Set<string>()
    const seats: LobbySeat[] = room.match.turnOrder
      .map(playerId => room.match.seats[playerId])
      .filter((seat): seat is NonNullable<typeof seat> => seat !== undefined)
      .map(seat => {
        if (seat.characterId) {
          picked.add(seat.characterId)
        }
        return {
          playerId: seat.sessionId,
          playerName: seat.displayName,
          characterId: seat.characterId ?? null,
          ready: seat.ready,
          connected: seat.connected,
          isHost: seat.sessionId === room.hostPlayerId,
        }
      })

    const availableCharacters = this.characterCatalog.filter(id => !picked.has(id))

    return {
      roomCode: room.roomCode,
      hostPlayerId: room.hostPlayerId,
      scenarioId: room.match.scenarioId,
      started: room.match.started,
      seats,
      availableCharacters,
    }
  }

  private async getOrRestoreRoom(roomCode: string): Promise<RoomRuntimeState | null> {
    const existing = this.rooms.get(roomCode)
    if (existing) {
      return existing
    }

    const persisted = await this.dispatcher.loadSnapshot(roomCode)
    if (!persisted) {
      return null
    }

    const commandLog = new Map<string, ProcessedCommandEntry>()
    for (const commandId of persisted.processedCommandIds) {
      commandLog.set(commandId, {
        payloadHash: null,
        revision: persisted.match.revision,
      })
    }

    // Restaura sessões como desconectadas até que os clientes reconectem com sessionToken
    const normalizedSeats = { ...persisted.match.seats }
    for (const [seatId, seat] of Object.entries(normalizedSeats)) {
      normalizedSeats[seatId] = { ...seat, connected: false }
      this.sessions.restoreSession({
        roomCode,
        playerId: seat.sessionId,
        playerName: seat.displayName,
        connected: false,
      })
    }

    const restoredRoom: RoomRuntimeState = {
      roomCode,
      hostPlayerId: persisted.match.turnOrder[0] ?? '',
      match: {
        ...persisted.match,
        seats: normalizedSeats,
      },
      reservesByType: { ...persisted.reservesByType },
      rng: createTrackedSeededRandom(persisted.rng.seed, persisted.rng.callsConsumed),
      processedCommandIds: [...persisted.processedCommandIds],
      commandLog,
      lastActivityAt: this.now(),
    }

    this.rooms.set(roomCode, restoredRoom)
    return restoredRoom
  }

  private createFreshRoom(roomCode: string): RoomRuntimeState {
    const seed = this.seedFactory(roomCode)
    const rng = createTrackedSeededRandom(seed)
    const match = createTurnMatch({
      matchId: `match_${randomUUID()}`,
      roomCode,
      scenarioId: this.defaultScenarioId,
      deck: this.deckFactory(),
    })

    const room: RoomRuntimeState = {
      roomCode,
      hostPlayerId: '',
      match,
      reservesByType: { ...DEFAULT_RESERVES_BY_TYPE },
      rng,
      processedCommandIds: [],
      commandLog: new Map(),
      lastActivityAt: this.now(),
    }

    this.rooms.set(roomCode, room)
    return room
  }

  async joinRoom(input: {
    readonly roomCode: string
    readonly playerName: string
    readonly socketId: string
    readonly sessionToken?: string
  }): Promise<OperationResult<JoinRoomResult>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject(
        'INVALID_ROOM_CODE',
        'Código de sala inválido. Use de 3 a 32 caracteres alfanuméricos ou hífen.',
      )
    }

    const playerName = input.playerName.trim()
    if (playerName.length === 0 || playerName.length > 40) {
      return reject('INVALID_PAYLOAD', 'Nome de jogador inválido (1 a 40 caracteres).')
    }

    return this.enqueueRoom(roomCode, async () => {
      let room = await this.getOrRestoreRoom(roomCode)
      const isNewRoom = room === null
      if (!room) {
        room = this.createFreshRoom(roomCode)
      }

      const { session, reconnected } = this.sessions.registerOrReconnect({
        roomCode,
        playerName,
        socketId: input.socketId,
        sessionToken: input.sessionToken,
      })

      const seatExists = room.match.seats[session.playerId] !== undefined
      if (room.match.started && !seatExists) {
        this.sessions.removeSession(roomCode, session.playerId)
        return reject(
          'MATCH_ALREADY_STARTED',
          'A partida já foi iniciada e não aceita novos jogadores.',
          { currentRevision: room.match.revision },
        )
      }

      const transition = joinSeat(room.match, {
        sessionId: session.playerId,
        displayName: session.playerName,
      })
      if (!transition.ok) {
        if (!reconnected && !seatExists) {
          this.sessions.removeSession(roomCode, session.playerId)
        }
        if (isNewRoom && Object.keys(room.match.seats).length === 0) {
          this.rooms.delete(roomCode)
        }
        return reject(
          transition.errorCode ?? 'ROOM_FULL',
          transition.errorMessage ?? 'Não foi possível entrar na sala.',
          { currentRevision: room.match.revision },
        )
      }

      room.match = transition.state
      if (!room.hostPlayerId) {
        room.hostPlayerId = session.playerId
      }
      room.lastEvent = {
        type: 'PLAYER_JOINED',
        playerId: session.playerId,
        reconnected: reconnected || seatExists,
      }
      room.lastActivityAt = this.now()

      await this.dispatcher.saveSnapshot(room)

      return {
        ok: true,
        value: {
          session: {
            roomCode,
            playerId: session.playerId,
            sessionToken: session.sessionToken,
          },
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
          reconnected: reconnected || seatExists,
        },
      }
    })
  }

  async selectCharacter(input: {
    readonly roomCode: string
    readonly socketId: string
    readonly characterId: string
  }): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.')
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.')
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          currentRevision: room.match.revision,
        })
      }

      if (room.match.started || room.match.phase !== 'lobby') {
        return reject(
          'MATCH_ALREADY_STARTED',
          'Personagem só pode ser alterado antes do início da partida.',
          { currentRevision: room.match.revision },
        )
      }

      const characterId = input.characterId.trim()
      if (!this.characterCatalog.includes(characterId)) {
        return reject('CHARACTER_UNAVAILABLE', `Personagem inválido: "${characterId}".`, {
          currentRevision: room.match.revision,
        })
      }

      for (const seat of Object.values(room.match.seats)) {
        if (seat.sessionId !== session.playerId && seat.characterId === characterId) {
          return reject(
            'CHARACTER_UNAVAILABLE',
            `Personagem "${characterId}" já escolhido por outro jogador.`,
            { currentRevision: room.match.revision },
          )
        }
      }

      const currentSeat = room.match.seats[session.playerId]
      if (currentSeat.characterId !== characterId) {
        room.match = {
          ...room.match,
          seats: {
            ...room.match.seats,
            [session.playerId]: {
              ...currentSeat,
              characterId,
            },
          },
          revision: room.match.revision + 1,
        }
        room.lastActivityAt = this.now()
        await this.dispatcher.saveSnapshot(room)
      }

      return {
        ok: true,
        value: {
          roomCode,
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
        },
      }
    })
  }

  async selectScenario(input: {
    readonly roomCode: string
    readonly socketId: string
    readonly scenarioId: string
  }): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.')
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.')
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          currentRevision: room.match.revision,
        })
      }

      if (session.playerId !== room.hostPlayerId) {
        return reject('NOT_HOST', 'Apenas o anfitrião pode selecionar o cenário.', {
          currentRevision: room.match.revision,
        })
      }

      if (room.match.started || room.match.phase !== 'lobby') {
        return reject(
          'MATCH_ALREADY_STARTED',
          'Cenário só pode ser alterado antes do início da partida.',
          { currentRevision: room.match.revision },
        )
      }

      const scenarioId = input.scenarioId.trim()
      if (!(ALLOWED_SCENARIO_IDS as readonly string[]).includes(scenarioId)) {
        return reject(
          'INVALID_SCENARIO',
          `Cenário inválido: "${scenarioId}". Escolha entre 0 e 10.`,
          { currentRevision: room.match.revision },
        )
      }

      if (room.match.scenarioId !== scenarioId) {
        room.match = {
          ...room.match,
          scenarioId,
          revision: room.match.revision + 1,
        }
        room.lastActivityAt = this.now()
        await this.dispatcher.saveSnapshot(room)
      }

      return {
        ok: true,
        value: {
          roomCode,
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
        },
      }
    })
  }

  async setReady(input: {
    readonly roomCode: string
    readonly socketId: string
    readonly ready: boolean
  }): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.')
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.')
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          currentRevision: room.match.revision,
        })
      }

      const transition = setSeatReady(room.match, session.playerId, input.ready)
      if (!transition.ok) {
        return reject(
          transition.errorCode ?? 'INVALID_PHASE',
          transition.errorMessage ?? 'Não foi possível alterar prontidão.',
          { currentRevision: room.match.revision },
        )
      }

      room.match = transition.state
      room.lastActivityAt = this.now()
      await this.dispatcher.saveSnapshot(room)

      return {
        ok: true,
        value: {
          roomCode,
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
        },
      }
    })
  }

  async startMatch(input: {
    readonly roomCode: string
    readonly socketId: string
  }): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.')
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.')
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          currentRevision: room.match.revision,
        })
      }

      if (session.playerId !== room.hostPlayerId) {
        return reject('NOT_HOST', 'Apenas o anfitrião pode iniciar a partida.', {
          currentRevision: room.match.revision,
        })
      }

      const transition = engineStartMatch(room.match, room.rng.next, {
        requireAllReady: this.requireAllReady,
      })
      if (!transition.ok) {
        return reject(
          transition.errorCode ?? 'MATCH_ALREADY_STARTED',
          transition.errorMessage ?? 'Não foi possível iniciar a partida.',
          { currentRevision: room.match.revision },
        )
      }

      room.match = transition.state
      room.lastEvent = {
        type: 'MATCH_STARTED',
        round: room.match.round,
        activePlayerId: room.match.activeSessionId,
      }
      room.lastActivityAt = this.now()
      await this.dispatcher.saveSnapshot(room)

      return {
        ok: true,
        value: {
          roomCode,
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
        },
      }
    })
  }

  async executeCommand(input: {
    readonly roomCode: string
    readonly socketId: string
    readonly commandId: string
    readonly expectedRevision: number
    readonly payload: Record<string, unknown>
  }): Promise<OperationResult<DispatchCommandOutput & { readonly roomCode: string }>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.', {
        commandId: input.commandId,
      })
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.', {
          commandId: input.commandId,
        })
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          commandId: input.commandId,
          currentRevision: room.match.revision,
        })
      }

      this.sessions.touchSocket(input.socketId)
      const dispatched = await this.dispatcher.dispatch(room, {
        playerId: session.playerId,
        commandId: input.commandId,
        expectedRevision: input.expectedRevision,
        payload: input.payload,
      })
      if (!dispatched.ok) {
        return dispatched
      }

      return {
        ok: true,
        value: {
          roomCode,
          matchState: dispatched.value.matchState,
          idempotentReplay: dispatched.value.idempotentReplay,
        },
      }
    })
  }

  async requestSync(input: {
    readonly roomCode: string
    readonly socketId: string
  }): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(input.roomCode)
    if (!roomCode) {
      return reject('INVALID_ROOM_CODE', 'Código de sala inválido.')
    }

    return this.enqueueRoom(roomCode, async () => {
      const room = await this.getOrRestoreRoom(roomCode)
      if (!room) {
        return reject('ROOM_NOT_FOUND', 'Sala não encontrada.')
      }

      const session = this.sessions.getBySocketId(input.socketId)
      if (!session || session.roomCode !== roomCode || !room.match.seats[session.playerId]) {
        return reject('NOT_IN_ROOM', 'Jogador não está conectado a esta sala.', {
          currentRevision: room.match.revision,
        })
      }

      return {
        ok: true,
        value: {
          roomCode,
          lobbyState: this.buildLobbyState(room),
          matchState: buildMatchStateMessage(room),
        },
      }
    })
  }

  async handleDisconnect(socketId: string): Promise<DisconnectResult | null> {
    const session = this.sessions.disconnectSocket(socketId)
    if (!session) {
      return null
    }

    return this.enqueueRoom(session.roomCode, async () => {
      const room = this.rooms.get(session.roomCode)
      if (!room) {
        return null
      }

      const transition = disconnectSeat(room.match, session.playerId)
      room.match = transition.state
      room.lastEvent = {
        type: 'PLAYER_DISCONNECTED',
        playerId: session.playerId,
      }
      room.lastActivityAt = this.now()
      await this.dispatcher.saveSnapshot(room)

      return {
        roomCode: session.roomCode,
        playerId: session.playerId,
        lobbyState: this.buildLobbyState(room),
        matchState: buildMatchStateMessage(room),
      }
    })
  }

  /**
   * Remove da memória salas ociosas sem jogadores conectados após o TTL configurável.
   * O snapshot permanece persistido no store para recuperação transparente no próximo join.
   */
  pruneIdleRooms(ttlMs?: number): readonly string[] {
    const expired = this.sessions.pruneExpiredRooms(ttlMs ?? this.idleTtlMs)
    for (const roomCode of expired) {
      this.rooms.delete(roomCode)
    }
    return expired
  }

  hasRoomInMemory(roomCode: string): boolean {
    const normalized = normalizeRoomCode(roomCode)
    return normalized !== null && this.rooms.has(normalized)
  }

  async getPersistedMatchState(roomCode: string): Promise<RoomMatchStateMessage | null> {
    const normalized = normalizeRoomCode(roomCode)
    if (!normalized) return null
    return this.enqueueRoom(normalized, async () => {
      const room = await this.getOrRestoreRoom(normalized)
      return room ? buildMatchStateMessage(room) : null
    })
  }
}
