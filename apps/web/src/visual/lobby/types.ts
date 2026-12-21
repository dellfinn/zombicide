export interface LobbySeat {
  readonly playerId: string;
  readonly playerName: string;
  readonly characterId: string | null;
  readonly ready: boolean;
  readonly connected: boolean;
}

export interface RoomJoinPayload {
  readonly roomCode: string;
  readonly playerName: string;
  readonly sessionToken?: string;
}

export interface RoomSelectCharacterPayload {
  readonly roomCode: string;
  readonly characterId: string;
}

export interface RoomSelectScenarioPayload {
  readonly roomCode: string;
  readonly scenarioId: string;
}

export interface RoomSetReadyPayload {
  readonly roomCode: string;
  readonly ready: boolean;
}

export interface RoomStartMatchPayload {
  readonly roomCode: string;
}

export interface RoomCommandPayload {
  readonly roomCode: string;
  readonly commandId: string;
  readonly expectedRevision: number;
  readonly payload: Record<string, unknown>;
}

export interface RoomRequestSyncPayload {
  readonly roomCode: string;
}

export interface RoomSessionEvent {
  readonly roomCode: string;
  readonly playerId: string;
  readonly sessionToken: string;
}

export interface RoomLobbyStateEvent {
  readonly roomCode: string;
  readonly hostPlayerId: string;
  readonly scenarioId: string;
  readonly started: boolean;
  readonly seats: readonly LobbySeat[];
  readonly availableCharacters: readonly string[];
}

export interface RoomMatchStateEvent {
  readonly roomCode: string;
  readonly revision: number;
  readonly state: unknown;
  readonly lastEvent?: unknown;
}

export interface RoomCommandRejectedEvent {
  readonly commandId?: string;
  readonly code: string;
  readonly message: string;
  readonly currentRevision?: number;
}

export interface ClientToServerEventMap {
  "room:join": RoomJoinPayload;
  "room:select_character": RoomSelectCharacterPayload;
  "room:select_scenario": RoomSelectScenarioPayload;
  "room:set_ready": RoomSetReadyPayload;
  "room:start_match": RoomStartMatchPayload;
  "room:command": RoomCommandPayload;
  "room:request_sync": RoomRequestSyncPayload;
}

export interface ServerToClientEventMap {
  "room:session": RoomSessionEvent;
  "room:lobby_state": RoomLobbyStateEvent;
  "room:match_state": RoomMatchStateEvent;
  "room:command_rejected": RoomCommandRejectedEvent;
}

export type SocketEventListener = (...args: readonly unknown[]) => void;

export interface SocketLike {
  readonly connected: boolean;
  emit(event: string, payload?: unknown): unknown;
  on(event: string, listener: SocketEventListener): unknown;
  off(event: string, listener: SocketEventListener): unknown;
  connect?: () => unknown;
  disconnect?: () => unknown;
  readonly io?: {
    on(event: string, listener: SocketEventListener): unknown;
    off(event: string, listener: SocketEventListener): unknown;
  };
}

export interface SessionStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type ConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export interface RoomClientSnapshot {
  readonly status: ConnectionStatus;
  readonly roomCode: string | null;
  readonly playerName: string | null;
  readonly playerId: string | null;
  readonly sessionToken: string | null;
  readonly lobby: RoomLobbyStateEvent | null;
  readonly match: RoomMatchStateEvent | null;
  readonly revision: number;
  readonly lastRejected: RoomCommandRejectedEvent | null;
  readonly reconnectAttempt: number;
  readonly isSyncing: boolean;
  readonly startRequested: boolean;
}

export interface JoinRoomInput {
  readonly roomCode: string;
  readonly playerName: string;
  readonly sessionToken?: string;
}

export interface SendCommandOptions {
  readonly commandId?: string;
  readonly expectedRevision?: number;
}

export interface LeaveRoomOptions {
  readonly clearSession?: boolean;
}

export interface RoomClientAdapter {
  getSnapshot(): RoomClientSnapshot;
  subscribe(listener: (snapshot: RoomClientSnapshot) => void): () => void;
  join(input: JoinRoomInput): RoomJoinPayload;
  selectCharacter(characterId: string): void;
  selectScenario(scenarioId: string): void;
  setReady(ready: boolean): void;
  startMatch(): boolean;
  sendCommand(payload: Record<string, unknown>, options?: SendCommandOptions): RoomCommandPayload;
  requestSync(): void;
  clearRejection(): void;
  leave(options?: LeaveRoomOptions): void;
  dispose(): void;
}

export interface CreateRoomClientAdapterOptions {
  readonly socket?: SocketLike;
  readonly socketFactory?: () => SocketLike;
  readonly url?: string;
  readonly storage?: SessionStorageAdapter;
  readonly commandIdPrefix?: string;
  readonly now?: () => number;
}

export interface RoomCodeValidationResult {
  readonly valid: boolean;
  readonly normalized: string;
  readonly error?: string;
}

export interface CharacterOption {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
}

export interface ScenarioOption {
  readonly id: string;
  readonly index: number;
  readonly name: string;
  readonly tileCount: number;
  readonly summary: string;
}

export type StartMatchBlockReason =
  | "no_lobby"
  | "already_started"
  | "starting_in_progress"
  | "not_host"
  | "insufficient_players"
  | "missing_character"
  | "duplicate_character"
  | "players_not_ready";

export interface StartMatchEligibility {
  readonly canStart: boolean;
  readonly reasons: readonly StartMatchBlockReason[];
  readonly primaryMessage: string | null;
}

export interface StartMatchEligibilityOptions {
  readonly minPlayers?: number;
  readonly starting?: boolean;
}

export interface ReconnectBannerProps {
  readonly status: ConnectionStatus;
  readonly roomCode: string | null;
  readonly reconnectAttempt?: number;
  readonly isSyncing?: boolean;
  readonly lastRejected?: RoomCommandRejectedEvent | null;
  readonly onRequestSync?: () => void;
  readonly onDismissRejection?: () => void;
  readonly className?: string;
}

export interface LobbyViewProps {
  readonly snapshot: RoomClientSnapshot;
  readonly onJoin: (input: JoinRoomInput) => void;
  readonly onSelectCharacter: (characterId: string) => void;
  readonly onSelectScenario: (scenarioId: string) => void;
  readonly onSetReady: (ready: boolean) => void;
  readonly onStartMatch: () => void;
  readonly onLeave?: () => void;
  readonly onRequestSync?: () => void;
  readonly onDismissRejection?: () => void;
  readonly onPlayOffline?: () => void;
  readonly initialRoomCode?: string | null;
  readonly initialPlayerName?: string;
  readonly shareBaseUrl?: string;
  readonly characters?: readonly CharacterOption[];
  readonly scenarios?: readonly ScenarioOption[];
  readonly minPlayers?: number;
  readonly className?: string;
}
