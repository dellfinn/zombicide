import { findShortestPath, type ZoneId } from "../navigation/index.ts";
import { dispatchSoloCommand, getEquippedWeaponProfiles, getMovementCostForZone } from "./solo.ts";
import type { SoloCommand, SoloMatchState } from "./types.ts";

export interface MultiStepMovePlan {
  readonly ok: boolean;
  readonly commands: readonly SoloCommand[];
  readonly path: readonly ZoneId[];
  readonly stepsRequired: number;
  readonly totalApCost: number;
  readonly usesFreeMoveCount: number;
  readonly finalZoneId: ZoneId | null;
  readonly previewState?: SoloMatchState;
  readonly reasonCode?: string;
  readonly message: string;
}

export function resolvePlanCharacterId(state: SoloMatchState, characterId?: string): string {
  if (characterId !== undefined && characterId.length > 0) return characterId;
  const activeParticipant =
    state.match.participants.find((p) => p.playerId === state.match.activePlayerId) ??
    state.match.participants[0];
  return activeParticipant.characterId;
}

function failMovePlan(
  reasonCode: string,
  message: string,
  extra: Partial<MultiStepMovePlan> = {},
): MultiStepMovePlan {
  return {
    ok: false,
    commands: [],
    path: [],
    stepsRequired: 0,
    totalApCost: 0,
    usesFreeMoveCount: 0,
    finalZoneId: null,
    reasonCode,
    message,
    ...extra,
  };
}

export function hasOnlyMeleeWeaponsEquipped(state: SoloMatchState, characterId?: string): boolean {
  const charId = resolvePlanCharacterId(state, characterId);
  const profiles = getEquippedWeaponProfiles(
    state.match.inventories[charId],
    state.match.equipmentDeck.definitions,
    state.match.characterDefinitions[charId]?.bodySlotEquipmentId,
  );
  if (profiles.length === 0) return false;

  return profiles.every((profile) => {
    if (profile.kind !== "melee" || profile.maxRange > 0) return false;
    if (profile.profiles) {
      for (const [mode, modeProfile] of Object.entries(profile.profiles)) {
        if (modeProfile === undefined) continue;
        if (mode !== "melee" || modeProfile.maxRange > 0) return false;
      }
    }
    return true;
  });
}

function estimateRemainingMoveAp(
  workingState: SoloMatchState,
  stepZones: readonly ZoneId[],
  failedIdx: number,
  accumulatedAp: number,
  failedStepAp: number,
): number {
  let total = accumulatedAp + failedStepAp;
  for (let j = failedIdx + 1; j < stepZones.length; j += 1) {
    const fromZone = stepZones[j - 1];
    const zombiesInFrom = workingState.match.enemies.filter(
      (e) => e.health > 0 && e.zoneId === fromZone,
    ).length;
    total += 1 + zombiesInFrom;
  }
  return total;
}

function buildMoveStepFailure(
  state: SoloMatchState,
  workingState: SoloMatchState,
  charId: string,
  actorName: string,
  targetZoneId: ZoneId,
  path: readonly ZoneId[],
  stepZones: readonly ZoneId[],
  failedIdx: number,
  totalApCost: number,
  stepApCost: number,
  usesFreeMoveCount: number,
  stepRes: { readonly errorCode?: string; readonly message: string },
): MultiStepMovePlan {
  const estimatedTotal = estimateRemainingMoveAp(
    workingState,
    stepZones,
    failedIdx,
    totalApCost,
    stepApCost,
  );
  const availableAp = state.match.characters[charId].actionsRemaining;
  const message =
    stepRes.errorCode === "INSUFFICIENT_ACTIONS"
      ? `${actorName} precisa de ${estimatedTotal} PA para chegar até ${targetZoneId}, mas possui apenas ${availableAp} PA.`
      : stepRes.message;
  return failMovePlan(stepRes.errorCode ?? "INVALID_MOVE", message, {
    path,
    stepsRequired: stepZones.length,
    totalApCost: estimatedTotal,
    usesFreeMoveCount,
  });
}

