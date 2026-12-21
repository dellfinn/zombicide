import { io } from "socket.io-client";
import { validateRoomCode } from "./roomCode.ts";
import {
  clearStoredSessionToken,
  createBrowserSessionStorage,
  readStoredSessionToken,
  writeStoredSessionToken,
} from "./sessionStorage.ts";
import type {
  CreateRoomClientAdapterOptions,
  JoinRoomInput,
  LeaveRoomOptions,
  RoomClientAdapter,
  RoomClientSnapshot,
  RoomCommandPayload,
  RoomCommandRejectedEvent,
  RoomJoinPayload,
  RoomLobbyStateEvent,
  RoomMatchStateEvent,
  RoomSessionEvent,
  SendCommandOptions,
  SocketEventListener,
  SocketLike,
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

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRoomSessionEvent(value: unknown): value is RoomSessionEvent {
  return (
    isObjectRecord(value) &&
    typeof value.roomCode === "string" &&
    typeof value.playerId === "string" &&
    typeof value.sessionToken === "string"
  );
}

function isRoomLobbyStateEvent(value: unknown): value is RoomLobbyStateEvent {
  return (
    isObjectRecord(value) &&
    typeof value.roomCode === "string" &&
    typeof value.hostPlayerId === "string" &&
    typeof value.scenarioId === "string" &&
    typeof value.started === "boolean" &&
    Array.isArray(value.seats) &&
    Array.isArray(value.availableCharacters)
  );
}

function isRoomMatchStateEvent(value: unknown): value is RoomMatchStateEvent {
  return (
    isObjectRecord(value) &&
    typeof value.roomCode === "string" &&
    typeof value.revision === "number" &&
    "state" in value
  );
}

function isRoomCommandRejectedEvent(value: unknown): value is RoomCommandRejectedEvent {
  return (
    isObjectRecord(value) && typeof value.code === "string" && typeof value.message === "string"
  );
}

function emitJoinPayload(targetSocket: SocketLike, payload: RoomJoinPayload): void {
  targetSocket.emit("room:join", payload);
}

function createDefaultSocket(url?: string): SocketLike {
  const raw = io(url, {
    autoConnect: false,
    reconnection: true,
  });
  return {
    get connected() {
      return raw.connected;
    },
    emit(event, payload) {
      raw.emit(event, payload);
    },
    on(event, listener) {
      raw.on(event, listener);
    },
    off(event, listener) {
      raw.off(event, listener);
    },
    connect() {
      raw.connect();
    },
    disconnect() {
      raw.disconnect();
    },
    io: {
      on(event, listener) {
        if (event === "reconnect_attempt") {
          raw.io.on("reconnect_attempt", listener);
        }
      },
      off(event, listener) {
        if (event === "reconnect_attempt") {
          raw.io.off("reconnect_attempt", listener);
        }
      },
    },
  };
}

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

  const handleConnect: SocketEventListener = () => {
    if (disposed || !socket) {
      return;
    }
    const isReconnect = hadConnectedOnce && snapshot.roomCode !== null;
    hadConnectedOnce = true;
    voluntaryLeave = false;

    update({
      status: "connected",
      reconnectAttempt: 0,
    });

    if (pendingJoin) {
      const payloadToSend = pendingJoin;
      pendingJoin = null;
      emitJoinPayload(socket, payloadToSend);
      return;
    }

    if (
      isReconnect &&
      snapshot.roomCode !== null &&
      snapshot.roomCode !== "" &&
      snapshot.playerName !== null &&
      snapshot.playerName !== ""
    ) {
      const storedToken =
        snapshot.sessionToken ?? readStoredSessionToken(storage, snapshot.roomCode);
      const rejoinPayload: RoomJoinPayload =
        storedToken !== null && storedToken !== ""
          ? {
              roomCode: snapshot.roomCode,
              playerName: snapshot.playerName,
              sessionToken: storedToken,
            }
          : {
              roomCode: snapshot.roomCode,
              playerName: snapshot.playerName,
            };

      emitJoinPayload(socket, rejoinPayload);
      update({ isSyncing: true });
      socket.emit("room:request_sync", { roomCode: snapshot.roomCode });
    }
  };

  const handleDisconnect: SocketEventListener = () => {
    if (disposed) {
      return;
    }
    if (voluntaryLeave || snapshot.roomCode === null || snapshot.roomCode === "") {
      update({
        status: "disconnected",
        isSyncing: false,
      });
      return;
    }
    update({
      status: "reconnecting",
      isSyncing: false,
      startRequested: false,
    });
  };

  const handleConnectError: SocketEventListener = () => {
    if (disposed) {
      return;
    }
    update({
      status:
        snapshot.roomCode !== null && snapshot.roomCode !== "" && hadConnectedOnce
          ? "reconnecting"
          : "error",
      isSyncing: false,
    });
  };

  const handleReconnectAttempt: SocketEventListener = (attemptArg) => {
    if (disposed) {
      return;
    }
    const attempt =
      typeof attemptArg === "number" && Number.isFinite(attemptArg)
        ? attemptArg
        : snapshot.reconnectAttempt + 1;
    update({
      status: "reconnecting",
      reconnectAttempt: attempt,
    });
  };

  const handleSession: SocketEventListener = (raw) => {
    if (disposed || !isRoomSessionEvent(raw)) {
      return;
    }
    writeStoredSessionToken(storage, raw.roomCode, raw.sessionToken);
    update({
      roomCode: raw.roomCode,
      playerId: raw.playerId,
      sessionToken: raw.sessionToken,
    });
  };

  const handleLobbyState: SocketEventListener = (raw) => {
    if (disposed || !isRoomLobbyStateEvent(raw)) {
      return;
    }
    update({
      roomCode: raw.roomCode,
      lobby: raw,
      isSyncing: false,
      startRequested: raw.started,
    });
  };

  const handleMatchState: SocketEventListener = (raw) => {
    if (disposed || !isRoomMatchStateEvent(raw)) {
      return;
    }
    const nextRevision = Math.max(snapshot.revision, raw.revision);
    update({
      roomCode: raw.roomCode,
      match: raw,
      revision: nextRevision,
      isSyncing: false,
      lastRejected: null,
      startRequested: true,
    });
  };

  const handleCommandRejected: SocketEventListener = (raw) => {
    if (disposed || !isRoomCommandRejectedEvent(raw)) {
      return;
    }
    const shouldResync =
      typeof raw.currentRevision === "number" &&
      raw.currentRevision > snapshot.revision &&
      snapshot.roomCode !== null &&
      socket !== null &&
      socket.connected;

    update({
      lastRejected: raw,
      startRequested: false,
      isSyncing: shouldResync ? true : snapshot.isSyncing,
    });

    if (shouldResync && socket && snapshot.roomCode !== null && snapshot.roomCode !== "") {
      socket.emit("room:request_sync", { roomCode: snapshot.roomCode });
    }
  };

  function bindSocket(target: SocketLike): void {
    target.on("connect", handleConnect);
    target.on("disconnect", handleDisconnect);
    target.on("connect_error", handleConnectError);
    target.on("reconnect_attempt", handleReconnectAttempt);
    target.on("room:session", handleSession);
    target.on("room:lobby_state", handleLobbyState);
    target.on("room:match_state", handleMatchState);
    target.on("room:command_rejected", handleCommandRejected);
    target.io?.on("reconnect_attempt", handleReconnectAttempt);
  }

  function unbindSocket(target: SocketLike): void {
    target.off("connect", handleConnect);
    target.off("disconnect", handleDisconnect);
    target.off("connect_error", handleConnectError);
    target.off("reconnect_attempt", handleReconnectAttempt);
    target.off("room:session", handleSession);
    target.off("room:lobby_state", handleLobbyState);
    target.off("room:match_state", handleMatchState);
    target.off("room:command_rejected", handleCommandRejected);
    target.io?.off("reconnect_attempt", handleReconnectAttempt);
  }

  function ensureSocket(): SocketLike {
    if (socket) {
      return socket;
    }
    const created: SocketLike = options.socketFactory
      ? options.socketFactory()
      : createDefaultSocket(options.url);
    socket = created;
    bindSocket(created);
    return created;
  }

  if (socket) {
    bindSocket(socket);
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
        unbindSocket(socket);
        socket.disconnect?.();
      }
      listeners.clear();
    },
  };
}
