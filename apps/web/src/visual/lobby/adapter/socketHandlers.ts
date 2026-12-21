import { readStoredSessionToken, writeStoredSessionToken } from "../sessionStorage.ts";
import type {
  RoomClientSnapshot,
  RoomJoinPayload,
  SessionStorageAdapter,
  SocketEventListener,
  SocketLike,
} from "../types";
import {
  emitJoinPayload,
  isRoomCommandRejectedEvent,
  isRoomLobbyStateEvent,
  isRoomMatchStateEvent,
  isRoomSessionEvent,
} from "./eventGuards.ts";

export interface SocketHandlerContext {
  readonly storage: SessionStorageAdapter;
  readonly isDisposed: () => boolean;
  readonly getSocket: () => SocketLike | null;
  readonly getSnapshot: () => RoomClientSnapshot;
  readonly update: (patch: Partial<RoomClientSnapshot>) => void;
  readonly consumePendingJoin: () => RoomJoinPayload | null;
  readonly getHadConnectedOnce: () => boolean;
  readonly setHadConnectedOnce: (value: boolean) => void;
  readonly isVoluntaryLeave: () => boolean;
  readonly setVoluntaryLeave: (value: boolean) => void;
}

export interface BoundSocketHandlers {
  readonly handleConnect: SocketEventListener;
  readonly handleDisconnect: SocketEventListener;
  readonly handleConnectError: SocketEventListener;
  readonly handleReconnectAttempt: SocketEventListener;
  readonly handleSession: SocketEventListener;
  readonly handleLobbyState: SocketEventListener;
  readonly handleMatchState: SocketEventListener;
  readonly handleCommandRejected: SocketEventListener;
}

