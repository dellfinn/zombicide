export {
  ALLOWED_SCENARIO_IDS,
  DEFAULT_CHARACTER_IDS,
  DEFAULT_RESERVES_BY_TYPE,
  ROOM_CODE_PATTERN,
  isPlainObject,
  normalizeRoomCode,
} from "./types.ts";
export type {
  LobbySeat,
  MatchDomainEvent,
  MultiplayerErrorCode,
  OperationResult,
  PublicMatchState,
  PublicSeatState,
  RoomCommandPayload,
  RoomCommandRejectedMessage,
  RoomJoinPayload,
  RoomLobbyStateMessage,
  RoomMatchStateMessage,
  RoomRequestSyncPayload,
  RoomSelectCharacterPayload,
  RoomSelectScenarioPayload,
  RoomSessionMessage,
  RoomSetReadyPayload,
  RoomStartMatchPayload,
  ScenarioId,
} from "./types.ts";

export { SessionManager } from "./sessionManager.ts";
export type {
  PlayerSession,
  RegisterSessionInput,
  RegisterSessionResult,
  SessionManagerOptions,
} from "./sessionManager.ts";

export {
  CommandDispatcher,
  buildMatchStateMessage,
  hashCommandPayload,
  toPublicMatchState,
} from "./commandDispatcher.ts";
export type {
  CommandDispatcherOptions,
  DispatchCommandInput,
  DispatchCommandOutput,
  ProcessedCommandEntry,
  RoomRuntimeState,
} from "./commandDispatcher.ts";

export { RoomManager, createDefaultEquipmentDeck } from "./roomManager.ts";
export type {
  DisconnectResult,
  JoinRoomResult,
  RoomManagerOptions,
  RoomStateBundle,
} from "./roomManager.ts";

export { attachMultiplayerHandlers, toSocketRoomKey } from "./socketBridge.ts";
export type {
  SocketIoEmitterLike,
  SocketIoServerLike,
  SocketIoSocketLike,
} from "./socketBridge.ts";
