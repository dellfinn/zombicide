import { disconnectSeat } from "../../../packages/engine/turns/index.ts";
import {
  buildMatchStateMessage,
  CommandDispatcher,
  type DispatchCommandOutput,
  type RoomRuntimeState,
} from "./commandDispatcher.ts";
import {
  buildLobbyState,
  buildRoomBundle,
  createDefaultEquipmentDeck,
  createFreshRoomState,
  defaultSeedFromRoomCode,
  restoreRoomFromSnapshot,
  type DisconnectResult,
  type JoinRoomResult,
  type RoomManagerOptions,
  type RoomStateBundle,
} from "./roomLifecycle.ts";
import {
  applyCharacterSelection,
  applyJoinTransition,
  applyReadyAndStart,
  applyScenarioSelection,
  rejectRoom,
  validateJoinInput,
} from "./roomOperations.ts";
import { SessionManager } from "./sessionManager.ts";
import {
  DEFAULT_CHARACTER_IDS,
  normalizeRoomCode,
  type OperationResult,
  type RoomMatchStateMessage,
} from "./types.ts";

export { createDefaultEquipmentDeck } from "./roomLifecycle.ts";
export type { DisconnectResult, JoinRoomResult, RoomManagerOptions, RoomStateBundle };

export class RoomManager {
  readonly sessions: SessionManager;
  readonly dispatcher: CommandDispatcher;
  private readonly characterCatalog: readonly string[];
  private readonly defaultScenarioId: string;
  private readonly deckFactory: () => ReturnType<typeof createDefaultEquipmentDeck>;
  private readonly seedFactory: (roomCode: string) => number;
  private readonly now: () => number;
  private readonly idleTtlMs: number;
  private readonly requireAllReady: boolean;
  private readonly rooms = new Map<string, RoomRuntimeState>();
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(options: RoomManagerOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.idleTtlMs = options.idleTtlMs ?? 30 * 60 * 1000;
    this.sessions =
      options.sessionManager ??
      new SessionManager({ ...options.sessionOptions, now: this.now, idleTtlMs: this.idleTtlMs });
    this.dispatcher =
      options.dispatcher ?? new CommandDispatcher({ store: options.store, now: this.now });
    this.characterCatalog = options.availableCharacters ?? DEFAULT_CHARACTER_IDS;
    this.defaultScenarioId = options.defaultScenarioId ?? "1";
    this.deckFactory = options.deckFactory ?? createDefaultEquipmentDeck;
    this.seedFactory = options.seedFactory ?? defaultSeedFromRoomCode;
    this.requireAllReady = options.requireAllReady ?? true;
  }

  private enqueueRoom<T>(roomCode: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(roomCode) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    const tail = next.finally(() => {
      if (this.queues.get(roomCode) === tail) this.queues.delete(roomCode);
    });
    this.queues.set(roomCode, tail);
    return next;
  }

  private async getOrRestoreRoom(roomCode: string): Promise<RoomRuntimeState | null> {
    const existing = this.rooms.get(roomCode);
    if (existing) return existing;
    const persisted = await this.dispatcher.loadSnapshot(roomCode);
    const restored = restoreRoomFromSnapshot(roomCode, persisted, this.sessions, this.now());
    if (restored) this.rooms.set(roomCode, restored);
    return restored;
  }

  private async resolveMemberRoom(
    roomCode: string,
    socketId: string,
    commandId?: string,
  ): Promise<OperationResult<{ readonly room: RoomRuntimeState; readonly playerId: string }>> {
    const room = await this.getOrRestoreRoom(roomCode);
    if (!room) return rejectRoom("ROOM_NOT_FOUND", "Sala não encontrada.", { commandId });
    const session = this.sessions.getBySocketId(socketId);
    if (
      !session ||
      session.roomCode !== roomCode ||
      room.match.seats[session.playerId] === undefined
    ) {
      return rejectRoom("NOT_IN_ROOM", "Jogador não está conectado a esta sala.", {
        commandId,
        currentRevision: room.match.revision,
      });
    }
    return { ok: true, value: { room, playerId: session.playerId } };
  }

  private withMember(
    rawRoomCode: string,
    socketId: string,
    action: (room: RoomRuntimeState, playerId: string) => Promise<OperationResult<RoomStateBundle>>,
  ): Promise<OperationResult<RoomStateBundle>> {
    const roomCode = normalizeRoomCode(rawRoomCode);
    if (roomCode === null) {
      return Promise.resolve(rejectRoom("INVALID_ROOM_CODE", "Código de sala inválido."));
    }
    return this.enqueueRoom(roomCode, async () => {
      const resolved = await this.resolveMemberRoom(roomCode, socketId);
      return resolved.ok ? action(resolved.value.room, resolved.value.playerId) : resolved;
    });
  }

  private async runJoin(
    roomCode: string,
    playerName: string,
    socketId: string,
    sessionToken?: string,
  ): Promise<OperationResult<JoinRoomResult>> {
    let room = await this.getOrRestoreRoom(roomCode);
    const isNewRoom = room === null;
    if (!room) {
      room = createFreshRoomState(
        roomCode,
        this.defaultScenarioId,
        this.seedFactory(roomCode),
        this.deckFactory(),
        this.now(),
      );
      this.rooms.set(roomCode, room);
    }
    const { session, reconnected } = this.sessions.registerOrReconnect({
      roomCode,
      playerName,
      socketId,
      sessionToken,
    });
    const seatExists = room.match.seats[session.playerId] !== undefined;
    const applied = applyJoinTransition(room, session, reconnected, this.now());
    if (!applied.ok) {
      if (!reconnected && !seatExists) this.sessions.removeSession(roomCode, session.playerId);
      if (isNewRoom && Object.keys(room.match.seats).length === 0) this.rooms.delete(roomCode);
      return applied;
    }
    await this.dispatcher.saveSnapshot(room);
    return {
      ok: true,
      value: {
        session: { roomCode, playerId: session.playerId, sessionToken: session.sessionToken },
        lobbyState: buildLobbyState(room, this.characterCatalog),
        matchState: buildMatchStateMessage(room),
        reconnected: applied.value,
      },
    };
  }

