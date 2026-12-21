import {
  PERSISTENCE_SCHEMA_VERSION,
  type PersistedMatchSnapshot,
  type TrackedRandom,
} from "../../../packages/engine/persistence/index.ts";
import type { TurnMatchState } from "../../../packages/engine/turns/index.ts";
import { InMemoryMatchStore, type MatchPersistenceStore } from "../persistence.ts";
import {
  handleDiscardCommand,
  handleEquipCommand,
  handleSearchCommand,
  handleUnequipCommand,
} from "./commandInventoryHandlers.ts";
import { handleTradeCommand } from "./commandTradeHandler.ts";
import { buildMatchStateMessage, hashCommandPayload } from "./commandStateProjection.ts";
import {
  handleAdvanceRoundCommand,
  handleCompleteEnemyPhaseCommand,
  handleEndTurnCommand,
  handleFinishMatchCommand,
  rejectCommand,
  type CommandTransitionResult,
} from "./commandTurnHandlers.ts";
import {
  isPlainObject,
  type MatchDomainEvent,
  type OperationResult,
  type RoomMatchStateMessage,
} from "./types.ts";

export {
  buildMatchStateMessage,
  hashCommandPayload,
  toPublicMatchState,
} from "./commandStateProjection.ts";

export interface ProcessedCommandEntry {
  readonly payloadHash: string | null;
  readonly revision: number;
  readonly lastEvent?: MatchDomainEvent;
}

export interface RoomRuntimeState {
  readonly roomCode: string;
  hostPlayerId: string;
  match: TurnMatchState;
  reservesByType: Record<string, number>;
  rng: TrackedRandom;
  processedCommandIds: string[];
  commandLog: Map<string, ProcessedCommandEntry>;
  lastEvent?: MatchDomainEvent;
  lastActivityAt: number;
}

export interface DispatchCommandInput {
  readonly playerId: string;
  readonly commandId: string;
  readonly expectedRevision: number;
  readonly payload: Record<string, unknown>;
}

export interface DispatchCommandOutput {
  readonly matchState: RoomMatchStateMessage;
  readonly idempotentReplay: boolean;
}

export interface CommandDispatcherOptions {
  readonly store?: MatchPersistenceStore;
  readonly now?: () => number;
}

function executeCommandTransition(
  room: RoomRuntimeState,
  commandType: string,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  switch (commandType) {
    case "end_turn":
    case "end":
      return handleEndTurnCommand(room, playerId, commandId);
    case "complete_enemy_phase":
      return handleCompleteEnemyPhaseCommand(room, playerId, commandId);
    case "advance_round":
      return handleAdvanceRoundCommand(room, playerId, commandId);
    case "search":
    case "draw":
      return handleSearchCommand(room, playerId, commandId, payload);
    case "equip":
      return handleEquipCommand(room, playerId, commandId, payload);
    case "unequip":
      return handleUnequipCommand(room, playerId, commandId, payload);
    case "discard":
      return handleDiscardCommand(room, playerId, commandId, payload);
    case "trade":
      return handleTradeCommand(room, playerId, commandId, payload);
    case "finish_match":
      return handleFinishMatchCommand(room, playerId, commandId, payload);
    default:
      return rejectCommand("INVALID_COMMAND", `Tipo de comando não suportado: "${commandType}".`, {
        commandId,
        currentRevision: room.match.revision,
      });
  }
}

