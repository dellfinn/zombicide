import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
} from "../../types.ts";
import { consumeTypedFreeAction } from "../freeActions.ts";

export type DoorSpecialSkillRequest = Extract<
  SpecialSkillActionRequest,
  { skillId: "lock_it_down" | "break_in" }
>;

export function resolveDoorSpecialSkill(
  survivor: CharacterState,
  request: DoorSpecialSkillRequest,
): SpecialSkillActionResult {
  switch (request.skillId) {
    case "lock_it_down": {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INSUFFICIENT_ACTIONS",
          message: "Lock it down requer 1 Ação.",
        };
      }
      if (!request.doorCurrentlyOpen) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "DOOR_NOT_OPEN",
          message: "A porta precisa estar aberta para ser fechada com Lock it down.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          actionsRemaining: survivor.actionsRemaining - 1,
        },
        apCost: 1,
        closedDoorId: request.doorId,
      };
    }

    case "break_in": {
      if (request.prerequisitesMet === false) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "PREREQUISITES_NOT_MET",
          message: "Pré-requisitos da porta (ex.: objetivo colorido) ainda não foram atendidos.",
        };
      }
      const freeAttempt = consumeTypedFreeAction(survivor, "open_door");
      if (freeAttempt.ok) {
        return {
          ok: true,
          survivor: freeAttempt.survivor,
          apCost: 0,
          openedDoorId: request.doorId,
          makesNoise: false,
        };
      }
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INSUFFICIENT_ACTIONS",
          message: "Sem ação livre de abrir porta nem AP restante.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          actionsRemaining: survivor.actionsRemaining - 1,
        },
        apCost: 1,
        openedDoorId: request.doorId,
        makesNoise: false,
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
