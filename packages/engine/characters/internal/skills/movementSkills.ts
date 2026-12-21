import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
  TypedFreeActionKind,
} from "../../types.ts";
import { markUsedOncePerTurn } from "../helpers.ts";

export const BLOODLUST_FREE_ACTION_MAP: Readonly<
  Record<
    "bloodlust_melee" | "bloodlust_ranged" | "bloodlust_magic" | "bloodlust_combat",
    TypedFreeActionKind
  >
> = {
  bloodlust_melee: "melee",
  bloodlust_ranged: "ranged",
  bloodlust_magic: "magic",
  bloodlust_combat: "combat",
};

export type MovementSpecialSkillRequest = Extract<
  SpecialSkillActionRequest,
  {
    skillId:
      | "bloodlust_melee"
      | "bloodlust_ranged"
      | "bloodlust_magic"
      | "bloodlust_combat"
      | "charge"
      | "sprint"
      | "jump";
  }
>;

export function resolveMovementSpecialSkill(
  survivor: CharacterState,
  request: MovementSpecialSkillRequest,
): SpecialSkillActionResult {
  switch (request.skillId) {
    case "bloodlust_melee":
    case "bloodlust_ranged":
    case "bloodlust_magic":
    case "bloodlust_combat": {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INSUFFICIENT_ACTIONS",
          message: "Bloodlust requer 1 Ação (AP).",
        };
      }
      if (request.distance < 1 || request.distance > 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Bloodlust permite mover 1 ou 2 zonas.",
        };
      }
      if (request.targetZoneZombieCount < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "TARGET_ZONE_HAS_NO_ZOMBIES",
          message: "Bloodlust exige que a zona de destino contenha pelo menos 1 zumbi.",
        };
      }
      const grantedFreeAction = BLOODLUST_FREE_ACTION_MAP[request.skillId];
      const currentFree = survivor.typedFreeActionsRemaining?.[grantedFreeAction] ?? 0;
      const nextSurvivor: CharacterState = {
        ...survivor,
        zoneId: request.targetZoneId,
        actionsRemaining: survivor.actionsRemaining - 1,
        typedFreeActionsRemaining: {
          ...survivor.typedFreeActionsRemaining,
          [grantedFreeAction]: currentFree + 1,
        },
      };
      return {
        ok: true,
        survivor: nextSurvivor,
        apCost: 1,
        movedToZoneId: request.targetZoneId,
        grantedFreeAction,
      };
    }

    case "charge": {
      if (request.distance < 1 || request.distance > 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Charge permite mover 1 ou 2 zonas.",
        };
      }
      if (request.targetZoneZombieCount < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "TARGET_ZONE_HAS_NO_ZOMBIES",
          message: "Charge exige destino com pelo menos 1 zumbi.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
        },
        apCost: 0,
        movedToZoneId: request.targetZoneId,
      };
    }

    case "sprint": {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INSUFFICIENT_ACTIONS",
          message: "Sprint requer 1 Ação de Movimento.",
        };
      }
      if (request.distance < 2 || request.distance > 3) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Sprint move 2 ou 3 zonas em 1 ação.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
          actionsRemaining: survivor.actionsRemaining - 1,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "sprint"),
        },
        apCost: 1,
        movedToZoneId: request.targetZoneId,
      };
    }

    case "jump": {
      const exitPenalty = Math.max(0, request.startingZoneZombieCount ?? 0);
      const requiredAp = 1 + exitPenalty;
      if (survivor.actionsRemaining < requiredAp) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INSUFFICIENT_ACTIONS",
          message: `Jump requer ${requiredAp} AP (1 base + ${exitPenalty} penalidade de zumbis).`,
        };
      }
      if (request.distance !== 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Jump move exatamente 2 zonas, pulando a zona intermediária.",
        };
      }
      if (!request.hasLineOfSight) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "NO_LINE_OF_SIGHT",
          message: "Jump exige Linha de Visão até a zona de destino.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
          actionsRemaining: survivor.actionsRemaining - requiredAp,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "jump"),
        },
        apCost: requiredAp,
        movedToZoneId: request.targetZoneId,
      };
    }
  }
  return {
    ok: false,
    survivor,
    apCost: 0,
    errorCode: "UNSUPPORTED_SKILL",
    message: "Skill não suportada.",
  };
}
