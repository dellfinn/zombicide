import type { ItemInstance } from "../../../packages/engine/equipment/index.ts";
import type { InventoryState } from "../../../packages/engine/inventory/index.ts";
import type { MatchPhase } from "../../../packages/engine/turns/index.ts";

export const ROOM_CODE_PATTERN = /^[a-z0-9-]{3,32}$/i;

export const ALLOWED_SCENARIO_IDS = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
] as const;
export type ScenarioId = (typeof ALLOWED_SCENARIO_IDS)[number];

export const DEFAULT_CHARACTER_IDS = [
  "clovis",
  "nelly",
  "baldric",
  "ann",
  "samson",
  "silas",
] as const;

export const DEFAULT_RESERVES_BY_TYPE: Readonly<Record<string, number>> = {
  walker: 24,
  runner: 12,
  fatty: 8,
  abomination: 1,
};

// --- Client -> Server Contract ---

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

// --- Server -> Client Contract ---

export interface LobbySeat {
  readonly playerId: string;
  readonly playerName: string;
  readonly characterId: string | null;
  readonly ready: boolean;
  readonly connected: boolean;
  readonly isHost: boolean;
}

export interface RoomSessionMessage {
  readonly roomCode: string;
  readonly playerId: string;
  readonly sessionToken: string;
}

export interface RoomLobbyStateMessage {
  readonly roomCode: string;
  readonly hostPlayerId: string;
  readonly scenarioId: string;
  readonly started: boolean;
  readonly seats: readonly LobbySeat[];
  readonly availableCharacters: readonly string[];
}

export interface PublicSeatState {
  readonly playerId: string;
  readonly playerName: string;
  readonly characterId: string | null;
  readonly ready: boolean;
  readonly connected: boolean;
}

export interface PublicMatchState {
  readonly matchId: string;
  readonly roomCode: string;
  readonly scenarioId: string;
  readonly phase: MatchPhase;
  readonly round: number;
  readonly revision: number;
  readonly started: boolean;
  readonly activePlayerId: string;
  readonly turnOrder: readonly string[];
  readonly seats: Readonly<Record<string, PublicSeatState>>;
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly deckRemainingCount: number;
  readonly discardPile: readonly ItemInstance[];
  readonly initialCatalogSize: number;
  readonly reservesByType: Readonly<Record<string, number>>;
}

export type MatchDomainEvent =
  | {
      readonly type: "PLAYER_JOINED";
      readonly playerId: string;
      readonly reconnected: boolean;
    }
  | {
      readonly type: "PLAYER_DISCONNECTED";
      readonly playerId: string;
    }
  | {
      readonly type: "MATCH_STARTED";
      readonly round: number;
      readonly activePlayerId: string;
    }
  | {
      readonly type: "TURN_ENDED";
      readonly playerId: string;
      readonly nextActivePlayerId: string;
      readonly phase: MatchPhase;
      readonly round: number;
    }
  | {
      readonly type: "ENEMY_PHASE_COMPLETED";
      readonly playerId: string;
      readonly round: number;
    }
  | {
      readonly type: "ROUND_ADVANCED";
      readonly playerId: string;
      readonly round: number;
      readonly activePlayerId: string;
    }
  | {
      readonly type: "ITEM_SEARCHED";
      readonly playerId: string;
      readonly instanceId: string;
      readonly definitionId: string;
      readonly reshuffled: boolean;
    }
  | {
      readonly type: "ITEM_EQUIPPED";
      readonly playerId: string;
      readonly instanceId: string;
      readonly slot: "hands" | "armor";
    }
  | {
      readonly type: "ITEM_UNEQUIPPED";
      readonly playerId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "ITEM_DISCARDED";
      readonly playerId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "ITEM_TRADED";
      readonly playerId: string;
      readonly targetPlayerId: string;
      readonly sentIds: readonly string[];
      readonly receivedIds: readonly string[];
    }
  | {
      readonly type: "MATCH_FINISHED";
      readonly playerId: string;
      readonly outcome: "victory" | "defeat";
    };

export interface RoomMatchStateMessage {
  readonly roomCode: string;
  readonly revision: number;
  readonly state: PublicMatchState;
  readonly lastEvent?: MatchDomainEvent;
}

export type MultiplayerErrorCode =
  | "INVALID_PAYLOAD"
  | "INVALID_ROOM_CODE"
  | "ROOM_NOT_FOUND"
  | "NOT_IN_ROOM"
  | "ROOM_FULL"
  | "INVALID_SCENARIO"
  | "CHARACTER_UNAVAILABLE"
  | "NOT_HOST"
  | "NOT_ENOUGH_PLAYERS"
  | "NOT_ALL_READY"
  | "MATCH_ALREADY_STARTED"
  | "MATCH_NOT_STARTED"
  | "MATCH_ALREADY_ENDED"
  | "INVALID_PHASE"
  | "OUT_OF_TURN"
  | "STALE_REVISION"
  | "COMMAND_ID_CONFLICT"
  | "INVALID_COMMAND"
  | "INVENTORY_ERROR"
  | "INSUFFICIENT_CARDS"
  | "INTERNAL_ERROR";

export interface RoomCommandRejectedMessage {
  readonly commandId?: string;
  readonly code: MultiplayerErrorCode;
  readonly message: string;
  readonly currentRevision?: number;
}

export type OperationResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RoomCommandRejectedMessage };

export function normalizeRoomCode(roomCode: string): string | null {
  const trimmed = roomCode.trim().toLowerCase();
  if (!ROOM_CODE_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
