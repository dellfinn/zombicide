import { createDefaultSocket } from "./adapter/defaultSocket.ts";
import { emitJoinPayload } from "./adapter/eventGuards.ts";
import { bindSocket, createSocketHandlers, unbindSocket } from "./adapter/socketHandlers.ts";
import { validateRoomCode } from "./roomCode.ts";
import {
  clearStoredSessionToken,
  createBrowserSessionStorage,
  readStoredSessionToken,
} from "./sessionStorage.ts";
import type {
  CreateRoomClientAdapterOptions,
  JoinRoomInput,
  LeaveRoomOptions,
  RoomClientAdapter,
  RoomClientSnapshot,
  RoomCommandPayload,
  RoomJoinPayload,
  SendCommandOptions,
  SocketLike,
} from "./types";

export type {
  CreateRoomClientAdapterOptions,
  RoomClientAdapter,
  RoomClientSnapshot,
} from "./types";

const INITIAL_SNAPSHOT: RoomClientSnapshot = {
  status: "idle",
  roomCode: null,
  playerName: null,
  playerId: null,
  sessionToken: null,
  lobby: null,
  match: null,
  revision: 0,
  lastRejected: null,
  reconnectAttempt: 0,
  isSyncing: false,
  startRequested: false,
};

export function createRoomClientAdapter(
  options: CreateRoomClientAdapterOptions = {},
): RoomClientAdapter {
  const storage = options.storage ?? createBrowserSessionStorage();
  const commandIdPrefix = options.commandIdPrefix ?? "cmd";
  const now = options.now ?? (() => Date.now());

  let socket: SocketLike | null = options.socket ?? null;
  let snapshot: RoomClientSnapshot = { ...INITIAL_SNAPSHOT };
  let pendingJoin: RoomJoinPayload | null = null;
  let hadConnectedOnce = false;
  let voluntaryLeave = false;
  let commandCounter = 0;
  let disposed = false;

  const listeners = new Set<(next: RoomClientSnapshot) => void>();

  function notify(next: RoomClientSnapshot): void {
    snapshot = next;
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  function update(patch: Partial<RoomClientSnapshot>): void {
    notify({
      ...snapshot,
      ...patch,
    });
  }

  const handlers = createSocketHandlers({
    storage,
    isDisposed: () => disposed,
    getSocket: () => socket,
    getSnapshot: () => snapshot,
    update,
    consumePendingJoin: () => {
      const next = pendingJoin;
      pendingJoin = null;
      return next;
    },
    getHadConnectedOnce: () => hadConnectedOnce,
    setHadConnectedOnce: (value) => {
      hadConnectedOnce = value;
    },
    isVoluntaryLeave: () => voluntaryLeave,
    setVoluntaryLeave: (value) => {
      voluntaryLeave = value;
    },
  });

  function ensureSocket(): SocketLike {
    if (socket) {
      return socket;
    }
    const created: SocketLike = options.socketFactory
      ? options.socketFactory()
      : createDefaultSocket(options.url);
    socket = created;
    bindSocket(created, handlers);
    return created;
  }

  if (socket) {
    bindSocket(socket, handlers);
    if (socket.connected) {
      hadConnectedOnce = true;
      snapshot = {
        ...snapshot,
        status: "connected",
      };
    }
  }

  function requireActiveRoomCode(): string {
    if (snapshot.roomCode === null || snapshot.roomCode === "") {
      throw new Error("Nenhuma sala ativa conectada.");
    }
    return snapshot.roomCode;
  }

  return {
    getSnapshot(): RoomClientSnapshot {
      return snapshot;
    },

    subscribe(listener: (next: RoomClientSnapshot) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    join(input: JoinRoomInput): RoomJoinPayload {
      if (disposed) {
        throw new Error("RoomClientAdapter já foi descartado.");
      }

      const validation = validateRoomCode(input.roomCode);
      if (!validation.valid) {
        throw new Error(validation.error ?? "Código de sala inválido.");
      }

      const trimmedName = input.playerName.trim();
      if (!trimmedName) {
        throw new Error("Informe o nome do jogador.");
      }

      const roomCode = validation.normalized;
      const inputToken = input.sessionToken?.trim();
      const storedToken =
        inputToken !== undefined && inputToken !== ""
          ? inputToken
          : readStoredSessionToken(storage, roomCode);

      const payload: RoomJoinPayload =
        storedToken !== null && storedToken !== ""
          ? {
              roomCode,
              playerName: trimmedName,
              sessionToken: storedToken,
            }
          : {
              roomCode,
              playerName: trimmedName,
            };

      voluntaryLeave = false;
      const targetSocket = ensureSocket();

      update({
        roomCode,
        playerName: trimmedName,
        sessionToken: storedToken ?? null,
        lastRejected: null,
        status: targetSocket.connected ? "connected" : "connecting",
      });

      if (targetSocket.connected) {
        hadConnectedOnce = true;
        pendingJoin = null;
        emitJoinPayload(targetSocket, payload);
      } else {
        pendingJoin = payload;
        targetSocket.connect?.();
      }

      return payload;
    },

    selectCharacter(characterId: string): void {
      const roomCode = requireActiveRoomCode();
      const targetSocket = ensureSocket();
      targetSocket.emit("room:select_character", {
        roomCode,
        characterId,
      });
    },

    selectScenario(scenarioId: string): void {
      const roomCode = requireActiveRoomCode();
      const targetSocket = ensureSocket();
      targetSocket.emit("room:select_scenario", {
        roomCode,
        scenarioId,
      });
    },

    setReady(ready: boolean): void {
      const roomCode = requireActiveRoomCode();
      const targetSocket = ensureSocket();
      targetSocket.emit("room:set_ready", {
        roomCode,
        ready,
      });
    },

    startMatch(): boolean {
      const roomCode = requireActiveRoomCode();
      if (snapshot.startRequested || snapshot.lobby?.started === true) {
        return false;
      }
      const targetSocket = ensureSocket();
      update({
        startRequested: true,
        lastRejected: null,
      });
      targetSocket.emit("room:start_match", { roomCode });
      return true;
    },

    sendCommand(
      payload: Record<string, unknown>,
      commandOptions?: SendCommandOptions,
    ): RoomCommandPayload {
      const roomCode = requireActiveRoomCode();
      const targetSocket = ensureSocket();
      commandCounter += 1;
      const commandId =
        commandOptions?.commandId ?? `${commandIdPrefix}-${roomCode}-${now()}-${commandCounter}`;
      const expectedRevision = commandOptions?.expectedRevision ?? snapshot.revision;

      const message: RoomCommandPayload = {
        roomCode,
        commandId,
        expectedRevision,
        payload,
      };
      targetSocket.emit("room:command", message);
      return message;
    },

    requestSync(): void {
      const roomCode = requireActiveRoomCode();
      const targetSocket = ensureSocket();
      update({ isSyncing: true });
      targetSocket.emit("room:request_sync", { roomCode });
    },

    clearRejection(): void {
      if (snapshot.lastRejected) {
        update({ lastRejected: null });
      }
    },

    leave(leaveOptions?: LeaveRoomOptions): void {
      const activeCode = snapshot.roomCode;
      voluntaryLeave = true;
      pendingJoin = null;
      if (leaveOptions?.clearSession === true && activeCode !== null && activeCode !== "") {
        clearStoredSessionToken(storage, activeCode);
      }
      socket?.disconnect?.();
      notify({
        ...INITIAL_SNAPSHOT,
        status: "idle",
      });
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      pendingJoin = null;
      if (socket) {
        unbindSocket(socket, handlers);
        socket.disconnect?.();
      }
      listeners.clear();
    },
  };
}
