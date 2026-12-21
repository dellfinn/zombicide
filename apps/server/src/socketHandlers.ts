import type { RoomManager } from "./roomManager.ts";
import type { SocketIoServerLike, SocketIoSocketLike } from "./socketBridge.ts";
import { isPlainObject, type RoomCommandRejectedMessage } from "./types.ts";

export function toSocketRoomKey(roomCode: string): string {
  return `mp:${roomCode}`;
}

export function emitRejected(socket: SocketIoSocketLike, error: RoomCommandRejectedMessage): void {
  socket.emit("room:command_rejected", error);
}

export function emitInvalidPayload(
  socket: SocketIoSocketLike,
  message: string,
  commandId?: string,
): void {
  emitRejected(socket, {
    ...(commandId !== undefined ? { commandId } : {}),
    code: "INVALID_PAYLOAD",
    message,
  });
}

export function safeAsyncHandler(
  socket: SocketIoSocketLike,
  handler: (raw: unknown) => Promise<void>,
): (...args: unknown[]) => void {
  return (raw: unknown) => {
    void handler(raw).catch(() => {
      emitRejected(socket, {
        code: "INTERNAL_ERROR",
        message: "Erro interno ao processar a solicitação.",
      });
    });
  };
}

export async function handleJoinEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
  joinedRoomRef: { current: string | null },
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:join inválido.");
    return;
  }
  const { roomCode, playerName, sessionToken } = raw;
  if (typeof roomCode !== "string" || typeof playerName !== "string") {
    emitInvalidPayload(socket, 'room:join exige "roomCode" e "playerName" como strings.');
    return;
  }
  if (sessionToken !== undefined && typeof sessionToken !== "string") {
    emitInvalidPayload(socket, '"sessionToken" deve ser uma string quando informado.');
    return;
  }

  const result = await roomManager.joinRoom({
    roomCode,
    playerName,
    socketId: socket.id,
    sessionToken,
  });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }

  const targetRoomKey = toSocketRoomKey(result.value.session.roomCode);
  if (joinedRoomRef.current !== null && joinedRoomRef.current !== targetRoomKey) {
    await socket.leave(joinedRoomRef.current);
  }
  await socket.join(targetRoomKey);
  joinedRoomRef.current = targetRoomKey;

  socket.emit("room:session", result.value.session);
  io.to(targetRoomKey).emit("room:lobby_state", result.value.lobbyState);
  io.to(targetRoomKey).emit("room:match_state", result.value.matchState);
}

export async function handleSelectCharacterEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:select_character inválido.");
    return;
  }
  const { roomCode, characterId } = raw;
  if (typeof roomCode !== "string" || typeof characterId !== "string") {
    emitInvalidPayload(
      socket,
      'room:select_character exige "roomCode" e "characterId" como strings.',
    );
    return;
  }
  const result = await roomManager.selectCharacter({ roomCode, socketId: socket.id, characterId });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  const roomKey = toSocketRoomKey(result.value.roomCode);
  io.to(roomKey).emit("room:lobby_state", result.value.lobbyState);
  io.to(roomKey).emit("room:match_state", result.value.matchState);
}

export async function handleSelectScenarioEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:select_scenario inválido.");
    return;
  }
  const { roomCode, scenarioId } = raw;
  if (typeof roomCode !== "string" || typeof scenarioId !== "string") {
    emitInvalidPayload(
      socket,
      'room:select_scenario exige "roomCode" e "scenarioId" como strings.',
    );
    return;
  }
  const result = await roomManager.selectScenario({ roomCode, socketId: socket.id, scenarioId });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  const roomKey = toSocketRoomKey(result.value.roomCode);
  io.to(roomKey).emit("room:lobby_state", result.value.lobbyState);
  io.to(roomKey).emit("room:match_state", result.value.matchState);
}

export async function handleSetReadyEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:set_ready inválido.");
    return;
  }
  const { roomCode, ready } = raw;
  if (typeof roomCode !== "string" || typeof ready !== "boolean") {
    emitInvalidPayload(socket, 'room:set_ready exige "roomCode" (string) e "ready" (boolean).');
    return;
  }
  const result = await roomManager.setReady({ roomCode, socketId: socket.id, ready });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  const roomKey = toSocketRoomKey(result.value.roomCode);
  io.to(roomKey).emit("room:lobby_state", result.value.lobbyState);
  io.to(roomKey).emit("room:match_state", result.value.matchState);
}

export async function handleStartMatchEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:start_match inválido.");
    return;
  }
  const { roomCode } = raw;
  if (typeof roomCode !== "string") {
    emitInvalidPayload(socket, 'room:start_match exige "roomCode" como string.');
    return;
  }
  const result = await roomManager.startMatch({ roomCode, socketId: socket.id });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  const roomKey = toSocketRoomKey(result.value.roomCode);
  io.to(roomKey).emit("room:lobby_state", result.value.lobbyState);
  io.to(roomKey).emit("room:match_state", result.value.matchState);
}

export async function handleCommandEvent(
  io: SocketIoServerLike,
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:command inválido.");
    return;
  }
  const { roomCode, commandId, expectedRevision, payload } = raw;
  const safeCommandId = typeof commandId === "string" ? commandId : undefined;
  if (
    typeof roomCode !== "string" ||
    typeof commandId !== "string" ||
    typeof expectedRevision !== "number" ||
    !isPlainObject(payload)
  ) {
    emitInvalidPayload(
      socket,
      'room:command exige "roomCode", "commandId", "expectedRevision" (número) e "payload" (objeto).',
      safeCommandId,
    );
    return;
  }
  const result = await roomManager.executeCommand({
    roomCode,
    socketId: socket.id,
    commandId,
    expectedRevision,
    payload,
  });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  if (result.value.idempotentReplay) {
    socket.emit("room:match_state", result.value.matchState);
  } else {
    io.to(toSocketRoomKey(result.value.roomCode)).emit("room:match_state", result.value.matchState);
  }
}

export async function handleRequestSyncEvent(
  socket: SocketIoSocketLike,
  roomManager: RoomManager,
  raw: unknown,
): Promise<void> {
  if (!isPlainObject(raw)) {
    emitInvalidPayload(socket, "Payload de room:request_sync inválido.");
    return;
  }
  const { roomCode } = raw;
  if (typeof roomCode !== "string") {
    emitInvalidPayload(socket, 'room:request_sync exige "roomCode" como string.');
    return;
  }
  const result = await roomManager.requestSync({ roomCode, socketId: socket.id });
  if (!result.ok) {
    emitRejected(socket, result.error);
    return;
  }
  socket.emit("room:lobby_state", result.value.lobbyState);
  socket.emit("room:match_state", result.value.matchState);
}
