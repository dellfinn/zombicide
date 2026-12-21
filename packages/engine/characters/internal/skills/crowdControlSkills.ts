import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
} from "../../types.ts";
import { markUsedOncePerTurn } from "../helpers.ts";

export type CrowdControlSpecialSkillRequest = Extract<
  SpecialSkillActionRequest,
  { skillId: "shove" | "taunt" | "loud" }
>;

export function resolveCrowdControlSpecialSkill(
  survivor: CharacterState,
  request: CrowdControlSpecialSkillRequest,
): SpecialSkillActionResult {
  switch (request.skillId) {
    case "shove": {
      if (request.distance !== 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Shove empurra zumbis para uma zona a alcance 1.",
        };
      }
      if (!request.hasClearPath) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "PATH_BLOCKED",
          message: "Shove exige passagem livre entre as zonas.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "shove"),
        },
        apCost: 0,
        affectedZoneId: request.targetZoneId,
        pushedZombieCount: Math.max(0, request.zombiesInCurrentZone),
      };
    }

    case "taunt": {
      if (!request.hasLineOfSight) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "NO_LINE_OF_SIGHT",
          message: "Taunt exige Linha de Visão até a zona alvo.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "taunt"),
        },
        apCost: 0,
        affectedZoneId: request.targetZoneId,
        tauntedZombieCount: Math.max(0, request.zombiesInTargetZone),
      };
    }

    case "loud": {
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "loud"),
        },
        apCost: 0,
        loudZoneId: survivor.zoneId,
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
