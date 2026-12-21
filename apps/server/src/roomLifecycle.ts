import { randomUUID } from "node:crypto";
import {
  createEquipmentDeck,
  type EquipmentDeck,
  type ItemDefinition,
} from "../../../packages/engine/equipment/index.ts";
import {
  createTrackedSeededRandom,
  type PersistedMatchSnapshot,
} from "../../../packages/engine/persistence/index.ts";
import { createTurnMatch } from "../../../packages/engine/turns/index.ts";
import {
  buildMatchStateMessage,
  type ProcessedCommandEntry,
  type RoomRuntimeState,
} from "./commandDispatcher.ts";
import type { SessionManager } from "./sessionManager.ts";
import {
  DEFAULT_RESERVES_BY_TYPE,
  type LobbySeat,
  type RoomLobbyStateMessage,
  type RoomMatchStateMessage,
  type RoomSessionMessage,
} from "./types.ts";

export interface JoinRoomResult {
  readonly session: RoomSessionMessage;
  readonly lobbyState: RoomLobbyStateMessage;
  readonly matchState: RoomMatchStateMessage;
  readonly reconnected: boolean;
}

export interface RoomStateBundle {
  readonly roomCode: string;
  readonly lobbyState: RoomLobbyStateMessage;
  readonly matchState: RoomMatchStateMessage;
}

import type { MatchPersistenceStore } from "../persistence.ts";
import type { CommandDispatcher } from "./commandDispatcher.ts";
import type { SessionManagerOptions } from "./sessionManager.ts";

export interface RoomManagerOptions {
  readonly store?: MatchPersistenceStore;
  readonly sessionManager?: SessionManager;
  readonly sessionOptions?: SessionManagerOptions;
  readonly dispatcher?: CommandDispatcher;
  readonly availableCharacters?: readonly string[];
  readonly defaultScenarioId?: string;
  readonly deckFactory?: () => EquipmentDeck;
  readonly seedFactory?: (roomCode: string) => number;
  readonly now?: () => number;
  readonly idleTtlMs?: number;
  readonly requireAllReady?: boolean;
}

export interface DisconnectResult {
  readonly roomCode: string;
  readonly playerId: string;
  readonly lobbyState: RoomLobbyStateMessage;
  readonly matchState: RoomMatchStateMessage;
}

const DEFAULT_EQUIPMENT_CATALOG: readonly ItemDefinition[] = [
  { id: "foice", name: "Foice", category: "weapon", handsRequired: 1 },
  { id: "lanterna", name: "Lanterna", category: "utility", handsRequired: 1 },
  { id: "virote", name: "Virote", category: "weapon", handsRequired: 1 },
  { id: "elixir", name: "Elixir", category: "consumable", handsRequired: 1 },
  {
    id: "broquel",
    name: "Broquel",
    category: "armor",
    handsRequired: 1,
    equippableInArmorSlot: true,
  },
  { id: "sino", name: "Sino", category: "utility", handsRequired: 1 },
];

export function createDefaultEquipmentDeck(): EquipmentDeck {
  return createEquipmentDeck(
    DEFAULT_EQUIPMENT_CATALOG.map((definition) => ({ definition, copies: 4 })),
  );
}

export function defaultSeedFromRoomCode(roomCode: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < roomCode.length; i++) {
    hash ^= roomCode.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0 || 1;
}

export function buildLobbyState(
  room: RoomRuntimeState,
  characterCatalog: readonly string[],
): RoomLobbyStateMessage {
  const picked = new Set<string>();
  const seats: LobbySeat[] = room.match.turnOrder
    .map((playerId) => room.match.seats[playerId])
    .filter((seat): seat is NonNullable<typeof seat> => seat !== undefined)
    .map((seat) => {
      if (seat.characterId !== undefined && seat.characterId !== "") {
        picked.add(seat.characterId);
      }
      return {
        playerId: seat.sessionId,
        playerName: seat.displayName,
        characterId: seat.characterId ?? null,
        ready: seat.ready,
        connected: seat.connected,
        isHost: seat.sessionId === room.hostPlayerId,
      };
    });

  return {
    roomCode: room.roomCode,
    hostPlayerId: room.hostPlayerId,
    scenarioId: room.match.scenarioId,
    started: room.match.started,
    seats,
    availableCharacters: characterCatalog.filter((id) => !picked.has(id)),
  };
}

export function buildRoomBundle(
  room: RoomRuntimeState,
  characterCatalog: readonly string[],
): RoomStateBundle {
  return {
    roomCode: room.roomCode,
    lobbyState: buildLobbyState(room, characterCatalog),
    matchState: buildMatchStateMessage(room),
  };
}

export function createFreshRoomState(
  roomCode: string,
  defaultScenarioId: string,
  seed: number,
  deck: EquipmentDeck,
  now: number,
): RoomRuntimeState {
  return {
    roomCode,
    hostPlayerId: "",
    match: createTurnMatch({
      matchId: `match_${randomUUID()}`,
      roomCode,
      scenarioId: defaultScenarioId,
      deck,
    }),
    reservesByType: { ...DEFAULT_RESERVES_BY_TYPE },
    rng: createTrackedSeededRandom(seed),
    processedCommandIds: [],
    commandLog: new Map(),
    lastActivityAt: now,
  };
}

export function restoreRoomFromSnapshot(
  roomCode: string,
  persisted: PersistedMatchSnapshot | null,
  sessions: SessionManager,
  now: number,
): RoomRuntimeState | null {
  if (!persisted) return null;

  const commandLog = new Map<string, ProcessedCommandEntry>();
  for (const commandId of persisted.processedCommandIds) {
    commandLog.set(commandId, { payloadHash: null, revision: persisted.match.revision });
  }

  const normalizedSeats = { ...persisted.match.seats };
  for (const [seatId, seat] of Object.entries(normalizedSeats)) {
    normalizedSeats[seatId] = { ...seat, connected: false };
    sessions.restoreSession({
      roomCode,
      playerId: seat.sessionId,
      playerName: seat.displayName,
      connected: false,
    });
  }

  return {
    roomCode,
    hostPlayerId: persisted.match.turnOrder[0] ?? "",
    match: { ...persisted.match, seats: normalizedSeats },
    reservesByType: { ...persisted.reservesByType },
    rng: createTrackedSeededRandom(persisted.rng.seed, persisted.rng.callsConsumed),
    processedCommandIds: [...persisted.processedCommandIds],
    commandLog,
    lastActivityAt: now,
  };
}
