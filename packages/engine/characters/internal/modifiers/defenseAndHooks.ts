import { isKnownSkillId } from "../../skills-registry.ts";
import type {
  AfterAttackHookInput,
  AfterAttackHookResult,
  CharacterState,
  DefenseModifierContext,
  SkillId,
  SurvivorDefenseModifiers,
} from "../../types.ts";
import { hasSkill } from "../helpers.ts";
import { getSurvivorCombatModifiers } from "./offenseModifiers.ts";

/**
 * Calcula todos os modificadores puros de defesa de um sobrevivente:
 * - Iron Hide: Armor roll 5+ sem armadura, ou +1 em cada dado de Armor roll com armadura (máx 6).
 * - Tough: ignora o 1º ferimento de um único zumbi em cada Zombies' Phase.
 * - Low Profile: imune a Friendly Fire de Ranged/Magic (exceto Dragon Fire).
 * - Is That All You've Got?: descarta equipamentos para negar ferimentos 1-para-1.
 * - Ironclad: imune a ferimentos de um tipo específico de zumbi.
 * - Regeneration: cura todos os ferimentos no fim da rodada se não eliminado.
 * - Rotten: ignorado por zumbis enquanto a ficha Rotten estiver ativa.
 */
export function getSurvivorDefenseModifiers(
  survivor: CharacterState,
  context: DefenseModifierContext = {},
): SurvivorDefenseModifiers {
  const hasArmor =
    context.hasEquippedArmor ??
    (context.equippedArmorTarget !== undefined && context.equippedArmorTarget !== null);
  const armorNegatedBySource = context.isAbomination === true || context.isDragonFire === true;
  const hasIronHide = hasSkill(survivor, "iron_hide");

  let baseArmorTarget: number | null = hasArmor ? (context.equippedArmorTarget ?? null) : null;
  let armorRollBonus = 0;

  if (hasIronHide && !armorNegatedBySource) {
    if (!hasArmor) {
      baseArmorTarget = 5;
    } else {
      armorRollBonus = 1;
    }
  } else if (armorNegatedBySource) {
    baseArmorTarget = null;
    armorRollBonus = 0;
  }

  const canNegateWoundByDiscardingEquipment =
    hasSkill(survivor, "is_that_all_youve_got") && context.isDragonFire !== true;
  const availableCards = Math.max(0, context.availableDiscardableEquipmentCount ?? 0);
  const incomingWounds = Math.max(0, context.incomingWounds ?? 0);
  const maxWoundsNegatableByDiscard = canNegateWoundByDiscardingEquipment
    ? Math.min(availableCards, incomingWounds || availableCards)
    : 0;

  const immuneToZombieTypes: string[] = [];
  const ironcladTarget = survivor.skillParameters?.ironclad;
  if (hasSkill(survivor, "ironclad") && ironcladTarget !== undefined && ironcladTarget !== "") {
    immuneToZombieTypes.push(ironcladTarget);
  }

  return {
    baseArmorTarget,
    armorRollBonus,
    maxDieResult: 6,
    armorNegatedBySource,
    canRerollArmorOnce: hasSkill(survivor, "lucky") && !armorNegatedBySource,
    ignoreFirstWoundThisZombiePhase:
      hasSkill(survivor, "tough") && survivor.toughUsedThisZombiePhase !== true,
    immuneToFriendlyFire: hasSkill(survivor, "low_profile") && context.isDragonFire !== true,
    canNegateWoundByDiscardingEquipment,
    maxWoundsNegatableByDiscard,
    immuneToZombieTypes,
    regeneratesAtEndOfRound: hasSkill(survivor, "regeneration") && survivor.health > 0,
    ignoredByZombies: hasSkill(survivor, "rotten") && Boolean(survivor.rottenActive),
  };
}

/**
 * Hook puro `after_attack`: resolve efeitos pós-ataque como `Hit & run`, `Blitz` e `Reaper`.
 * - Hit & run (Nelly/Clovis Red): se eliminou >= 1 zumbi, concede 1 movimento livre imediato
 *   ignorando zumbis na zona atual ao sair (regra oficial em `skills.md`).
 * - Blitz: se eliminou o último zumbi da zona, concede 1 movimento livre imediato.
 * - Reaper: se acertou >= 1 golpe do tipo compatível, permite abater 1 zumbi idêntico extra.
 */
export function resolveAfterAttackHook(
  survivor: CharacterState,
  input: AfterAttackHookInput,
): AfterAttackHookResult {
  const triggeredSkills: SkillId[] = [];
  let nextSurvivor = survivor;
  let grantedFreeMoveAction = false;
  let freeMoveIgnoresZombiesOnExit = false;

  if (input.zombiesKilled >= 1 && hasSkill(survivor, "hit_and_run")) {
    triggeredSkills.push("hit_and_run");
    grantedFreeMoveAction = true;
    freeMoveIgnoresZombiesOnExit = true;
    nextSurvivor = {
      ...nextSurvivor,
      pendingHitAndRunMoves: (nextSurvivor.pendingHitAndRunMoves ?? 0) + 1,
    };
  }

  if (
    input.killedLastZombieInZone === true &&
    input.zombiesKilled >= 1 &&
    hasSkill(survivor, "blitz")
  ) {
    triggeredSkills.push("blitz");
    grantedFreeMoveAction = true;
    nextSurvivor = {
      ...nextSurvivor,
      pendingBlitzMoves: (nextSurvivor.pendingBlitzMoves ?? 0) + 1,
    };
  }

  const combatMods = getSurvivorCombatModifiers(survivor, { actionType: input.actionType });
  const reaperAvailable =
    combatMods.reaperExtraKill && (input.hitsScored ?? input.zombiesKilled) >= 1;
  if (reaperAvailable) {
    const reaperSkill = survivor.unlockedSkillIds.find((id) => id.startsWith("reaper_"));
    if (reaperSkill !== undefined && isKnownSkillId(reaperSkill)) {
      triggeredSkills.push(reaperSkill);
    }
  }

  return {
    survivor: nextSurvivor,
    triggeredSkills,
    grantedFreeMoveAction,
    freeMoveIgnoresZombiesOnExit,
    reaperAvailable,
  };
}
