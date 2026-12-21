import type { EquipmentDeck } from "../equipment/types.ts";
import type { InventoryState } from "../inventory/types.ts";

export type MatchPhase = "lobby" | "player_turn" | "enemy_turn" | "round_end" | "ended";

export interface SessionSeat {
  readonly sessionId: string;
  readonly displayName: string;
  readonly characterId?: string;
  readonly ready: boolean;
  readonly connected: boolean;
}

export interface TurnMatchState {
  readonly matchId: string;
  readonly roomCode: string;
  readonly scenarioId: string;
  readonly phase: MatchPhase;
  readonly round: number;
  readonly revision: number;
  readonly started: boolean;
  readonly activeSessionId: string;
  readonly turnOrder: readonly string[];
  readonly seats: Readonly<Record<string, SessionSeat>>;
  readonly deck: EquipmentDeck;
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly initialCatalogSize: number;
}

export type TurnErrorCode =
  | "MATCH_ALREADY_STARTED"
  | "MATCH_NOT_STARTED"
  | "MATCH_ALREADY_ENDED"
  | "INVALID_PHASE"
  | "ROOM_FULL"
  | "NOT_ENOUGH_PLAYERS"
  | "NOT_ALL_READY"
  | "OUT_OF_TURN"
  | "INSUFFICIENT_CARDS";

export interface TurnTransitionResult {
  readonly ok: boolean;
  readonly state: TurnMatchState;
  readonly errorCode?: TurnErrorCode;
  readonly errorMessage?: string;
}
