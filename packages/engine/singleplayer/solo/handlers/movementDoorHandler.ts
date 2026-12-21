import type { CharacterState } from "../../../characters/index.ts";
import { applyMissionCommand } from "../../../missions/index.ts";
import { openDoor, type NavigationState } from "../../../navigation/index.ts";
import { createTrackedSeededRandom } from "../../../persistence/index.ts";
import { rollDice } from "../../../random/index.ts";
import type {
  SoloCommand,
  SoloCommandResult,
  SoloDoorAttemptSummary,
  SoloMatchState,
} from "../../types.ts";
import { addNoise, syncMissionSurvivors, syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";
import {
  buildFailedDoorAttemptResult,
  computeRevealedBuildingZones,
  resolveRevealedBuildingSpawns,
  validateDoorOpenRequest,
  type DoorValidationResult,
} from "./movementDoorHelpers.ts";

type ValidDoor = Extract<DoorValidationResult, { ok: true }>;

function buildOpenedDoorAttempt(params: {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "open_door" }>;
  readonly ctx: SoloCommandContext;
  readonly valid: ValidDoor;
  readonly rolls: readonly number[];
  readonly newlyRevealed: readonly string[];
  readonly spawnOut: ReturnType<typeof resolveRevealedBuildingSpawns>;
}): SoloDoorAttemptSummary {
  const { state, command, ctx, valid, rolls, newlyRevealed, spawnOut } = params;
  return {
    attemptId: `solo-door-${state.match.revision + 1}`,
    actorId: ctx.activeCharId,
    actorName: ctx.actorName,
    doorId: command.doorId,
    itemId: valid.opener.itemId,
    itemName: valid.opener.itemName,
    mode: valid.opener.mode,
    rolls,
    accuracy: valid.opener.accuracy,
    opened: true,
    noisy: valid.opener.noisy,
    noiseZoneId: valid.opener.noisy ? valid.actorZone : null,
    revealedZones: newlyRevealed,
    skippedVaultZones: spawnOut.skippedVaultZones,
    spawnedEnemies: spawnOut.spawnedInRooms,
    drawnSpawnCardIds: spawnOut.drawnSpawnCardIds,
    drawnSpawnCards: spawnOut.drawnSpawnCards,
  };
}

function buildOpenedDoorSuccess(params: {
  readonly state: SoloMatchState;
  readonly ctx: SoloCommandContext;
  readonly valid: ValidDoor;
  readonly syncedAfterOpen: NavigationState;
  readonly nextMission: SoloMatchState["match"]["mission"];
  readonly nextCharacters: Record<string, CharacterState>;
  readonly nextNoise: Readonly<Record<string, number>>;
  readonly nextRevealed: readonly string[];
  readonly spawnOut: ReturnType<typeof resolveRevealedBuildingSpawns>;
  readonly attempt: SoloDoorAttemptSummary;
  readonly rolls: readonly number[];
  readonly rngCallsConsumed: number;
}): SoloCommandResult {
  const { state, ctx, valid, spawnOut, attempt, rolls } = params;
  const rollText =
    valid.opener.mode === "roll" ? ` (dados: [${rolls.join(", ")}])` : " (automático)";
  const spawnText =
    spawnOut.spawnedInRooms.length > 0
      ? ` ${spawnOut.spawnedInRooms.length} zumbi(s) surgiram nos cômodos revelados!`
      : "";
  return {
    ok: true,
    state: {
      ...state,
      rngCallsConsumed: params.rngCallsConsumed,
      zombieDeck: spawnOut.nextZombieDeck,
      spawnTokens: spawnOut.nextSpawnTokens,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: params.syncedAfterOpen,
        mission: params.nextMission,
        characters: params.nextCharacters,
        noiseByZone: params.nextNoise,
        revealedZones: params.nextRevealed,
        spawning: spawnOut.nextSpawning,
        enemies: spawnOut.nextEnemies,
      },
      stats: { ...state.stats, doorsOpened: state.stats.doorsOpened + 1 },
      lastDoorAttempt: attempt,
    },
    doorAttempt: attempt,
    message: `${ctx.actorName} abriu a porta com ${valid.opener.itemName}${rollText}.${valid.opener.noisy ? " Barulho gerado." : ""}${spawnText} (-1 ação).`,
  };
}

function applyColoredDoorMission(
  state: SoloMatchState,
  activeCharId: string,
  valid: ValidDoor,
  doorId: string,
) {
  if (valid.coloredDoorDef === undefined) return state.match.mission;
  const mRes = applyMissionCommand(
    state.match.missionDefinition,
    syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
    { type: "OPEN_COLORED_DOOR", survivorId: activeCharId, doorId },
  );
  return mRes.ok ? mRes.state : state.match.mission;
}

