import type { CommandId } from "../navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  type SoloCombatSummary,
  type SoloCommand,
  type SoloDifficulty,
  type SoloDoorAttemptSummary,
  type SoloMatchConfig,
  type SoloMatchState,
  type SoloRoundResolution,
} from "../singleplayer/index.ts";

export interface BlackPlagueSeatInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly displayName?: string;
}

export interface BlackPlagueSeat {
  readonly playerId: string;
  readonly internalPlayerId: string;
  readonly characterId: string;
  readonly displayName: string;
}

export interface BlackPlagueMultiplayerConfig {
  readonly scenarioId: SoloMatchConfig["scenarioId"];
  readonly seats: readonly BlackPlagueSeatInput[];
  readonly difficulty?: SoloDifficulty;
  readonly seed?: number;
  readonly matchId?: string;
  readonly startingEquipmentAssignment?: Readonly<Record<string, readonly string[]>>;
  readonly skipDifficultyInitialWave?: boolean;
}

export type BlackPlagueMultiplayerCommand = SoloCommand & {
  readonly revision: number;
  readonly commandId?: CommandId;
};

export type BlackPlagueMultiplayerEvent =
  | {
      readonly type: "MATCH_CREATED";
      readonly matchId: string;
      readonly scenarioId: SoloMatchConfig["scenarioId"];
      readonly revision: number;
    }
  | {
      readonly type: "PLAYER_CONNECTED";
      readonly playerId: string;
      readonly revision: number;
    }
  | {
      readonly type: "PLAYER_DISCONNECTED";
      readonly playerId: string;
      readonly revision: number;
    }
  | {
      readonly type: "COMMAND_EXECUTED";
      readonly playerId: string;
      readonly characterId: string;
      readonly commandType: SoloCommand["type"];
      readonly message: string;
      readonly revision: number;
      readonly commandId?: CommandId;
    };

export interface BlackPlagueMultiplayerGame {
  readonly mode: "multiplayer";
  readonly schemaVersion: 1;
  readonly revision: number;
  readonly activePlayerId: string;
  readonly seats: readonly BlackPlagueSeat[];
  readonly connectedPlayerIds: readonly string[];
  readonly core: SoloMatchState;
  readonly processedCommandIds: readonly CommandId[];
  readonly events: readonly BlackPlagueMultiplayerEvent[];
}

export interface BlackPlagueCommandResult {
  readonly ok: boolean;
  readonly game: BlackPlagueMultiplayerGame;
  readonly message: string;
  readonly errorCode?: string;
  readonly combat?: SoloCombatSummary;
  readonly doorAttempt?: SoloDoorAttemptSummary;
  readonly roundResolution?: SoloRoundResolution;
}

function findActiveSeat(seats: readonly BlackPlagueSeat[], core: SoloMatchState): BlackPlagueSeat {
  return seats.find((s) => s.internalPlayerId === core.match.activePlayerId) ?? seats[0];
}

function buildExecutedGameState(
  game: BlackPlagueMultiplayerGame,
  nextCore: SoloMatchState,
  playerId: string,
  characterId: string,
  commandType: SoloCommand["type"],
  message: string,
  commandId: CommandId | undefined,
): BlackPlagueMultiplayerGame {
  const nextRevision = game.revision + 1;
  const nextActiveSeat = findActiveSeat(game.seats, nextCore);
  return {
    ...game,
    revision: nextRevision,
    activePlayerId: nextActiveSeat.playerId,
    core: nextCore,
    processedCommandIds:
      commandId !== undefined ? [...game.processedCommandIds, commandId] : game.processedCommandIds,
    events: [
      ...game.events,
      {
        type: "COMMAND_EXECUTED",
        playerId,
        characterId,
        commandType,
        message,
        revision: nextRevision,
        ...(commandId !== undefined ? { commandId } : {}),
      },
    ],
  };
}

