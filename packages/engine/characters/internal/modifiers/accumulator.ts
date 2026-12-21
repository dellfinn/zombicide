import type {
  CombatActionType,
  CombatModifierContext,
  SurvivorCombatModifiers,
} from "../../types.ts";

export interface CombatModifierAccumulator {
  extraDice: number;
  diceRollBonus: number;
  damageBonus: number;
  maxRangeBonus: number;
  substituteDiceWithZombieCount: boolean;
  overrideMeleeDamageTo: number | null;
  allowRangeZeroOverride: boolean;
  canChooseTargetsFreely: boolean;
  ignoreFriendlyFire: boolean;
  treatAsDual: boolean;
  reaperExtraKill: boolean;
  explodingSixes: boolean;
  freeReload: boolean;
  canSplitDualTargets: boolean;
  canRerollAllDiceOnce: boolean;
  spellbookActive: boolean;
}

export function createCombatModifierAccumulator(
  actionType: CombatActionType,
): CombatModifierAccumulator {
  return {
    extraDice: 0,
    diceRollBonus: 0,
    damageBonus: 0,
    maxRangeBonus: 0,
    substituteDiceWithZombieCount: false,
    overrideMeleeDamageTo: null,
    allowRangeZeroOverride: false,
    canChooseTargetsFreely: actionType === "melee",
    ignoreFriendlyFire: actionType === "melee",
    treatAsDual: false,
    reaperExtraKill: false,
    explodingSixes: false,
    freeReload: false,
    canSplitDualTargets: false,
    canRerollAllDiceOnce: false,
    spellbookActive: false,
  };
}

export function finalizeCombatModifiers(
  acc: CombatModifierAccumulator,
  context: CombatModifierContext,
): SurvivorCombatModifiers {
  let effectiveDice: number | null = null;
  if (context.baseDice !== undefined) {
    const base =
      acc.substituteDiceWithZombieCount && context.targetZoneZombieCount !== undefined
        ? Math.max(context.baseDice, context.targetZoneZombieCount)
        : context.baseDice;
    effectiveDice = base + acc.extraDice;
  }

  let effectiveDamage: number | null = null;
  if (context.baseDamage !== undefined) {
    const base = acc.overrideMeleeDamageTo ?? context.baseDamage;
    effectiveDamage = base + acc.damageBonus;
  }

  const effectiveMaxRange =
    context.baseMaxRange !== undefined ? context.baseMaxRange + acc.maxRangeBonus : null;
  const effectiveMinRange =
    context.baseMinRange !== undefined
      ? acc.allowRangeZeroOverride
        ? 0
        : context.baseMinRange
      : null;

  return {
    extraDice: acc.extraDice,
    substituteDiceWithZombieCount: acc.substituteDiceWithZombieCount,
    effectiveDice,
    diceRollBonus: acc.diceRollBonus,
    maxDieResult: 6,
    damageBonus: acc.damageBonus,
    overrideMeleeDamageTo: acc.overrideMeleeDamageTo,
    effectiveDamage,
    maxRangeBonus: acc.maxRangeBonus,
    effectiveMaxRange,
    allowRangeZeroOverride: acc.allowRangeZeroOverride,
    effectiveMinRange,
    canChooseTargetsFreely: acc.canChooseTargetsFreely,
    ignoreFriendlyFire: acc.ignoreFriendlyFire,
    treatAsDual: acc.treatAsDual,
    reaperExtraKill: acc.reaperExtraKill,
    explodingSixes: acc.explodingSixes,
    freeReload: acc.freeReload,
    canSplitDualTargets: acc.canSplitDualTargets,
    canRerollAllDiceOnce: acc.canRerollAllDiceOnce,
    spellbookActive: acc.spellbookActive,
  };
}