interface FinalizeOpenedDoorParams {
  readonly state: SoloMatchState;
  readonly command: Extract<SoloCommand, { type: "open_door" }>;
  readonly ctx: SoloCommandContext;
  readonly valid: ValidDoor;
  readonly syncedAfterOpen: NavigationState;
  readonly nextCharacters: Record<string, CharacterState>;
  readonly nextNoise: Readonly<Record<string, number>>;
  readonly rolls: readonly number[];
  readonly rng: ReturnType<typeof createTrackedSeededRandom>;
}

function finalizeOpenedDoor(params: FinalizeOpenedDoorParams): SoloCommandResult {
  const { state, command, ctx, valid, syncedAfterOpen, nextCharacters, nextNoise, rolls, rng } =
    params;
  const nextMission = applyColoredDoorMission(state, ctx.activeCharId, valid, command.doorId);
  const { newlyRevealed, nextRevealed } = computeRevealedBuildingZones(
    state,
    syncedAfterOpen,
    valid.door.zones,
  );
  const spawnOut = resolveRevealedBuildingSpawns({
    state,
    command,
    syncedAfterOpen,
    newlyRevealed,
    nextCharacters,
    rngNext: rng.next,
  });
  const attempt = buildOpenedDoorAttempt({
    state,
    command,
    ctx,
    valid,
    rolls,
    newlyRevealed,
    spawnOut,
  });
  return buildOpenedDoorSuccess({
    state,
    ctx,
    valid,
    syncedAfterOpen,
    nextMission,
    nextCharacters,
    nextNoise,
    nextRevealed,
    spawnOut,
    attempt,
    rolls,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
  });
}

function executeDoorOpenTransition(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "open_door" }>,
  ctx: SoloCommandContext,
  valid: ValidDoor,
) {
  const navForOpen: NavigationState =
    valid.door.state === "locked" && valid.isColoredUnlocked
      ? {
          ...state.match.navigation,
          graph: {
            ...state.match.navigation.graph,
            doors: {
              ...state.match.navigation.graph.doors,
              [command.doorId]: { ...valid.door, state: "closed" },
            },
          },
        }
      : state.match.navigation;
  return openDoor(
    syncNavigationEntities(navForOpen, state.match.characters, state.match.activePlayerId),
    {
      commandId: `solo-door-${state.match.revision + 1}`,
      entityId: ctx.activeCharId,
      playerId: state.match.activePlayerId,
      doorId: command.doorId,
    },
  );
}

function rollDoorOpenAttempt(valid: ValidDoor, rngNext: () => number) {
  if (valid.opener.mode !== "roll") return { rolls: [] as readonly number[], opened: true };
  const rollRes = rollDice(Math.max(1, valid.opener.dice), rngNext, {
    sides: 6,
    accuracy: valid.opener.accuracy ?? 4,
  });
  return { rolls: rollRes.rolls, opened: rollRes.hits > 0 };
}

function prepareDoorAttemptState(state: SoloMatchState, ctx: SoloCommandContext, valid: ValidDoor) {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const { rolls, opened } = rollDoorOpenAttempt(valid, rng.next);
  const nextNoise = valid.opener.noisy
    ? addNoise(state.match.noiseByZone, valid.actorZone, 1)
    : (state.match.noiseByZone ?? {});
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [ctx.activeCharId]: {
      ...ctx.activeChar,
      actionsRemaining: Math.max(0, ctx.activeChar.actionsRemaining - 1),
    },
  };
  return { rng, rolls, opened, nextNoise, nextCharacters };
}

export function handleOpenDoor(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "open_door" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const valid = validateDoorOpenRequest(state, command, ctx);
  if (!valid.ok) return { ok: false, state, errorCode: valid.errorCode, message: valid.message };
  const attemptState = prepareDoorAttemptState(state, ctx, valid);
  const { rng, rolls, opened, nextNoise, nextCharacters } = attemptState;
  if (!opened) {
    return buildFailedDoorAttemptResult({
      state,
      command,
      ctx,
      opener: valid.opener,
      actorZone: valid.actorZone,
      rolls,
      nextCharacters,
      nextNoise,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
    });
  }
  const openRes = executeDoorOpenTransition(state, command, ctx, valid);
  if (!openRes.ok) {
    return {
      ok: false,
      state,
      errorCode: openRes.errorCode ?? "INVALID_DOOR",
      message: openRes.errorMessage ?? "Não foi possível abrir a porta.",
    };
  }
  const syncedAfterOpen = syncNavigationEntities(
    openRes.state,
    nextCharacters,
    state.match.activePlayerId,
  );
  return finalizeOpenedDoor({
    state,
    command,
    ctx,
    valid,
    syncedAfterOpen,
    nextCharacters,
    nextNoise,
    rolls,
    rng,
  });
}