function dispatchSelectActiveSurvivor(
  game: BlackPlagueMultiplayerGame,
  playerId: string,
  command: Extract<BlackPlagueMultiplayerCommand, { readonly type: "select_active_survivor" }>,
): BlackPlagueCommandResult {
  const targetSeat = game.seats.find(
    (s) =>
      (command.characterId !== undefined && s.characterId === command.characterId) ||
      (command.playerId !== undefined &&
        (s.playerId === command.playerId || s.internalPlayerId === command.playerId)),
  );
  if (!targetSeat) {
    return {
      ok: false,
      game,
      errorCode: "INVALID_SURVIVOR",
      message: "Sobrevivente alvo não encontrado.",
    };
  }
  const soloCmd: SoloCommand = {
    type: "select_active_survivor",
    playerId: targetSeat.internalPlayerId,
    characterId: targetSeat.characterId,
  };
  const res = dispatchSoloCommand(game.core, soloCmd);
  if (!res.ok) {
    return {
      ok: false,
      game,
      errorCode: res.errorCode,
      message: res.message,
    };
  }
  const nextActiveSeat = findActiveSeat(game.seats, res.state);
  return {
    ok: true,
    game: buildExecutedGameState(
      game,
      res.state,
      playerId,
      nextActiveSeat.characterId,
      command.type,
      res.message,
      command.commandId,
    ),
    message: res.message,
  };
}

export function createBlackPlagueGame(
  config: BlackPlagueMultiplayerConfig,
): BlackPlagueMultiplayerGame {
  if (config.seats.length === 0) {
    throw new Error("Partida multiplayer Black Plague exige ao menos 1 assento.");
  }

  const core = createSoloMatch({
    scenarioId: config.scenarioId,
    characterIds: config.seats.map((s) => s.characterId),
    difficulty: config.difficulty,
    seed: config.seed,
    matchId: config.matchId ?? `mp-${String(config.scenarioId)}-${config.seed ?? 2026}`,
    startingEquipmentAssignment: config.startingEquipmentAssignment,
    skipDifficultyInitialWave: config.skipDifficultyInitialWave,
  });

  const seats: BlackPlagueSeat[] = config.seats.map((seat, idx) => {
    const internal = core.match.participants[idx];
    return {
      playerId: seat.playerId,
      internalPlayerId: internal.playerId,
      characterId: seat.characterId,
      displayName: seat.displayName ?? internal.displayName,
    };
  });

  const uniquePlayerIds = [...new Set(seats.map((s) => s.playerId))];
  const activeSeat = findActiveSeat(seats, core);

  return {
    mode: "multiplayer",
    schemaVersion: 1,
    revision: 0,
    activePlayerId: activeSeat.playerId,
    seats,
    connectedPlayerIds: uniquePlayerIds,
    core,
    processedCommandIds: [],
    events: [
      {
        type: "MATCH_CREATED",
        matchId: core.match.matchId,
        scenarioId: config.scenarioId,
        revision: 0,
      },
    ],
  };
}

export function joinBlackPlagueGame(
  game: BlackPlagueMultiplayerGame,
  playerId: string,
): BlackPlagueMultiplayerGame {
  if (!game.seats.some((s) => s.playerId === playerId)) {
    throw new Error(`Jogador "${playerId}" não possui assento nesta partida.`);
  }
  if (game.connectedPlayerIds.includes(playerId)) {
    return game;
  }
  const nextRevision = game.revision + 1;
  return {
    ...game,
    revision: nextRevision,
    connectedPlayerIds: [...game.connectedPlayerIds, playerId],
    events: [...game.events, { type: "PLAYER_CONNECTED", playerId, revision: nextRevision }],
  };
}

export function leaveBlackPlagueGame(
  game: BlackPlagueMultiplayerGame,
  playerId: string,
): BlackPlagueMultiplayerGame {
  if (!game.connectedPlayerIds.includes(playerId)) {
    return game;
  }
  const nextRevision = game.revision + 1;
  return {
    ...game,
    revision: nextRevision,
    connectedPlayerIds: game.connectedPlayerIds.filter((id) => id !== playerId),
    events: [...game.events, { type: "PLAYER_DISCONNECTED", playerId, revision: nextRevision }],
  };
}