  joinRoom(input: {
    readonly roomCode: string;
    readonly playerName: string;
    readonly socketId: string;
    readonly sessionToken?: string;
  }): Promise<OperationResult<JoinRoomResult>> {
    const valid = validateJoinInput(input);
    if (!valid.ok) return Promise.resolve(valid);
    const { roomCode, playerName } = valid.value;
    return this.enqueueRoom(roomCode, () =>
      this.runJoin(roomCode, playerName, input.socketId, input.sessionToken),
    );
  }

  private async commitBundle(
    room: RoomRuntimeState,
    applied: OperationResult<boolean>,
  ): Promise<OperationResult<RoomStateBundle>> {
    if (!applied.ok) return applied;
    if (applied.value) await this.dispatcher.saveSnapshot(room);
    return { ok: true, value: buildRoomBundle(room, this.characterCatalog) };
  }

  selectCharacter(input: { roomCode: string; socketId: string; characterId: string }) {
    return this.withMember(input.roomCode, input.socketId, (room, playerId) =>
      this.commitBundle(
        room,
        applyCharacterSelection(
          room,
          playerId,
          input.characterId,
          this.characterCatalog,
          this.now(),
        ),
      ),
    );
  }

  selectScenario(input: { roomCode: string; socketId: string; scenarioId: string }) {
    return this.withMember(input.roomCode, input.socketId, (room, playerId) =>
      this.commitBundle(room, applyScenarioSelection(room, playerId, input.scenarioId, this.now())),
    );
  }

  setReady(input: { roomCode: string; socketId: string; ready: boolean }) {
    return this.withMember(input.roomCode, input.socketId, (room, playerId) =>
      this.commitBundle(
        room,
        applyReadyAndStart(room, playerId, { type: "ready", ready: input.ready }, this.now()),
      ),
    );
  }

  startMatch(input: { roomCode: string; socketId: string }) {
    return this.withMember(input.roomCode, input.socketId, (room, playerId) =>
      this.commitBundle(
        room,
        applyReadyAndStart(
          room,
          playerId,
          { type: "start", requireAllReady: this.requireAllReady },
          this.now(),
        ),
      ),
    );
  }

  executeCommand(input: {
    roomCode: string;
    socketId: string;
    commandId: string;
    expectedRevision: number;
    payload: Record<string, unknown>;
  }): Promise<OperationResult<DispatchCommandOutput & { readonly roomCode: string }>> {
    const roomCode = normalizeRoomCode(input.roomCode);
    if (roomCode === null) {
      return Promise.resolve(
        rejectRoom("INVALID_ROOM_CODE", "Código de sala inválido.", { commandId: input.commandId }),
      );
    }
    return this.enqueueRoom(roomCode, async () => {
      const resolved = await this.resolveMemberRoom(roomCode, input.socketId, input.commandId);
      if (!resolved.ok) return resolved;
      this.sessions.touchSocket(input.socketId);
      const dispatched = await this.dispatcher.dispatch(resolved.value.room, {
        playerId: resolved.value.playerId,
        commandId: input.commandId,
        expectedRevision: input.expectedRevision,
        payload: input.payload,
      });
      return dispatched.ok ? { ok: true, value: { roomCode, ...dispatched.value } } : dispatched;
    });
  }

  requestSync(input: { roomCode: string; socketId: string }) {
    return this.withMember(input.roomCode, input.socketId, (room) =>
      Promise.resolve({ ok: true, value: buildRoomBundle(room, this.characterCatalog) }),
    );
  }

  handleDisconnect(socketId: string): Promise<DisconnectResult | null> {
    const session = this.sessions.disconnectSocket(socketId);
    if (!session) return Promise.resolve(null);
    return this.enqueueRoom(session.roomCode, async () => {
      const room = this.rooms.get(session.roomCode);
      if (!room) return null;
      room.match = disconnectSeat(room.match, session.playerId).state;
      room.lastEvent = { type: "PLAYER_DISCONNECTED", playerId: session.playerId };
      room.lastActivityAt = this.now();
      await this.dispatcher.saveSnapshot(room);
      const { lobbyState, matchState } = buildRoomBundle(room, this.characterCatalog);
      return { roomCode: session.roomCode, playerId: session.playerId, lobbyState, matchState };
    });
  }

  pruneIdleRooms(ttlMs?: number): readonly string[] {
    const expired = this.sessions.pruneExpiredRooms(ttlMs ?? this.idleTtlMs);
    for (const roomCode of expired) this.rooms.delete(roomCode);
    return expired;
  }

  hasRoomInMemory(roomCode: string): boolean {
    const normalized = normalizeRoomCode(roomCode);
    return normalized !== null && this.rooms.has(normalized);
  }

  getPersistedMatchState(roomCode: string): Promise<RoomMatchStateMessage | null> {
    const normalized = normalizeRoomCode(roomCode);
    if (normalized === null) return Promise.resolve(null);
    return this.enqueueRoom(normalized, async () => {
      const room = await this.getOrRestoreRoom(normalized);
      return room ? buildMatchStateMessage(room) : null;
    });
  }
}
