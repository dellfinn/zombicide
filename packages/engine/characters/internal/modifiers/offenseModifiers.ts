import { getSkillMetadata } from "../../skills-registry.ts";
import type {
  CharacterState,
  CombatActionType,
  CombatModifierContext,
  GlossarySkillDefinition,
  SurvivorCombatModifiers,
} from "../../types.ts";
import { matchesCombatType } from "../helpers.ts";
import {
  createCombatModifierAccumulator,
  finalizeCombatModifiers,
  type CombatModifierAccumulator,
} from "./accumulator.ts";

export function applyDiceAndDamageModifier(
  acc: CombatModifierAccumulator,
  meta: GlossarySkillDefinition,
  survivor: CharacterState,
  context: CombatModifierContext,
  wounds: number,
  dualMultiplier: number,
): boolean {
  const { actionType } = context;
  const skillId: string = meta.id;
  switch (skillId) {
    case "plus_1_die_combat":
    case "plus_1_die_melee":
    case "plus_1_die_ranged":
    case "plus_1_die_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.extraDice += 1 * dualMultiplier;
      }
      return true;

    case "frenzy_combat":
    case "frenzy_melee":
    case "frenzy_ranged":
    case "frenzy_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.extraDice += wounds * dualMultiplier;
      }
      return true;

    case "plus_1_to_dice_roll_combat":
    case "plus_1_to_dice_roll_melee":
    case "plus_1_to_dice_roll_ranged":
    case "plus_1_to_dice_roll_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.diceRollBonus += 1;
      }
      return true;

    case "plus_1_damage_combat":
    case "plus_1_damage_melee":
    case "plus_1_damage_ranged":
    case "plus_1_damage_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.damageBonus += 1;
      }
      return true;

    case "plus_1_damage_with_equipment": {
      const targetEquip = survivor.skillParameters?.plus_1_damage_with_equipment;
      if (targetEquip !== undefined && targetEquip !== "" && context.equipmentId === targetEquip) {
        acc.damageBonus += 1;
      }
      return true;
    }

    case "super_strength":
      if (actionType === "melee") {
        acc.overrideMeleeDamageTo = 3;
      }
      return true;

    case "barbarian":
      if (actionType === "melee") {
        acc.substituteDiceWithZombieCount = true;
      }
      return true;

    case "iron_rain":
      if (actionType === "ranged") {
        acc.substituteDiceWithZombieCount = true;
      }
      return true;

    case "mana_rain":
      if (actionType === "magic") {
        acc.substituteDiceWithZombieCount = true;
      }
      return true;

    default:
      return false;
  }
}

export function applyTargetingAndRangeModifier(
  acc: CombatModifierAccumulator,
  skillId: string,
  context: CombatModifierContext,
): boolean {
  const isRangedOrMagic = context.actionType === "ranged" || context.actionType === "magic";
  switch (skillId) {
    case "plus_1_max_range":
      if (isRangedOrMagic) {
        acc.maxRangeBonus += 1;
      }
      return true;

    case "marksman":
      if (isRangedOrMagic) {
        acc.canChooseTargetsFreely = true;
        acc.ignoreFriendlyFire = true;
      }
      return true;

    case "point_blank":
      if (isRangedOrMagic) {
        acc.allowRangeZeroOverride = true;
        if (context.range === 0) {
          acc.canChooseTargetsFreely = true;
          acc.ignoreFriendlyFire = true;
        }
      }
      return true;

    case "steady_hand":
      if (isRangedOrMagic) {
        acc.ignoreFriendlyFire = true;
      }
      return true;

    default:
      return false;
  }
}

export function applySpecialCombatModifier(
  acc: CombatModifierAccumulator,
  meta: GlossarySkillDefinition,
  actionType: CombatActionType,
): boolean {
  const skillId: string = meta.id;
  switch (skillId) {
    case "ambidextrous":
      acc.treatAsDual = true;
      return true;

    case "swordmaster":
      if (actionType === "melee") {
        acc.treatAsDual = true;
      }
      return true;

    case "reaper_combat":
    case "reaper_melee":
    case "reaper_ranged":
    case "reaper_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.reaperExtraKill = true;
      }
      return true;

    case "roll_6_plus_1_die_combat":
    case "roll_6_plus_1_die_melee":
    case "roll_6_plus_1_die_ranged":
    case "roll_6_plus_1_die_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.explodingSixes = true;
      }
      return true;

    case "free_reload":
      if (actionType === "ranged") {
        acc.freeReload = true;
      }
      return true;

    case "trick_shot":
      if (actionType === "ranged" || actionType === "magic") {
        acc.canSplitDualTargets = true;
      }
      return true;

    case "lucky":
      acc.canRerollAllDiceOnce = true;
      return true;

    case "spellbook":
      acc.spellbookActive = true;
      return true;

    default:
      return false;
  }
}

export function applyCombatSkillToAccumulator(
  acc: CombatModifierAccumulator,
  rawId: string,
  survivor: CharacterState,
  context: CombatModifierContext,
  wounds: number,
  dualMultiplier: number,
): void {
  const meta = getSkillMetadata(rawId);
  if (!meta) return;

  if (applyDiceAndDamageModifier(acc, meta, survivor, context, wounds, dualMultiplier)) {
    return;
  }
  if (applyTargetingAndRangeModifier(acc, meta.id, context)) {
    return;
  }
  applySpecialCombatModifier(acc, meta, context.actionType);
}

/**
 * Calcula todos os modificadores puros de combate ativos para um sobrevivente em um
 * determinado contexto de ataque (Melee, Ranged ou Magic).
 */
export function getSurvivorCombatModifiers(
  survivor: CharacterState,
  context: CombatModifierContext,
): SurvivorCombatModifiers {
  const { actionType, isDual = false } = context;
  const wounds = Math.max(0, context.wounds ?? survivor.maxHealth - survivor.health);
  const dualMultiplier = isDual ? 2 : 1;

  const acc = createCombatModifierAccumulator(actionType);
  for (const rawId of survivor.unlockedSkillIds) {
    applyCombatSkillToAccumulator(acc, rawId, survivor, context, wounds, dualMultiplier);
  }

  return finalizeCombatModifiers(acc, context);
}
