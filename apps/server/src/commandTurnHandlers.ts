import {
  advanceToNextRound,
  completeEnemyPhase,
  endPlayerTurn,
  finishMatch,
  type TurnMatchState,
} from "../../../packages/engine/turns/index.ts";
import type { RoomRuntimeState } from "./commandDispatcher.ts";
import type {
  MatchDomainEvent,
  MultiplayerErrorCode,
  OperationResult,
  RoomCommandRejectedMessage,
} from "./types.ts";

export interface CommandTransitionResult {
  readonly nextMatch: TurnMatchState;
  readonly event: MatchDomainEvent;
}

export function rejectCommand(
  code: MultiplayerErrorCode,
  message: string,
  options: { readonly commandId?: string; readonly currentRevision?: number } = {},
): OperationResult<never> {
  const error: RoomCommandRejectedMessage = {
    code,
    message,
    ...(options.commandId !== undefined ? { commandId: options.commandId } : {}),
    ...(options.currentRevision !== undefined ? { currentRevision: options.currentRevision } : {}),
  };
  return { ok: false, error };
}

export function handleEndTurnCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
): OperationResult<CommandTransitionResult> {
  const transition = endPlayerTurn(room.match, playerId);
  if (!transition.ok) {
    return rejectCommand(
      transition.errorCode ?? "OUT_OF_TURN",
      transition.errorMessage ?? "Não foi possível encerrar o turno.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  const nextMatch = transition.state;
  return {
    ok: true,
    value: {
      nextMatch,
      event: {
        type: "TURN_ENDED",
        playerId,
        nextActivePlayerId: nextMatch.activeSessionId,
        phase: nextMatch.phase,
        round: nextMatch.round,
      },
    },
  };
}

export function handleCompleteEnemyPhaseCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
): OperationResult<CommandTransitionResult> {
  if (playerId !== room.hostPlayerId && room.match.seats[playerId] === undefined) {
    return rejectCommand("NOT_IN_ROOM", "Jogador não pertence à sala.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  const transition = completeEnemyPhase(room.match);
  if (!transition.ok) {
    return rejectCommand(
      transition.errorCode ?? "INVALID_PHASE",
      transition.errorMessage ?? "Fase dos inimigos não está ativa.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  return {
    ok: true,
    value: {
      nextMatch: transition.state,
      event: {
        type: "ENEMY_PHASE_COMPLETED",
        playerId,
        round: transition.state.round,
      },
    },
  };
}

export function handleAdvanceRoundCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
): OperationResult<CommandTransitionResult> {
  const transition = advanceToNextRound(room.match);
  if (!transition.ok) {
    return rejectCommand(
      transition.errorCode ?? "INVALID_PHASE",
      transition.errorMessage ?? "Não é possível avançar para a próxima rodada.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  return {
    ok: true,
    value: {
      nextMatch: transition.state,
      event: {
        type: "ROUND_ADVANCED",
        playerId,
        round: transition.state.round,
        activePlayerId: transition.state.activeSessionId,
      },
    },
  };
}

export function handleFinishMatchCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  if (playerId !== room.hostPlayerId && playerId !== room.match.activeSessionId) {
    return rejectCommand(
      "OUT_OF_TURN",
      "Apenas o anfitrião ou jogador ativo pode finalizar a partida.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  const transition = finishMatch(room.match);
  if (!transition.ok) {
    return rejectCommand(
      transition.errorCode ?? "MATCH_ALREADY_ENDED",
      transition.errorMessage ?? "Partida já encerrada.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  const outcome = payload.outcome === "defeat" ? "defeat" : "victory";
  return {
    ok: true,
    value: {
      nextMatch: transition.state,
      event: { type: "MATCH_FINISHED", playerId, outcome },
    },
  };
}
