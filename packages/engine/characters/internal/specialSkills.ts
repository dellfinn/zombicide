/* oxlint-disable max-lines, max-lines-per-function -- Despachante puro de ações especiais de skills do glossário Black Plague */
import { getSkillMetadata } from "../skills-registry.ts";
import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
  TypedFreeActionKind,
} from "../types.ts";
import { consumeTypedFreeAction } from "./freeActions.ts";
import { hasSkill, hasUsedOncePerTurn, markUsedOncePerTurn } from "./helpers.ts";

const BLOODLUST_FREE_ACTION_MAP: Readonly<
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

function resolveMovementSpecialSkill(
  survivor: CharacterState,
  request: Extract<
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
  >,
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

function resolveCrowdControlSpecialSkill(
  survivor: CharacterState,
  request: Extract<SpecialSkillActionRequest, { skillId: "shove" | "taunt" | "loud" }>,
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

function resolveSupportSpecialSkill(
  survivor: CharacterState,
  request: Extract<
    SpecialSkillActionRequest,
    { skillId: "born_leader" | "lifesaver" | "medic" | "transmutation" | "is_that_all_youve_got" }
  >,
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

function resolveDoorSpecialSkill(
  survivor: CharacterState,
  request: Extract<SpecialSkillActionRequest, { skillId: "lock_it_down" | "break_in" }>,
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

/**
 * Resolve ações especiais ativadas por skills do glossário Black Plague de forma
 * 100% pura e determinística.
 */
export function resolveSpecialSkillAction(
  survivor: CharacterState,
  request: SpecialSkillActionRequest,
): SpecialSkillActionResult {
  if (!hasSkill(survivor, request.skillId)) {
    return {
      ok: false,
      survivor,
      apCost: 0,
      errorCode: "SKILL_NOT_UNLOCKED",
      message: `Sobrevivente "${survivor.characterId}" não possui a skill "${request.skillId}".`,
    };
  }

  const meta = getSkillMetadata(request.skillId);
  if (meta?.oncePerTurn === true && hasUsedOncePerTurn(survivor, request.skillId)) {
    return {
      ok: false,
      survivor,
      apCost: 0,
      errorCode: "SKILL_ALREADY_USED_THIS_TURN",
      message: `A skill "${meta.name}" só pode ser usada uma vez por turno.`,
    };
  }

  switch (request.skillId) {
    case "bloodlust_melee":
    case "bloodlust_ranged":
    case "bloodlust_magic":
    case "bloodlust_combat":
    case "charge":
    case "sprint":
    case "jump":
      return resolveMovementSpecialSkill(survivor, request);

    case "shove":
    case "taunt":
    case "loud":
      return resolveCrowdControlSpecialSkill(survivor, request);

    case "born_leader":
    case "lifesaver":
    case "medic":
    case "transmutation":
    case "is_that_all_youve_got":
      return resolveSupportSpecialSkill(survivor, request);

    case "lock_it_down":
    case "break_in":
      return resolveDoorSpecialSkill(survivor, request);
  }
  return {
    ok: false,
    survivor,
    apCost: 0,
    errorCode: "UNSUPPORTED_SKILL",
    message: "Skill não suportada.",
  };
}
