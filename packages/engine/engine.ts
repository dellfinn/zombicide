/* oxlint-disable max-lines, max-lines-per-function -- Facade principal do motor legado e multiplayer Black Plague com despacho atômico de comandos */
import {
  compareIds,
  createGraph,
  createNavigationState,
  getAccessibleZones,
  getZone,
  moveEntity,
  openDoor,
  type CommandId,
  type ConnectionInput,
  type DoorId,
  type EntityId,
  type NavigationEvent,
  type NavigationGraph,
  type NavigationState,
  type Zone,
  type ZoneId,
} from "./navigation/index.ts";
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  getMovementCostForZone,
  getValidAttackTargetIds,
  type SoloCombatSummary,
  type SoloCommand,
  type SoloDifficulty,
  type SoloDoorAttemptSummary,
  type SoloMatchConfig,
  type SoloMatchState,
  type SoloRoundResolution,
} from "./singleplayer/index.ts";

export const arsenal = ["Foice", "Lanterna", "Virote", "Elixir", "Broquel", "Sino"];
export const supply = 12;
export const capacity = 4;
export const defaultActionsPerTurn = 3;

export type GamePhase = "waiting" | "player_turn" | "enemy_turn" | "ended";

export interface GameSettings {
  readonly autoEndTurnWhenOutOfActions: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  autoEndTurnWhenOutOfActions: true,
};

export interface CreateGameOptions {
  readonly graph?: NavigationGraph;
  readonly startZoneId?: ZoneId;
  readonly actionsPerTurn?: number;
  readonly autoEndTurnWhenOutOfActions?: boolean;
}

export type EngineCommand =
  | { readonly type: "draw"; readonly revision: number; readonly commandId?: CommandId }
  | { readonly type: "end"; readonly revision: number; readonly commandId?: CommandId }
  | {
      readonly type: "move";
      readonly to: ZoneId;
      readonly entityId?: EntityId;
      readonly revision: number;
      readonly commandId?: CommandId;
    }
  | {
      readonly type: "open_door";
      readonly doorId: DoorId;
      readonly entityId?: EntityId;
      readonly revision: number;
      readonly commandId?: CommandId;
    }
  | {
      readonly type: "update_settings";
      readonly settings: Partial<GameSettings>;
      readonly revision: number;
      readonly commandId?: CommandId;
    };

export type TurnFinishReason = "manual" | "auto_out_of_actions";

export type EngineDomainEvent =
  | (NavigationEvent & { readonly revision: number })
  | {
      readonly type: "PLAYER_JOINED";
      readonly playerId: string;
      readonly zoneId: ZoneId;
      readonly revision: number;
    }
  | { readonly type: "PLAYER_LEFT"; readonly playerId: string; readonly revision: number }
  | {
      readonly type: "ITEM_DRAWN";
      readonly playerId: string;
      readonly card: string;
      readonly revision: number;
    }
  | {
      readonly type: "TURN_FINISHED";
      readonly playerId: string;
      readonly nextPlayerId: string;
      readonly reason?: TurnFinishReason;
      readonly revision: number;
    }
  | {
      readonly type: "SETTINGS_UPDATED";
      readonly settings: GameSettings;
      readonly revision: number;
    };

export function createDefaultGridGraph(): NavigationGraph {
  const zones: Zone[] = Array.from({ length: 9 }, (_, i) => ({
    id: `z${i}`,
    tileId: "tile-default",
    category: "street",
  }));

  const connections: ConnectionInput[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      const from = `z${idx}`;
      if (col < 2) {
        const to = `z${idx + 1}`;
        connections.push({
          id: `c-${from}-${to}`,
          from,
          to,
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "east",
        });
      }
      if (row < 2) {
        const to = `z${idx + 3}`;
        connections.push({
          id: `c-${from}-${to}`,
          from,
          to,
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
          cost: 1,
          direction: "south",
        });
      }
    }
  }

  return createGraph({ zones, connections });
}

