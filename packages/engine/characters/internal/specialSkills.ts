import { getSkillMetadata } from "../skills-registry.ts";
import type {
  CharacterState,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
} from "../types.ts";
import { hasSkill, hasUsedOncePerTurn } from "./helpers.ts";
import { resolveCrowdControlSpecialSkill } from "./skills/crowdControlSkills.ts";
import { resolveDoorSpecialSkill } from "./skills/doorSkills.ts";
import { BLOODLUST_FREE_ACTION_MAP, resolveMovementSpecialSkill } from "./skills/movementSkills.ts";
import { resolveSupportSpecialSkill } from "./skills/supportSkills.ts";

export {
  BLOODLUST_FREE_ACTION_MAP,
  resolveCrowdControlSpecialSkill,
  resolveDoorSpecialSkill,
  resolveMovementSpecialSkill,
  resolveSupportSpecialSkill,
};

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
