import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
} from "../../types.ts";
import { markUsedOncePerTurn } from "../helpers.ts";

export type SupportSpecialSkillRequest = Extract<
  SpecialSkillActionRequest,
  { skillId: "born_leader" | "lifesaver" | "medic" | "transmutation" | "is_that_all_youve_got" }
>;

export function resolveSupportSpecialSkill(
  survivor: CharacterState,
  request: SupportSpecialSkillRequest,
): SpecialSkillActionResult {
  switch (request.skillId) {
    case "born_leader": {
      if (request.allySurvivorId === survivor.characterId) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_TARGET",
          message: "Born leader deve doar a ação livre para outro sobrevivente.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "born_leader"),
        },
        apCost: 0,
        allyGrantedBonusAction: request.allySurvivorId,
      };
    }

    case "lifesaver": {
      if (request.distance !== 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "INVALID_DISTANCE",
          message: "Lifesaver alcança apenas zonas a distância 1.",
        };
      }
      if (!request.hasClearPath || request.involvesVault === true) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "PATH_BLOCKED",
          message: "Lifesaver exige caminho livre e não pode extrair de/para Cofres (Vaults).",
        };
      }
      if (request.zombiesInSourceZone < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "TARGET_ZONE_HAS_NO_ZOMBIES",
          message: "Lifesaver só pode ser usado em zonas contendo pelo menos 1 zumbi.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "lifesaver"),
        },
        apCost: 0,
        affectedZoneId: request.sourceZoneId,
        rescuedSurvivorIds: [...request.rescuedSurvivorIds],
      };
    }

    case "medic": {
      if (!request.sameZone) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "NOT_SAME_ZONE",
          message: "Medic exige que o alvo esteja na mesma zona.",
        };
      }
      if (request.targetWounds < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "TARGET_UNINJURED",
          message: "O sobrevivente alvo não possui ferimentos para curar.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "medic"),
        },
        apCost: 0,
        healedSurvivorId: request.targetSurvivorId,
        healedWounds: 1,
      };
    }

    case "transmutation": {
      if (!request.discardedEquipmentId) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: "NO_EQUIPMENT_SPECIFIED",
          message: "Transmutation requer descartar uma carta de equipamento.",
        };
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, "transmutation"),
        },
        apCost: 0,
        drawReplacementEquipment: true,
      };
    }

    case "is_that_all_youve_got": {
      const negatedWounds = Math.min(
        request.discardedEquipmentIds.length,
        Math.max(0, request.incomingWounds),
      );
      return {
        ok: true,
        survivor,
        apCost: 0,
        negatedWounds,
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
