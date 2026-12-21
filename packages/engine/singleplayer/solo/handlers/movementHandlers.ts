import {
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  getSurvivorFreeActions,
  type CharacterState,
} from "../../../characters/index.ts";
import { evaluateMissionOutcome } from "../../../missions/index.ts";
import {
  moveEntity,
  traceMultiZoneMove,
  type NavigationState,
  type ZoneId,
} from "../../../navigation/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { getMovementCostForZone } from "../queries.ts";
import { addNoise, syncMissionSurvivors, syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";

export { handleOpenDoor } from "./movementDoorHandler.ts";
export { handleSelectActiveSurvivor } from "./movementSelectHandler.ts";
export { handlePickupObjective } from "./movementObjectiveHandlers.ts";
export {
  handleEscapeExit,
  handleInteract,
  handlePickupVaultArtifact,
} from "./movementVaultExitHandlers.ts";

function resolveMoveDestination(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "move" }>,
  activeCharId: string,
  originZone: ZoneId,
  apCost: number,
  syncedNav: NavigationState,
):
  | {
      readonly finalZoneId: ZoneId;
      readonly stoppedByZombie: boolean;
      readonly nextNavBase: NavigationState;
    }
  | { readonly errorCode: string; readonly message: string } {
  if (command.pathZoneIds !== undefined && command.pathZoneIds.length > 0) {
    const zombieZones = new Set<ZoneId>(
      state.match.enemies.filter((e) => e.health > 0).map((e) => e.zoneId),
    );
    const trace = traceMultiZoneMove(syncedNav.graph, originZone, command.pathZoneIds, zombieZones);
    if (trace.stepsTaken === 0) {
      return { errorCode: "INVALID_MOVE", message: "Caminho multi-zona inválido ou bloqueado." };
    }
    return {
      finalZoneId: trace.stoppedZoneId,
      stoppedByZombie: trace.stoppedByZombie,
      nextNavBase: syncedNav,
    };
  }
  const res = moveEntity(
    syncedNav,
    {
      commandId: `solo-move-${state.match.revision + 1}`,
      entityId: activeCharId,
      playerId: state.match.activePlayerId,
      targetZoneId: command.targetZoneId,
    },
    { defaultCost: apCost },
  );
  if (!res.ok) {
    return {
      errorCode: res.errorCode ?? "INVALID_MOVE",
      message: res.errorMessage ?? "Movimento inválido.",
    };
  }
  return { finalZoneId: command.targetZoneId, stoppedByZombie: false, nextNavBase: res.state };
}

function consumeMoveBonusResources(
  state: SoloMatchState,
  activeCharId: string,
  activeChar: CharacterState,
  updatedChar: CharacterState,
  usesFreeMove: boolean,
) {
  let nextChar = updatedChar;
  let nextSpeedBonus = state.speedBonusMovesByChar;
  let nextFreeMoveUsed = state.match.freeMoveUsedByChar;
  if (!usesFreeMove) return { nextChar, nextSpeedBonus, nextFreeMoveUsed };

  if ((state.speedBonusMovesByChar[activeCharId] ?? 0) > 0) {
    nextSpeedBonus = {
      ...state.speedBonusMovesByChar,
      [activeCharId]: Math.max(0, (state.speedBonusMovesByChar[activeCharId] ?? 1) - 1),
    };
  } else if ((activeChar.pendingHitAndRunMoves ?? 0) > 0) {
    nextChar = {
      ...nextChar,
      pendingHitAndRunMoves: Math.max(0, (nextChar.pendingHitAndRunMoves ?? 1) - 1),
    };
  } else if (canUseTypedFreeAction(getSurvivorFreeActions(activeChar), "move")) {
    const consumed = consumeTypedFreeAction(nextChar, "move");
    if (consumed.ok) nextChar = consumed.survivor;
    nextFreeMoveUsed = { ...state.match.freeMoveUsedByChar, [activeCharId]: true };
  } else {
    nextFreeMoveUsed = { ...state.match.freeMoveUsedByChar, [activeCharId]: true };
  }
  return { nextChar, nextSpeedBonus, nextFreeMoveUsed };
}

