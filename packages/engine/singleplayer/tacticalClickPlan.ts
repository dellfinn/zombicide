import type { ZoneId } from "../navigation/index.ts";
import { dispatchSoloCommand, getValidAttackTargetIds } from "./solo.ts";
import { planMeleeChargeAndAttack, type MeleeChargeAndAttackPlan } from "./tacticalMeleePlan.ts";
import {
  hasOnlyMeleeWeaponsEquipped,
  planMultiStepMove,
  resolvePlanCharacterId,
  type MultiStepMovePlan,
} from "./tacticalMovePlan.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "./types.ts";

export {
  hasOnlyMeleeWeaponsEquipped,
  planMeleeChargeAndAttack,
  planMultiStepMove,
  type MeleeChargeAndAttackPlan,
  type MultiStepMovePlan,
};

export interface MoveAndPickupObjectivePlan {
  readonly ok: boolean;
  readonly commands: readonly SoloCommand[];
  readonly path: readonly ZoneId[];
  readonly moveSteps: number;
  readonly moveApCost: number;
  readonly pickupApCost: number;
  readonly totalApCost: number;
  readonly willPickup: boolean;
  readonly targetZoneId: ZoneId | null;
  readonly objectiveId: string;
  readonly reasonCode?: string;
  readonly message: string;
}

export interface SoloCommandSequenceStep {
  readonly command: SoloCommand;
  readonly prevState: SoloMatchState;
  readonly result: SoloCommandResult;
}

export interface SoloCommandSequenceExecution {
  readonly ok: boolean;
  readonly steps: readonly SoloCommandSequenceStep[];
  readonly finalState: SoloMatchState;
  readonly failedStep?: SoloCommandSequenceStep;
}

function failObjectivePlan(
  objectiveId: string,
  reasonCode: string,
  message: string,
  extra: Partial<MoveAndPickupObjectivePlan> = {},
): MoveAndPickupObjectivePlan {
  return {
    ok: false,
    commands: [],
    path: [],
    moveSteps: 0,
    moveApCost: 0,
    pickupApCost: 0,
    totalApCost: 0,
    willPickup: false,
    targetZoneId: null,
    objectiveId,
    reasonCode,
    message,
    ...extra,
  };
}

function buildMoveThenPickupPlan(
  state: SoloMatchState,
  charId: string,
  actorName: string,
  objectiveId: string,
  tokenZoneId: ZoneId,
): MoveAndPickupObjectivePlan {
  const movePlan = planMultiStepMove(state, tokenZoneId, charId);
  if (!movePlan.ok || !movePlan.previewState) {
    return failObjectivePlan(objectiveId, movePlan.reasonCode ?? "UNREACHABLE", movePlan.message, {
      path: movePlan.path,
      moveSteps: movePlan.stepsRequired,
      moveApCost: movePlan.totalApCost,
      pickupApCost: 1,
      totalApCost: movePlan.totalApCost + 1,
      targetZoneId: tokenZoneId,
    });
  }
  const afterChar = movePlan.previewState.match.characters[charId];
  const willPickup =
    movePlan.previewState.match.mission.status === "in_progress" &&
    (afterChar?.actionsRemaining ?? 0) >= 1;
  const pickupApCost = willPickup ? 1 : 0;
  const totalApCost = movePlan.totalApCost + pickupApCost;
  const commands: readonly SoloCommand[] = willPickup
    ? [...movePlan.commands, { type: "pickup_objective", objectiveId }]
    : movePlan.commands;
  const message = willPickup
    ? `${actorName} avança ${movePlan.stepsRequired} zona(s) até ${tokenZoneId} e coleta o objetivo (${totalApCost} PA).`
    : `${actorName} avança ${movePlan.stepsRequired} zona(s) até ${tokenZoneId} (${totalApCost} PA).`;
  return {
    ok: true,
    commands,
    path: movePlan.path,
    moveSteps: movePlan.stepsRequired,
    moveApCost: movePlan.totalApCost,
    pickupApCost,
    totalApCost,
    willPickup,
    targetZoneId: tokenZoneId,
    objectiveId,
    message,
  };
}

function buildImmediatePickupPlan(
  actorName: string,
  objectiveId: string,
  originZone: ZoneId,
  actionsRemaining: number,
): MoveAndPickupObjectivePlan {
  if (actionsRemaining < 1) {
    return failObjectivePlan(
      objectiveId,
      "INSUFFICIENT_ACTIONS",
      `${actorName} não tem ações restantes para coletar o objetivo.`,
      { path: [originZone], pickupApCost: 1, totalApCost: 1, targetZoneId: originZone },
    );
  }
  return {
    ok: true,
    commands: [{ type: "pickup_objective", objectiveId }],
    path: [originZone],
    moveSteps: 0,
    moveApCost: 0,
    pickupApCost: 1,
    totalApCost: 1,
    willPickup: true,
    targetZoneId: originZone,
    objectiveId,
    message: `${actorName} coleta o objetivo (1 PA).`,
  };
}

