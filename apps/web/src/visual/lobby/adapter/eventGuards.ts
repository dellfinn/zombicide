import type {
  RoomCommandRejectedEvent,
  RoomJoinPayload,
  RoomLobbyStateEvent,
  RoomMatchStateEvent,
  RoomSessionEvent,
  SocketLike,
} from "../types";

export function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isRoomSessionEvent(value: unknown): value is RoomSessionEvent {
  return (
    isObjectRecord(value) &&
    typeof value.roomCode === "string" &&
    typeof value.playerId === "string" &&
    typeof value.sessionToken === "string"
  );
}

export function isRoomLobbyStateEvent(value: unknown): value is RoomLobbyStateEvent {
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

export function isRoomMatchStateEvent(value: unknown): value is RoomMatchStateEvent {
  return (
    isObjectRecord(value) &&
    typeof value.roomCode === "string" &&
    typeof value.revision === "number" &&
    "state" in value
  );
}

export function isRoomCommandRejectedEvent(value: unknown): value is RoomCommandRejectedEvent {
  return (
    isObjectRecord(value) && typeof value.code === "string" && typeof value.message === "string"
  );
}

export function emitJoinPayload(targetSocket: SocketLike, payload: RoomJoinPayload): void {
  targetSocket.emit("room:join", payload);
}
