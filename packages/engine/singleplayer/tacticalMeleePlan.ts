import { canUseTypedFreeAction, getSurvivorFreeActions } from "../characters/index.ts";
import type { ZoneId } from "../navigation/index.ts";
import { getValidAttackTargetIds } from "./solo.ts";
import {
  hasOnlyMeleeWeaponsEquipped,
  planMultiStepMove,
  resolvePlanCharacterId,
} from "./tacticalMovePlan.ts";
import type { SoloCommand, SoloMatchState } from "./types.ts";

export interface MeleeChargeAndAttackPlan {
  readonly ok: boolean;
  readonly commands: readonly SoloCommand[];
  readonly path: readonly ZoneId[];
  readonly moveSteps: number;
  readonly moveApCost: number;
  readonly attackApCost: number;
  readonly totalApCost: number;
  readonly targetZoneId: ZoneId | null;
  readonly targetEnemyId: string;
  readonly reasonCode?: string;
  readonly message: string;
}

function failMeleePlan(
  targetEnemyId: string,
  reasonCode: string,
  message: string,
  extra: Partial<MeleeChargeAndAttackPlan> = {},
): MeleeChargeAndAttackPlan {
  return {
    ok: false,
    commands: [],
    path: [],
    moveSteps: 0,
    moveApCost: 0,
    attackApCost: 0,
    totalApCost: 0,
    targetZoneId: null,
    targetEnemyId,
    reasonCode,
    message,
    ...extra,
  };
}

function finalizeMeleeChargePlan(
  state: SoloMatchState,
  charId: string,
  actorName: string,
  targetEnemyId: string,
  enemyZoneId: ZoneId,
  stateAfterMove: SoloMatchState,
  moveCommands: readonly SoloCommand[],
  movePath: readonly ZoneId[],
  moveSteps: number,
  moveApCost: number,
): MeleeChargeAndAttackPlan {
  const survivorAfterMove = stateAfterMove.match.characters[charId];
  const hasFreeMelee =
    survivorAfterMove !== undefined &&
    canUseTypedFreeAction(getSurvivorFreeActions(survivorAfterMove), "melee");
  const attackApCost = hasFreeMelee ? 0 : 1;
  const baseMeta = { path: movePath, moveSteps, moveApCost, targetZoneId: enemyZoneId };

  if (
    survivorAfterMove === undefined ||
    (!hasFreeMelee && survivorAfterMove.actionsRemaining < 1)
  ) {
    const avail = state.match.characters[charId].actionsRemaining;
    return failMeleePlan(
      targetEnemyId,
      "INSUFFICIENT_ACTIONS_FOR_ATTACK",
      `${actorName} precisa de ${moveApCost + 1} PA para avançar até ${enemyZoneId} e atacar (possui ${avail} PA).`,
      { ...baseMeta, attackApCost: 1, totalApCost: moveApCost + 1 },
    );
  }
  if (!getValidAttackTargetIds(stateAfterMove, charId).includes(targetEnemyId)) {
    return failMeleePlan(
      targetEnemyId,
      "TARGET_OUT_OF_RANGE",
      `${actorName} não consegue atingir este alvo em combate corpo a corpo.`,
      { ...baseMeta, attackApCost, totalApCost: moveApCost + attackApCost },
    );
  }
  return {
    ok: true,
    commands: [...moveCommands, { type: "attack", targetEnemyId, attackMode: "melee" }],
    ...baseMeta,
    attackApCost,
    totalApCost: moveApCost + attackApCost,
    targetEnemyId,
    message: `${actorName} avança ${moveSteps} zona(s) até ${enemyZoneId} e ataca (${moveApCost + attackApCost} PA).`,
  };
}

function validateMeleeChargeInput(
  state: SoloMatchState,
  charId: string,
  actorName: string,
  targetEnemyId: string,
) {
  if (state.match.mission.status !== "in_progress") {
    return {
      ok: false as const,
      error: failMeleePlan(targetEnemyId, "MATCH_ALREADY_ENDED", "A partida já foi encerrada."),
    };
  }
  if (!hasOnlyMeleeWeaponsEquipped(state, charId)) {
    return {
      ok: false as const,
      error: failMeleePlan(
        targetEnemyId,
        "NOT_MELEE_ONLY",
        "Este zumbi está fora do alcance ou sem linha de visão da arma equipada.",
      ),
    };
  }
  const enemy = state.match.enemies.find((e) => e.id === targetEnemyId && e.health > 0);
  if (!enemy) {
    return {
      ok: false as const,
      error: failMeleePlan(targetEnemyId, "TARGET_NOT_FOUND", "Alvo selecionado não encontrado."),
    };
  }
  const survivor = state.match.characters[charId];
  const originZone = state.match.navigation.entities[charId]?.zoneId ?? survivor?.zoneId;
  if (
    originZone === undefined ||
    originZone.length === 0 ||
    survivor === undefined ||
    survivor.health <= 0
  ) {
    return {
      ok: false as const,
      error: failMeleePlan(targetEnemyId, "INVALID_ACTOR", `${actorName} não pode atacar agora.`, {
        targetZoneId: enemy.zoneId,
      }),
    };
  }
  return { ok: true as const, enemy, originZone };
}

export function planMeleeChargeAndAttack(
  state: SoloMatchState,
  targetEnemyId: string,
  characterId?: string,
): MeleeChargeAndAttackPlan {
  const charId = resolvePlanCharacterId(state, characterId);
  const actorName = state.match.characterDefinitions[charId]?.name ?? charId;
  const validated = validateMeleeChargeInput(state, charId, actorName, targetEnemyId);
  if (!validated.ok) return validated.error;
  const { enemy, originZone } = validated;

  if (originZone === enemy.zoneId) {
    return finalizeMeleeChargePlan(
      state,
      charId,
      actorName,
      targetEnemyId,
      enemy.zoneId,
      state,
      [],
      [originZone],
      0,
      0,
    );
  }
  const movePlan = planMultiStepMove(state, enemy.zoneId, charId);
  if (!movePlan.ok || !movePlan.previewState) {
    return failMeleePlan(targetEnemyId, movePlan.reasonCode ?? "UNREACHABLE", movePlan.message, {
      path: movePlan.path,
      moveSteps: movePlan.stepsRequired,
      moveApCost: movePlan.totalApCost,
      attackApCost: 1,
      totalApCost: movePlan.totalApCost + 1,
      targetZoneId: enemy.zoneId,
    });
  }
  return finalizeMeleeChargePlan(
    state,
    charId,
    actorName,
    targetEnemyId,
    enemy.zoneId,
    movePlan.previewState,
    movePlan.commands,
    movePlan.path,
    movePlan.stepsRequired,
    movePlan.totalApCost,
  );
}
