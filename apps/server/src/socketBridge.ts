import type { RoomManager } from "./roomManager.ts";
import {
  handleCommandEvent,
  handleJoinEvent,
  handleRequestSyncEvent,
  handleSelectCharacterEvent,
  handleSelectScenarioEvent,
  handleSetReadyEvent,
  handleStartMatchEvent,
  safeAsyncHandler,
  toSocketRoomKey,
} from "./socketHandlers.ts";

export { toSocketRoomKey } from "./socketHandlers.ts";

export interface SocketIoEmitterLike {
  emit(event: string, ...args: unknown[]): unknown;
}

export interface SocketIoSocketLike extends SocketIoEmitterLike {
  readonly id: string;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  join(room: string): void | Promise<void>;
  leave(room: string): void | Promise<void>;
}

export interface SocketIoServerLike {
  on(event: "connection", listener: (socket: SocketIoSocketLike) => void): unknown;
  off(event: "connection", listener: (socket: SocketIoSocketLike) => void): unknown;
  to(room: string): SocketIoEmitterLike;
}

function registerSocketListeners(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
): void {
  const joinedRoomRef: { current: string | null } = { current: null };
  const bind = (event: string, handler: (raw: unknown) => Promise<void>) => {
    socket.on(event, safeAsyncHandler(socket, handler));
  };

  bind("room:join", (raw) => handleJoinEvent(io, socket, roomManager, raw, joinedRoomRef));
  bind("room:select_character", (raw) => handleSelectCharacterEvent(io, socket, roomManager, raw));
  bind("room:select_scenario", (raw) => handleSelectScenarioEvent(io, socket, roomManager, raw));
  bind("room:set_ready", (raw) => handleSetReadyEvent(io, socket, roomManager, raw));
  bind("room:start_match", (raw) => handleStartMatchEvent(io, socket, roomManager, raw));
  bind("room:command", (raw) => handleCommandEvent(io, socket, roomManager, raw));
  bind("room:request_sync", (raw) => handleRequestSyncEvent(socket, roomManager, raw));

  socket.on("disconnect", () => {
    void roomManager
      .handleDisconnect(socket.id)
      .then((result) => {
        if (result !== null) {
          const roomKey = toSocketRoomKey(result.roomCode);
          io.to(roomKey).emit("room:lobby_state", result.lobbyState);
          io.to(roomKey).emit("room:match_state", result.matchState);
        }
        return null;
      })
      .catch(() => {
        // Disconnect já concluído no transporte; silencia erros sem vazar stack trace.
      });
  });
}

export function attachMultiplayerHandlers(
  io: SocketIoServerLike,
  roomManager: RoomManager,
): () => void {
  const onConnection = (socket: SocketIoSocketLike): void => {
    registerSocketListeners(io, socket, roomManager);
  };
  io.on("connection", onConnection);
  return () => {
    io.off("connection", onConnection);
  };
}