function validateDispatchPreconditions(
  room: RoomRuntimeState,
  input: DispatchCommandInput,
): OperationResult<string> {
  const { commandId, expectedRevision, payload } = input;
  if (typeof commandId !== "string" || commandId.trim().length === 0 || commandId.length > 128) {
    return rejectCommand("INVALID_COMMAND", "commandId inválido.", {
      currentRevision: room.match.revision,
    });
  }
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0) {
    return rejectCommand("INVALID_COMMAND", "expectedRevision deve ser um inteiro não negativo.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  if (!isPlainObject(payload)) {
    return rejectCommand("INVALID_COMMAND", "Payload do comando deve ser um objeto.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return { ok: true, value: hashCommandPayload(payload) };
}

function validateMatchStateForCommand(
  room: RoomRuntimeState,
  commandId: string,
  expectedRevision: number,
  payload: Record<string, unknown>,
): OperationResult<string> {
  if (expectedRevision !== room.match.revision) {
    return rejectCommand(
      "STALE_REVISION",
      `Revisão obsoleta: esperado ${expectedRevision}, atual ${room.match.revision}.`,
      { commandId, currentRevision: room.match.revision },
    );
  }
  if (!room.match.started) {
    return rejectCommand("MATCH_NOT_STARTED", "A partida ainda não foi iniciada.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  if (room.match.phase === "ended") {
    return rejectCommand("MATCH_ALREADY_ENDED", "A partida já foi encerrada.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  const commandType = payload.type;
  if (typeof commandType !== "string" || commandType.trim().length === 0) {
    return rejectCommand("INVALID_COMMAND", 'Campo "type" obrigatório no payload do comando.', {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return { ok: true, value: commandType };
}

function checkIdempotency(
  room: RoomRuntimeState,
  commandId: string,
  payloadHash: string,
): OperationResult<DispatchCommandOutput> | null {
  const previous = room.commandLog.get(commandId);
  if (!previous) return null;
  if (previous.payloadHash !== null && previous.payloadHash === payloadHash) {
    return {
      ok: true,
      value: { matchState: buildMatchStateMessage(room), idempotentReplay: true },
    };
  }
  return rejectCommand(
    "COMMAND_ID_CONFLICT",
    `O commandId "${commandId}" já foi utilizado com um payload diferente.`,
    { commandId, currentRevision: room.match.revision },
  );
}

export class CommandDispatcher {
  private readonly store: MatchPersistenceStore;
  private readonly now: () => number;

  constructor(options: CommandDispatcherOptions = {}) {
    this.store = options.store ?? new InMemoryMatchStore();
    this.now = options.now ?? (() => Date.now());
  }

  get persistenceStore(): MatchPersistenceStore {
    return this.store;
  }

  async saveSnapshot(room: RoomRuntimeState): Promise<void> {
    const snapshot: PersistedMatchSnapshot = {
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: new Date(this.now()).toISOString(),
      match: room.match,
      reservesByType: { ...room.reservesByType },
      rng: room.rng.checkpoint(),
      processedCommandIds: [...room.processedCommandIds],
    };
    await this.store.save(snapshot);
  }

  loadSnapshot(roomCode: string): Promise<PersistedMatchSnapshot | null> {
    return this.store.load(roomCode);
  }

  async dispatch(
    room: RoomRuntimeState,
    input: DispatchCommandInput,
  ): Promise<OperationResult<DispatchCommandOutput>> {
    const precheck = validateDispatchPreconditions(room, input);
    if (!precheck.ok) return precheck;
    const replayOrConflict = checkIdempotency(room, input.commandId, precheck.value);
    if (replayOrConflict) return replayOrConflict;

    const stateCheck = validateMatchStateForCommand(
      room,
      input.commandId,
      input.expectedRevision,
      input.payload,
    );
    if (!stateCheck.ok) return stateCheck;

    const transition = executeCommandTransition(
      room,
      stateCheck.value,
      input.playerId,
      input.commandId,
      input.payload,
    );
    if (!transition.ok) return transition;

    room.match = transition.value.nextMatch;
    room.lastEvent = transition.value.event;
    room.lastActivityAt = this.now();
    room.processedCommandIds.push(input.commandId);
    room.commandLog.set(input.commandId, {
      payloadHash: precheck.value,
      revision: transition.value.nextMatch.revision,
      lastEvent: transition.value.event,
    });

    await this.saveSnapshot(room);
    return {
      ok: true,
      value: { matchState: buildMatchStateMessage(room), idempotentReplay: false },
    };
  }
}
