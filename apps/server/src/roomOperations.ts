import {
  joinSeat,
  setSeatReady,
  startMatch as engineStartMatch,
} from "../../../packages/engine/turns/index.ts";
import type { RoomRuntimeState } from "./commandDispatcher.ts";
import {
  ALLOWED_SCENARIO_IDS,
  normalizeRoomCode,
  type MultiplayerErrorCode,
  type OperationResult,
  type RoomCommandRejectedMessage,
} from "./types.ts";

export function validateJoinInput(input: {
  readonly roomCode: string;
  readonly playerName: string;
}): OperationResult<{ readonly roomCode: string; readonly playerName: string }> {
  const roomCode = normalizeRoomCode(input.roomCode);
  if (roomCode === null) {
    return rejectRoom(
      "INVALID_ROOM_CODE",
      "Código de sala inválido. Use de 3 a 32 caracteres alfanuméricos ou hífen.",
    );
  }
  const playerName = input.playerName.trim();
  if (playerName.length === 0 || playerName.length > 40) {
    return rejectRoom("INVALID_PAYLOAD", "Nome de jogador inválido (1 a 40 caracteres).");
  }
  return { ok: true, value: { roomCode, playerName } };
}

export function rejectRoom(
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

export function applyJoinTransition(
  room: RoomRuntimeState,
  session: { readonly playerId: string; readonly playerName: string },
  reconnected: boolean,
  now: number,
): OperationResult<boolean> {
  const seatExists = room.match.seats[session.playerId] !== undefined;
  if (room.match.started && !seatExists) {
    return rejectRoom(
      "MATCH_ALREADY_STARTED",
      "A partida já foi iniciada e não aceita novos jogadores.",
      { currentRevision: room.match.revision },
    );
  }

  const transition = joinSeat(room.match, {
    sessionId: session.playerId,
    displayName: session.playerName,
  });
  if (!transition.ok) {
    return rejectRoom(
      transition.errorCode ?? "ROOM_FULL",
      transition.errorMessage ?? "Não foi possível entrar na sala.",
      { currentRevision: room.match.revision },
    );
  }

  room.match = transition.state;
  if (room.hostPlayerId === "") {
    room.hostPlayerId = session.playerId;
  }
  room.lastEvent = {
    type: "PLAYER_JOINED",
    playerId: session.playerId,
    reconnected: reconnected || seatExists,
  };
  room.lastActivityAt = now;
  return { ok: true, value: reconnected || seatExists };
}

export function applyCharacterSelection(
  room: RoomRuntimeState,
  playerId: string,
  rawCharacterId: string,
  characterCatalog: readonly string[],
  now: number,
): OperationResult<boolean> {
  if (room.match.started || room.match.phase !== "lobby") {
    return rejectRoom(
      "MATCH_ALREADY_STARTED",
      "Personagem só pode ser alterado antes do início da partida.",
      { currentRevision: room.match.revision },
    );
  }
  const characterId = rawCharacterId.trim();
  if (!characterCatalog.includes(characterId)) {
    return rejectRoom("CHARACTER_UNAVAILABLE", `Personagem inválido: "${characterId}".`, {
      currentRevision: room.match.revision,
    });
  }
  for (const seat of Object.values(room.match.seats)) {
    if (seat.sessionId !== playerId && seat.characterId === characterId) {
      return rejectRoom(
        "CHARACTER_UNAVAILABLE",
        `Personagem "${characterId}" já escolhido por outro jogador.`,
        { currentRevision: room.match.revision },
      );
    }
  }
  const currentSeat = room.match.seats[playerId];
  if (currentSeat.characterId === characterId) return { ok: true, value: false };
  room.match = {
    ...room.match,
    seats: { ...room.match.seats, [playerId]: { ...currentSeat, characterId } },
    revision: room.match.revision + 1,
  };
  room.lastActivityAt = now;
  return { ok: true, value: true };
}

export function applyScenarioSelection(
  room: RoomRuntimeState,
  playerId: string,
  rawScenarioId: string,
  now: number,
): OperationResult<boolean> {
  if (playerId !== room.hostPlayerId) {
    return rejectRoom("NOT_HOST", "Apenas o anfitrião pode selecionar o cenário.", {
      currentRevision: room.match.revision,
    });
  }
  if (room.match.started || room.match.phase !== "lobby") {
    return rejectRoom(
      "MATCH_ALREADY_STARTED",
      "Cenário só pode ser alterado antes do início da partida.",
      { currentRevision: room.match.revision },
    );
  }
  const scenarioId = rawScenarioId.trim();
  if (!(ALLOWED_SCENARIO_IDS as readonly string[]).includes(scenarioId)) {
    return rejectRoom(
      "INVALID_SCENARIO",
      `Cenário inválido: "${scenarioId}". Escolha entre 0 e 10.`,
      { currentRevision: room.match.revision },
    );
  }
  if (room.match.scenarioId === scenarioId) return { ok: true, value: false };
  room.match = { ...room.match, scenarioId, revision: room.match.revision + 1 };
  room.lastActivityAt = now;
  return { ok: true, value: true };
}

export function applyReadyAndStart(
  room: RoomRuntimeState,
  playerId: string,
  action:
    | { readonly type: "ready"; readonly ready: boolean }
    | { readonly type: "start"; readonly requireAllReady: boolean },
  now: number,
): OperationResult<true> {
  if (action.type === "ready") {
    const transition = setSeatReady(room.match, playerId, action.ready);
    if (!transition.ok) {
      return rejectRoom(
        transition.errorCode ?? "INVALID_PHASE",
        transition.errorMessage ?? "Não foi possível alterar prontidão.",
        { currentRevision: room.match.revision },
      );
    }
    room.match = transition.state;
    room.lastActivityAt = now;
    return { ok: true, value: true };
  }

  if (playerId !== room.hostPlayerId) {
    return rejectRoom("NOT_HOST", "Apenas o anfitrião pode iniciar a partida.", {
      currentRevision: room.match.revision,
    });
  }
  const transition = engineStartMatch(room.match, room.rng.next, {
    requireAllReady: action.requireAllReady,
  });
  if (!transition.ok) {
    return rejectRoom(
      transition.errorCode ?? "MATCH_ALREADY_STARTED",
      transition.errorMessage ?? "Não foi possível iniciar a partida.",
      { currentRevision: room.match.revision },
    );
  }
  room.match = transition.state;
  room.lastEvent = {
    type: "MATCH_STARTED",
    round: room.match.round,
    activePlayerId: room.match.activeSessionId,
  };
  room.lastActivityAt = now;
  return { ok: true, value: true };
}
