export interface PlayerSession {
  readonly roomCode: string;
  readonly playerId: string;
  readonly sessionToken: string;
  playerName: string;
  socketId: string | null;
  connected: boolean;
  lastSeenAt: number;
}

export interface SessionManagerOptions {
  readonly now?: () => number;
  readonly idleTtlMs?: number;
  readonly sessionSecret?: string;
  readonly idGenerator?: () => string;
  readonly tokenGenerator?: (roomCode: string, playerId: string) => string;
}

export interface RegisterSessionInput {
  readonly roomCode: string;
  readonly playerName: string;
  readonly socketId: string;
  readonly sessionToken?: string;
}

export interface RegisterSessionResult {
  readonly session: PlayerSession;
  readonly reconnected: boolean;
}