export function createGame(random = Math.random, options: CreateGameOptions = {}) {
  const deck = Array.from({ length: 24 }, (_, i) => arsenal[i % arsenal.length]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const graph = options.graph ? structuredClone(options.graph) : createDefaultGridGraph();
  const zoneIds = Object.keys(graph.zones);
  Array.prototype.sort.call(zoneIds, compareIds);
  const startZoneId = options.startZoneId ?? zoneIds[0] ?? "";
  if (startZoneId === "" || !getZone(graph, startZoneId)) {
    throw new Error(`Zona inicial inválida: "${startZoneId}"`);
  }

  const actionsPerTurn = options.actionsPerTurn ?? defaultActionsPerTurn;
  if (!Number.isInteger(actionsPerTurn) || actionsPerTurn < 1) {
    throw new Error("Quantidade de ações por turno inválida");
  }

  const settings: GameSettings = {
    autoEndTurnWhenOutOfActions:
      options.autoEndTurnWhenOutOfActions ?? DEFAULT_GAME_SETTINGS.autoEndTurnWhenOutOfActions,
  };

  const navigation: NavigationState = createNavigationState({
    graph,
    entities: [],
  });

  return {
    deck,
    players: [] as { id: string; hand: string[] }[],
    enemies: Array.from({ length: 9 }, () => 0),
    reserve: supply,
    active: "",
    phase: "waiting" as GamePhase,
    revision: 0,
    drawn: false,
    startZoneId,
    actionsPerTurn,
    settings,
    navigation,
    processedCommandIds: [] as CommandId[],
    events: [] as EngineDomainEvent[],
  };
}

export type Game = ReturnType<typeof createGame>;

export function snapshot({ deck, ...state }: Game) {
  return structuredClone({ ...state, remaining: deck.length });
}

export function getPlayerZoneId(game: Game, id: EntityId): ZoneId | undefined {
  return game.navigation.entities[id]?.zoneId;
}

export function getPlayerActionsRemaining(game: Game, id: EntityId): number | undefined {
  return game.navigation.entities[id]?.actionsRemaining;
}

export function getPlayerAccessibleDestinations(game: Game, id: EntityId): readonly ZoneId[] {
  const zoneId = getPlayerZoneId(game, id);
  if (zoneId === undefined || zoneId === "") return [];
  return getAccessibleZones(game.navigation.graph, zoneId);
}

export function join(game: Game, id: string) {
  if (game.phase === "ended") throw new Error("Partida encerrada");
  if (game.players.some((p) => p.id === id)) return;
  if (game.players.length >= capacity) throw new Error("Sala cheia");
  if (game.deck.length < 2) throw new Error("Faltam cartas iniciais");

  game.players.push({ id, hand: game.deck.splice(0, 2) });
  game.active ||= id;
  game.phase = "player_turn";
  game.navigation = {
    ...game.navigation,
    activePlayerId: game.active,
    entities: {
      ...game.navigation.entities,
      [id]: {
        id,
        zoneId: game.startZoneId,
        actionsRemaining: game.actionsPerTurn,
        controllerId: id,
      },
    },
  };
  game.revision++;
  game.events.push({
    type: "PLAYER_JOINED",
    playerId: id,
    zoneId: game.startZoneId,
    revision: game.revision,
  });
}

export function leave(game: Game, id: string) {
  const i = game.players.findIndex((p) => p.id === id);
  if (i < 0) return;
  const [player] = game.players.splice(i, 1);
  game.deck.push(...player.hand);

  const remainingEntities = { ...game.navigation.entities };
  delete remainingEntities[id];

  if (id === game.active) {
    game.active = (game.players[i] ?? game.players[0])?.id ?? "";
    game.drawn = false;
    if (game.active !== "" && Object.hasOwn(remainingEntities, game.active)) {
      remainingEntities[game.active] = {
        ...remainingEntities[game.active],
        actionsRemaining: game.actionsPerTurn,
      };
    }
  }

  game.phase = game.players.length === 0 ? "waiting" : game.phase;
  game.navigation = {
    ...game.navigation,
    ...(game.active !== "" ? { activePlayerId: game.active } : { activePlayerId: undefined }),
    entities: remainingEntities,
  };
  game.revision++;
  game.events.push({
    type: "PLAYER_LEFT",
    playerId: id,
    revision: game.revision,
  });
}

function finishTurnTransition(
  game: Game,
  index: number,
  playerId: string,
  nextRevision: number,
  emittedEvents: EngineDomainEvent[],
  reason: TurnFinishReason,
) {
  const nextPlayerId = game.players[(index + 1) % game.players.length].id;
  game.active = nextPlayerId;
  game.drawn = false;
  const nextEntities = { ...game.navigation.entities };
  if (Object.hasOwn(nextEntities, nextPlayerId)) {
    nextEntities[nextPlayerId] = {
      ...nextEntities[nextPlayerId],
      actionsRemaining: game.actionsPerTurn,
    };
  }
  game.navigation = {
    ...game.navigation,
    activePlayerId: nextPlayerId,
    entities: nextEntities,
  };
  if (game.reserve > 0) {
    const gate = [0, 2, 8, 6][(supply - game.reserve) % 4];
    game.enemies[gate]++;
    game.reserve--;
  }
  emittedEvents.push({
    type: "TURN_FINISHED",
    playerId,
    nextPlayerId,
    reason,
    revision: nextRevision,
  });
}

function maybeAutoEndTurn(
  game: Game,
  index: number,
  playerId: string,
  entityId: EntityId,
  nextRevision: number,
  emittedEvents: EngineDomainEvent[],
) {
  if (!game.settings.autoEndTurnWhenOutOfActions) return;
  if (game.phase !== "player_turn" || game.players.length === 0) return;
  const remaining = game.navigation.entities[entityId]?.actionsRemaining ?? 0;
  if (remaining <= 0) {
    finishTurnTransition(game, index, playerId, nextRevision, emittedEvents, "auto_out_of_actions");
  }
}

export function act(game: Game, id: string, command: unknown) {
  if (game.phase === "ended") throw new Error("Partida encerrada");
  const index = game.players.findIndex((p) => p.id === id);
  if (index < 0 || id !== game.active) throw new Error("Fora do turno");
  if (
    command === null ||
    command === undefined ||
    typeof command !== "object" ||
    !("revision" in command) ||
    command.revision !== game.revision
  ) {
    throw new Error("Estado desatualizado");
  }
  if (!("type" in command)) throw new Error("Comando inválido");

  const commandId =
    "commandId" in command && typeof command.commandId === "string" ? command.commandId : undefined;
  if (commandId !== undefined && game.processedCommandIds.includes(commandId)) {
    throw new Error(`Comando duplicado: ${commandId}`);
  }

  const nextRevision = game.revision + 1;
  const emittedEvents: EngineDomainEvent[] = [];

  switch (command.type) {
    case "draw": {
      if (game.drawn) throw new Error("Compra já realizada");
      const card = game.deck.shift();
      if (card === undefined || card === "") throw new Error("Baralho esgotado");
      game.players[index].hand.push(card);
      game.drawn = true;
      emittedEvents.push({
        type: "ITEM_DRAWN",
        playerId: id,
        card,
        revision: nextRevision,
      });
      break;
    }
    case "move": {
      if (!("to" in command) || typeof command.to !== "string") {
        throw new Error("Destino inválido");
      }
      const entityId =
        "entityId" in command && typeof command.entityId === "string" ? command.entityId : id;
      const result = moveEntity(game.navigation, {
        commandId,
        entityId,
        targetZoneId: command.to,
        playerId: id,
      });
      if (!result.ok) {
        throw new Error(result.errorMessage ?? "Movimento inválido");
      }
      game.navigation = result.state;
      for (const evt of result.events) {
        emittedEvents.push({ ...evt, revision: nextRevision });
      }
      maybeAutoEndTurn(game, index, id, entityId, nextRevision, emittedEvents);
      break;
    }
    case "open_door": {
      if (!("doorId" in command) || typeof command.doorId !== "string") {
        throw new Error("Porta inválida");
      }
      const entityId =
        "entityId" in command && typeof command.entityId === "string" ? command.entityId : id;
      const result = openDoor(game.navigation, {
        commandId,
        entityId,
        doorId: command.doorId,
        playerId: id,
      });
      if (!result.ok) {
        throw new Error(result.errorMessage ?? "Não foi possível abrir a porta");
      }
      game.navigation = result.state;
      for (const evt of result.events) {
        emittedEvents.push({ ...evt, revision: nextRevision });
      }
      maybeAutoEndTurn(game, index, id, entityId, nextRevision, emittedEvents);
      break;
    }
    case "update_settings": {
      if (
        !("settings" in command) ||
        command.settings === null ||
        command.settings === undefined ||
        typeof command.settings !== "object"
      ) {
        throw new Error("Configurações inválidas");
      }
      const patch = command.settings as Partial<GameSettings>;
      if (
        patch.autoEndTurnWhenOutOfActions !== undefined &&
        typeof patch.autoEndTurnWhenOutOfActions !== "boolean"
      ) {
        throw new Error("Configuração autoEndTurnWhenOutOfActions inválida");
      }
      game.settings = {
        ...game.settings,
        ...(patch.autoEndTurnWhenOutOfActions !== undefined
          ? { autoEndTurnWhenOutOfActions: patch.autoEndTurnWhenOutOfActions }
          : {}),
      };
      emittedEvents.push({
        type: "SETTINGS_UPDATED",
        settings: { ...game.settings },
        revision: nextRevision,
      });
      break;
    }
    case "end": {
      finishTurnTransition(game, index, id, nextRevision, emittedEvents, "manual");
      break;
    }
    default:
      throw new Error("Comando inválido");
  }

  if (commandId !== undefined) {
    game.processedCommandIds.push(commandId);
  }
  game.revision = nextRevision;
  game.events.push(...emittedEvents);
}

// ============================================================================
// Zombicide: Black Plague — Motor Multiplayer Completo (Paridade Grupos 1–10)
// ============================================================================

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

  const activeSeat = findActiveSeat(game.seats, game.core);

  if (command.type === "select_active_survivor") {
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
    const nextRevision = game.revision + 1;
    const nextActiveSeat = findActiveSeat(game.seats, res.state);
    return {
      ok: true,
      game: {
        ...game,
        revision: nextRevision,
        activePlayerId: nextActiveSeat.playerId,
        core: res.state,
        processedCommandIds:
          command.commandId !== undefined
            ? [...game.processedCommandIds, command.commandId]
            : game.processedCommandIds,
        events: [
          ...game.events,
          {
            type: "COMMAND_EXECUTED",
            playerId,
            characterId: nextActiveSeat.characterId,
            commandType: command.type,
            message: res.message,
            revision: nextRevision,
            ...(command.commandId !== undefined ? { commandId: command.commandId } : {}),
          },
        ],
      },
      message: res.message,
    };
  }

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

  const nextRevision = game.revision + 1;
  const nextActiveSeat = findActiveSeat(game.seats, res.state);

  return {
    ok: true,
    game: {
      ...game,
      revision: nextRevision,
      activePlayerId: nextActiveSeat.playerId,
      core: res.state,
      processedCommandIds:
        command.commandId !== undefined
          ? [...game.processedCommandIds, command.commandId]
          : game.processedCommandIds,
      events: [
        ...game.events,
        {
          type: "COMMAND_EXECUTED",
          playerId,
          characterId: activeSeat.characterId,
          commandType: command.type,
          message: res.message,
          revision: nextRevision,
          ...(command.commandId !== undefined ? { commandId: command.commandId } : {}),
        },
      ],
    },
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

export {
  canSurvivorSearch,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  getMovementCostForZone,
  getValidAttackTargetIds,
};

export * from "./navigation/index.ts";