function finalizeMoveSuccess(params: {
  readonly state: SoloMatchState;
  readonly ctx: SoloCommandContext;
  readonly finalZoneId: ZoneId;
  readonly stoppedByZombie: boolean;
  readonly nextNavBase: NavigationState;
  readonly spent: number;
  readonly usesFreeMove: boolean;
}): SoloCommandResult {
  const { state, ctx, finalZoneId, stoppedByZombie, nextNavBase, spent, usesFreeMove } = params;
  const { activeCharId, activeChar, actorName } = ctx;
  const baseChar: CharacterState = {
    ...activeChar,
    zoneId: finalZoneId,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - spent),
  };
  const bonus = consumeMoveBonusResources(state, activeCharId, activeChar, baseChar, usesFreeMove);
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: bonus.nextChar,
  };
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(nextNavBase, nextCharacters, state.match.activePlayerId),
    characters: nextCharacters,
    freeMoveUsedByChar: bonus.nextFreeMoveUsed,
  };
  const outcome = evaluateMissionOutcome(
    nextMatchBase.missionDefinition,
    syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens),
    false,
  );
  const stopNote = stoppedByZombie ? " (parou ao entrar em zona com zumbis)" : "";
  const suffix =
    outcome.state.status === "victory"
      ? ` Vitória: ${outcome.state.outcomeReason ?? "Missão concluída!"}`
      : "";
  const costLabel = usesFreeMove && spent === 0 ? "movimento gratuito" : `-${spent} ação`;
  return {
    ok: true,
    state: {
      ...state,
      speedBonusMovesByChar: bonus.nextSpeedBonus,
      freeReorganizeAllowedForCharId: null,
      match: { ...nextMatchBase, mission: outcome.state },
    },
    message: `${actorName} moveu para ${finalZoneId}${stopNote} (${costLabel}).${suffix}`,
  };
}

export function handleMove(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "move" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const originZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const moveCost = getMovementCostForZone(state, activeCharId, command.targetZoneId);
  if (activeChar.actionsRemaining < moveCost.apCost) {
    const reason =
      moveCost.zombiePenalty > 0
        ? `${actorName} precisa de ${moveCost.apCost} PA para sair desta zona (${moveCost.zombiePenalty} zumbi(s) bloqueando), mas possui apenas ${activeChar.actionsRemaining} PA.`
        : `${actorName} não tem ações restantes neste turno.`;
    return { ok: false, state, errorCode: "INSUFFICIENT_ACTIONS", message: reason };
  }
  const syncedNav = syncNavigationEntities(
    state.match.navigation,
    state.match.characters,
    state.match.activePlayerId,
  );
  const dest = resolveMoveDestination(
    state,
    command,
    activeCharId,
    originZone,
    moveCost.apCost,
    syncedNav,
  );
  if ("errorCode" in dest) {
    return { ok: false, state, errorCode: dest.errorCode, message: dest.message };
  }
  return finalizeMoveSuccess({
    state,
    ctx,
    finalZoneId: dest.finalZoneId,
    stoppedByZombie: dest.stoppedByZombie,
    nextNavBase: dest.nextNavBase,
    spent: Math.max(0, moveCost.apCost),
    usesFreeMove: moveCost.usesFreeMove,
  });
}

export function handleMakeNoise(state: SoloMatchState, ctx: SoloCommandContext): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para fazer barulho.`,
    };
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  };
  return {
    ok: true,
    state: {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        characters: nextCharacters,
        noiseByZone: addNoise(state.match.noiseByZone, actorZone, 1),
      },
    },
    message: `${actorName} fez barulho na zona ${actorZone} (-1 ação).`,
  };
}