export function createSocketHandlers(context: SocketHandlerContext): BoundSocketHandlers {
  const handleConnect: SocketEventListener = () => {
    const socket = context.getSocket();
    if (context.isDisposed() || !socket) {
      return;
    }
    const snapshot = context.getSnapshot();
    const isReconnect = context.getHadConnectedOnce() && snapshot.roomCode !== null;
    context.setHadConnectedOnce(true);
    context.setVoluntaryLeave(false);

    context.update({
      status: "connected",
      reconnectAttempt: 0,
    });

    const pendingJoin = context.consumePendingJoin();
    if (pendingJoin) {
      emitJoinPayload(socket, pendingJoin);
      return;
    }

    const currentSnapshot = context.getSnapshot();
    if (
      isReconnect &&
      currentSnapshot.roomCode !== null &&
      currentSnapshot.roomCode !== "" &&
      currentSnapshot.playerName !== null &&
      currentSnapshot.playerName !== ""
    ) {
      const storedToken =
        currentSnapshot.sessionToken ??
        readStoredSessionToken(context.storage, currentSnapshot.roomCode);
      const rejoinPayload: RoomJoinPayload =
        storedToken !== null && storedToken !== ""
          ? {
              roomCode: currentSnapshot.roomCode,
              playerName: currentSnapshot.playerName,
              sessionToken: storedToken,
            }
          : {
              roomCode: currentSnapshot.roomCode,
              playerName: currentSnapshot.playerName,
            };

      emitJoinPayload(socket, rejoinPayload);
      context.update({ isSyncing: true });
      socket.emit("room:request_sync", { roomCode: currentSnapshot.roomCode });
    }
  };

  const handleDisconnect: SocketEventListener = () => {
    if (context.isDisposed()) {
      return;
    }
    const snapshot = context.getSnapshot();
    if (context.isVoluntaryLeave() || snapshot.roomCode === null || snapshot.roomCode === "") {
      context.update({
        status: "disconnected",
        isSyncing: false,
      });
      return;
    }
    context.update({
      status: "reconnecting",
      isSyncing: false,
      startRequested: false,
    });
  };

  const handleConnectError: SocketEventListener = () => {
    if (context.isDisposed()) {
      return;
    }
    const snapshot = context.getSnapshot();
    context.update({
      status:
        snapshot.roomCode !== null && snapshot.roomCode !== "" && context.getHadConnectedOnce()
          ? "reconnecting"
          : "error",
      isSyncing: false,
    });
  };

  const handleReconnectAttempt: SocketEventListener = (attemptArg) => {
    if (context.isDisposed()) {
      return;
    }
    const snapshot = context.getSnapshot();
    const attempt =
      typeof attemptArg === "number" && Number.isFinite(attemptArg)
        ? attemptArg
        : snapshot.reconnectAttempt + 1;
    context.update({
      status: "reconnecting",
      reconnectAttempt: attempt,
    });
  };

  const handleSession: SocketEventListener = (raw) => {
    if (context.isDisposed() || !isRoomSessionEvent(raw)) {
      return;
    }
    writeStoredSessionToken(context.storage, raw.roomCode, raw.sessionToken);
    context.update({
      roomCode: raw.roomCode,
      playerId: raw.playerId,
      sessionToken: raw.sessionToken,
    });
  };

  const handleLobbyState: SocketEventListener = (raw) => {
    if (context.isDisposed() || !isRoomLobbyStateEvent(raw)) {
      return;
    }
    context.update({
      roomCode: raw.roomCode,
      lobby: raw,
      isSyncing: false,
      startRequested: raw.started,
    });
  };

  const handleMatchState: SocketEventListener = (raw) => {
    if (context.isDisposed() || !isRoomMatchStateEvent(raw)) {
      return;
    }
    const snapshot = context.getSnapshot();
    const nextRevision = Math.max(snapshot.revision, raw.revision);
    context.update({
      roomCode: raw.roomCode,
      match: raw,
      revision: nextRevision,
      isSyncing: false,
      lastRejected: null,
      startRequested: true,
    });
  };

  const handleCommandRejected: SocketEventListener = (raw) => {
    if (context.isDisposed() || !isRoomCommandRejectedEvent(raw)) {
      return;
    }
    const snapshot = context.getSnapshot();
    const socket = context.getSocket();
    const shouldResync =
      typeof raw.currentRevision === "number" &&
      raw.currentRevision > snapshot.revision &&
      snapshot.roomCode !== null &&
      socket !== null &&
      socket.connected;

    context.update({
      lastRejected: raw,
      startRequested: false,
      isSyncing: shouldResync ? true : snapshot.isSyncing,
    });

    if (shouldResync && socket !== null && snapshot.roomCode !== null && snapshot.roomCode !== "") {
      socket.emit("room:request_sync", { roomCode: snapshot.roomCode });
    }
  };

  return {
    handleConnect,
    handleDisconnect,
    handleConnectError,
    handleReconnectAttempt,
    handleSession,
    handleLobbyState,
    handleMatchState,
    handleCommandRejected,
  };
}

export function bindSocket(target: SocketLike, handlers: BoundSocketHandlers): void {
  target.on("connect", handlers.handleConnect);
  target.on("disconnect", handlers.handleDisconnect);
  target.on("connect_error", handlers.handleConnectError);
  target.on("reconnect_attempt", handlers.handleReconnectAttempt);
  target.on("room:session", handlers.handleSession);
  target.on("room:lobby_state", handlers.handleLobbyState);
  target.on("room:match_state", handlers.handleMatchState);
  target.on("room:command_rejected", handlers.handleCommandRejected);
  target.io?.on("reconnect_attempt", handlers.handleReconnectAttempt);
}

export function unbindSocket(target: SocketLike, handlers: BoundSocketHandlers): void {
  target.off("connect", handlers.handleConnect);
  target.off("disconnect", handlers.handleDisconnect);
  target.off("connect_error", handlers.handleConnectError);
  target.off("reconnect_attempt", handlers.handleReconnectAttempt);
  target.off("room:session", handlers.handleSession);
  target.off("room:lobby_state", handlers.handleLobbyState);
  target.off("room:match_state", handlers.handleMatchState);
  target.off("room:command_rejected", handlers.handleCommandRejected);
  target.io?.off("reconnect_attempt", handlers.handleReconnectAttempt);
}