/**
 * Planeja mover o sobrevivente ativo até a zona de um token de objetivo (adjacente ou
 * multi-zona) e, se ainda restar ao menos 1 PA após chegar, já coletá-lo em 1 clique.
 */
export function planMoveAndPickupObjective(
  state: SoloMatchState,
  objectiveId: string,
  characterId?: string,
): MoveAndPickupObjectivePlan {
  const charId = resolvePlanCharacterId(state, characterId);
  const survivor = state.match.characters[charId];
  const actorName = state.match.characterDefinitions[charId]?.name ?? charId;

  if (state.match.mission.status !== "in_progress") {
    return failObjectivePlan(objectiveId, "MATCH_ALREADY_ENDED", "A partida já foi encerrada.");
  }
  if (survivor === undefined || survivor.health <= 0) {
    return failObjectivePlan(
      objectiveId,
      "INVALID_ACTOR",
      `${actorName} não pode coletar objetivos agora.`,
    );
  }
  const token = state.match.mission.objectiveTokens?.[objectiveId];
  if (token === undefined || token.taken) {
    return failObjectivePlan(
      objectiveId,
      "INVALID_OBJECTIVE",
      "Este objetivo não está mais disponível.",
    );
  }
  const originZone = state.match.navigation.entities[charId]?.zoneId ?? survivor.zoneId;
  if (originZone.length === 0) {
    return failObjectivePlan(
      objectiveId,
      "INVALID_ZONE",
      `${actorName} não está em uma zona válida.`,
      { targetZoneId: token.zoneId },
    );
  }
  if (originZone !== token.zoneId) {
    return buildMoveThenPickupPlan(state, charId, actorName, objectiveId, token.zoneId);
  }
  return buildImmediatePickupPlan(actorName, objectiveId, originZone, survivor.actionsRemaining);
}

export interface InteractableEnemyOptions {
  readonly characterId?: string;
  readonly mode?: "inspect" | "move" | "attack" | "door" | "skill";
  readonly skillTargetZoneIds?: readonly ZoneId[] | ReadonlySet<ZoneId>;
}

/**
 * Retorna os IDs dos inimigos vivos que o sobrevivente ativo pode de fato
 * clicar/atacar neste momento.
 */
export function getInteractableEnemyIds(
  state: SoloMatchState,
  options: InteractableEnemyOptions = {},
): readonly string[] {
  if (state.match.mission.status !== "in_progress") return [];
  const charId = resolvePlanCharacterId(state, options.characterId);
  const mode = options.mode ?? "move";
  if (mode === "door") return [];

  if (mode === "skill") {
    const zoneSet =
      options.skillTargetZoneIds instanceof Set
        ? options.skillTargetZoneIds
        : new Set(options.skillTargetZoneIds ?? []);
    return state.match.enemies
      .filter((enemy) => enemy.health > 0 && zoneSet.has(enemy.zoneId))
      .map((enemy) => enemy.id);
  }

  const validDirect = getValidAttackTargetIds(state, charId);
  if (mode === "attack" || mode === "inspect") return validDirect;

  const ids = new Set<string>(validDirect);
  if (hasOnlyMeleeWeaponsEquipped(state, charId)) {
    for (const enemy of state.match.enemies) {
      if (enemy.health <= 0 || ids.has(enemy.id)) continue;
      if (planMeleeChargeAndAttack(state, enemy.id, charId).ok) ids.add(enemy.id);
    }
  }
  return [...ids];
}

/**
 * Executa uma sequência de comandos solo de forma pura e determinística, parando
 * imediatamente se algum comando falhar ou se a partida encerrar.
 */
export function executeSoloCommandSequence(
  initialState: SoloMatchState,
  commands: readonly SoloCommand[],
): SoloCommandSequenceExecution {
  const steps: SoloCommandSequenceStep[] = [];
  let currentState = initialState;

  for (const command of commands) {
    const prevState = currentState;
    const result = dispatchSoloCommand(prevState, command);
    const step: SoloCommandSequenceStep = { command, prevState, result };
    steps.push(step);
    if (!result.ok) {
      return { ok: false, steps, finalState: prevState, failedStep: step };
    }
    currentState = result.state;
    if (currentState.match.mission.status !== "in_progress") break;
  }
  return { ok: true, steps, finalState: currentState };
}