export function dispatchBlackPlagueCommand(
  game: BlackPlagueMultiplayerGame,
  playerId: string,
  command: BlackPlagueMultiplayerCommand,
): BlackPlagueCommandResult {
  if (command.revision !== game.revision) {
    return {
      ok: false,
      game,
      errorCode: "STALE_REVISION",
      message: `Estado desatualizado (esperado revisão ${game.revision}, recebido ${command.revision}).`,
    };
  }

  if (command.commandId !== undefined && game.processedCommandIds.includes(command.commandId)) {
    return {
      ok: false,
      game,
      errorCode: "DUPLICATE_COMMAND",
      message: `Comando duplicado: ${command.commandId}`,
    };
  }

  if (!game.seats.some((s) => s.playerId === playerId)) {
    return {
      ok: false,
      game,
      errorCode: "UNKNOWN_PLAYER",
      message: `Jogador "${playerId}" não pertence à partida.`,
    };
  }

  if (command.type === "select_active_survivor") {
    return dispatchSelectActiveSurvivor(game, playerId, command);
  }

  const activeSeat = findActiveSeat(game.seats, game.core);

  if (command.type === "choose_skill") {
    const targetCharId = command.characterId ?? activeSeat.characterId;
    const ownerSeat = game.seats.find((s) => s.characterId === targetCharId);
    if (!ownerSeat || ownerSeat.playerId !== playerId) {
      return {
        ok: false,
        game,
        errorCode: "NOT_YOUR_TURN",
        message: `Jogador "${playerId}" não controla o sobrevivente "${targetCharId}".`,
      };
    }
  } else if (activeSeat.playerId !== playerId) {
    return {
      ok: false,
      game,
      errorCode: "NOT_YOUR_TURN",
      message: `Fora do turno: turno atual pertence a "${activeSeat.playerId}" (${activeSeat.displayName}).`,
    };
  }

  const { revision: _rev, commandId: _cid, ...soloCommand } = command;
  const res = dispatchSoloCommand(game.core, soloCommand);
  if (!res.ok) {
    return {
      ok: false,
      game,
      errorCode: res.errorCode,
      message: res.message,
    };
  }

  return {
    ok: true,
    game: buildExecutedGameState(
      game,
      res.state,
      playerId,
      activeSeat.characterId,
      command.type,
      res.message,
      command.commandId,
    ),
    message: res.message,
    combat: res.combat,
    doorAttempt: res.doorAttempt,
    roundResolution: res.roundResolution,
  };
}

export function snapshotBlackPlagueGame(game: BlackPlagueMultiplayerGame) {
  return structuredClone({
    mode: game.mode,
    schemaVersion: game.schemaVersion,
    revision: game.revision,
    round: game.core.match.round,
    activePlayerId: game.activePlayerId,
    activeCharacterId: findActiveSeat(game.seats, game.core).characterId,
    seats: game.seats,
    connectedPlayerIds: game.connectedPlayerIds,
    missionStatus: game.core.match.mission.status,
    characters: game.core.match.characters,
    enemies: game.core.match.enemies,
    spawnTokens: game.core.spawnTokens,
    dragonBileTokens: game.core.dragonBileTokens,
    equipmentDrawRemaining: game.core.match.equipmentDeck.drawPile.length,
    zombieDrawRemaining: game.core.zombieDeck.drawPile.length,
    lastCombat: game.core.lastCombat,
    lastDoorAttempt: game.core.lastDoorAttempt,
    lastRoundResolution: game.core.lastRoundResolution,
  });
}

export function serializeBlackPlagueGame(game: BlackPlagueMultiplayerGame): string {
  return JSON.stringify(game);
}

function assertBlackPlagueGame(value: unknown): asserts value is BlackPlagueMultiplayerGame {
  if (
    typeof value !== "object" ||
    value === null ||
    !("mode" in value) ||
    value.mode !== "multiplayer" ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 1
  ) {
    throw new Error("Formato incompatível de partida multiplayer Black Plague.");
  }
}

export function deserializeBlackPlagueGame(raw: string): BlackPlagueMultiplayerGame {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("JSON de partida multiplayer Black Plague inválido.");
  }
  assertBlackPlagueGame(parsed);
  return parsed;
}