function buildMoveSuccessPlan(
  workingState: SoloMatchState,
  charId: string,
  actorName: string,
  targetZoneId: ZoneId,
  path: readonly ZoneId[],
  commands: readonly SoloCommand[],
  totalApCost: number,
  usesFreeMoveCount: number,
): MultiStepMovePlan {
  const finalZoneId =
    workingState.match.navigation.entities[charId]?.zoneId ??
    workingState.match.characters[charId]?.zoneId ??
    targetZoneId;
  return {
    ok: true,
    commands,
    path,
    stepsRequired: commands.length,
    totalApCost,
    usesFreeMoveCount,
    finalZoneId,
    previewState: workingState,
    message: `${actorName} pode avançar ${commands.length} zona(s) até ${finalZoneId} (${totalApCost} PA).`,
  };
}

function simulateMoveSteps(
  state: SoloMatchState,
  charId: string,
  actorName: string,
  targetZoneId: ZoneId,
  path: readonly ZoneId[],
): MultiStepMovePlan {
  const stepZones = path.slice(1);
  const commands: SoloCommand[] = [];
  let workingState = state;
  let totalApCost = 0;
  let usesFreeMoveCount = 0;

  for (let i = 0; i < stepZones.length; i += 1) {
    const nextZone = stepZones[i];
    const hasSpeedBonus = (workingState.speedBonusMovesByChar[charId] ?? 0) > 0;
    const intermediateHasZombies = workingState.match.enemies.some(
      (e) => e.health > 0 && e.zoneId === nextZone,
    );
    const canSpeedTwoZones = hasSpeedBonus && i + 1 < stepZones.length && !intermediateHasZombies;
    const stepTargetZone = canSpeedTwoZones ? stepZones[i + 1] : nextZone;
    const stepCost = getMovementCostForZone(workingState, charId, stepTargetZone);
    const moveCommand: SoloCommand = canSpeedTwoZones
      ? { type: "move", targetZoneId: stepTargetZone, pathZoneIds: [nextZone, stepTargetZone] }
      : { type: "move", targetZoneId: stepTargetZone };
    const stepRes = dispatchSoloCommand(workingState, moveCommand);
    if (!stepRes.ok) {
      return buildMoveStepFailure(
        state,
        workingState,
        charId,
        actorName,
        targetZoneId,
        path,
        stepZones,
        i,
        totalApCost,
        stepCost.apCost,
        usesFreeMoveCount,
        stepRes,
      );
    }
    totalApCost += stepCost.apCost;
    if (stepCost.usesFreeMove) usesFreeMoveCount += 1;
    commands.push(moveCommand);
    workingState = stepRes.state;
    if (canSpeedTwoZones) i += 1;
    if (workingState.match.mission.status !== "in_progress") break;
  }

  return buildMoveSuccessPlan(
    workingState,
    charId,
    actorName,
    targetZoneId,
    path,
    commands,
    totalApCost,
    usesFreeMoveCount,
  );
}

export function planMultiStepMove(
  state: SoloMatchState,
  targetZoneId: ZoneId,
  characterId?: string,
): MultiStepMovePlan {
  const charId = resolvePlanCharacterId(state, characterId);
  const survivor = state.match.characters[charId];
  const actorName = state.match.characterDefinitions[charId]?.name ?? charId;

  if (state.match.mission.status !== "in_progress") {
    return failMovePlan("MATCH_ALREADY_ENDED", "A partida já foi encerrada.");
  }
  if (survivor === undefined || survivor.health <= 0) {
    return failMovePlan("INVALID_ACTOR", `${actorName} não pode se mover.`);
  }
  const originZone = state.match.navigation.entities[charId]?.zoneId ?? survivor.zoneId;
  if (originZone.length === 0 || originZone === targetZoneId) {
    return failMovePlan("SAME_ZONE", `${actorName} já está nesta zona.`, {
      path: originZone.length > 0 ? [originZone] : [],
      finalZoneId: originZone.length > 0 ? originZone : null,
    });
  }
  const shortest = findShortestPath(state.match.navigation.graph, originZone, targetZoneId);
  if (!shortest.reachable || shortest.path.length < 2) {
    return failMovePlan(
      "UNREACHABLE",
      `Não há caminho aberto até ${targetZoneId} (verifique portas fechadas ou obstáculos).`,
    );
  }
  return simulateMoveSteps(state, charId, actorName, targetZoneId, shortest.path);
}
