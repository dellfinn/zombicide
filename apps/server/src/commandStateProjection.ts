import { createHash } from "node:crypto";
import type { TurnMatchState } from "../../../packages/engine/turns/index.ts";
import type { RoomRuntimeState } from "./commandDispatcher.ts";
import type { PublicMatchState, PublicSeatState, RoomMatchStateMessage } from "./types.ts";

function canonicalizeValue(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeValue(item)).join(",")}]`;
  }
  const entries = Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const pairs = entries.map(([key, val]) => `${JSON.stringify(key)}:${canonicalizeValue(val)}`);
  return `{${pairs.join(",")}}`;
}

export function hashCommandPayload(payload: Record<string, unknown>): string {
  return createHash("sha256").update(canonicalizeValue(payload)).digest("hex");
}

export function toPublicMatchState(
  match: TurnMatchState,
  reservesByType: Readonly<Record<string, number>>,
): PublicMatchState {
  const seats: Record<string, PublicSeatState> = {};
  for (const [playerId, seat] of Object.entries(match.seats)) {
    seats[playerId] = {
      playerId: seat.sessionId,
      playerName: seat.displayName,
      characterId: seat.characterId ?? null,
      ready: seat.ready,
      connected: seat.connected,
    };
  }

  return {
    matchId: match.matchId,
    roomCode: match.roomCode,
    scenarioId: match.scenarioId,
    phase: match.phase,
    round: match.round,
    revision: match.revision,
    started: match.started,
    activePlayerId: match.activeSessionId,
    turnOrder: [...match.turnOrder],
    seats,
    inventories: structuredClone(match.inventories),
    deckRemainingCount: match.deck.drawPile.length,
    discardPile: structuredClone(match.deck.discardPile),
    initialCatalogSize: match.initialCatalogSize,
    reservesByType: { ...reservesByType },
  };
}

export function buildMatchStateMessage(room: RoomRuntimeState): RoomMatchStateMessage {
  return {
    roomCode: room.roomCode,
    revision: room.match.revision,
    state: toPublicMatchState(room.match, room.reservesByType),
    ...(room.lastEvent !== undefined ? { lastEvent: room.lastEvent } : {}),
  };
}
