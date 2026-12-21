export { LobbyView } from "./LobbyView";
export { ReconnectBanner } from "./ReconnectBanner";
export { createRoomClientAdapter } from "./roomClientAdapter";
export { useLobbyRoom } from "./useLobbyRoom";
export type { UseLobbyRoomResult } from "./useLobbyRoom";

export {
  ROOM_CODE_MAX_LENGTH,
  ROOM_CODE_MIN_LENGTH,
  ROOM_CODE_QUERY_PARAM,
  buildShareableRoomUrl,
  generateRoomCode,
  normalizeRoomCode,
  parseRoomCodeFromSearch,
  validateRoomCode,
} from "./roomCode";

export {
  DEFAULT_CHARACTERS,
  DEFAULT_SCENARIOS,
  evaluateStartMatchEligibility,
  getCharacterOwnerSeat,
  isCharacterTakenByOther,
  resolveCharacterOptions,
} from "./lobbyRules";

export {
  clearStoredSessionToken,
  createBrowserSessionStorage,
  createMemorySessionStorage,
  getSessionTokenStorageKey,
  readStoredSessionToken,
  writeStoredSessionToken,
} from "./sessionStorage";

export { createFakeSocket, createFixtureLobbyState, createFixtureSeats } from "./fixtures";
export type { FakeSocket, FakeSocketRecord } from "./fixtures";

export type {
  CharacterOption,
  ClientToServerEventMap,
  ConnectionStatus,
  CreateRoomClientAdapterOptions,
  JoinRoomInput,
  LeaveRoomOptions,
  LobbySeat,
  LobbyViewProps,
  ReconnectBannerProps,
  RoomClientAdapter,
  RoomClientSnapshot,
  RoomCodeValidationResult,
  RoomCommandPayload,
  RoomCommandRejectedEvent,
  RoomJoinPayload,
  RoomLobbyStateEvent,
  RoomMatchStateEvent,
  RoomRequestSyncPayload,
  RoomSelectCharacterPayload,
  RoomSelectScenarioPayload,
  RoomSessionEvent,
  RoomSetReadyPayload,
  RoomStartMatchPayload,
  ScenarioOption,
  SendCommandOptions,
  ServerToClientEventMap,
  SessionStorageAdapter,
  SocketEventListener,
  SocketLike,
  StartMatchBlockReason,
  StartMatchEligibility,
  StartMatchEligibilityOptions,
} from "./types";
