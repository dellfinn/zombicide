/* oxlint-disable max-lines, max-lines-per-function -- Agregador puro de modificadores de combate, defesa e hooks pós-ataque */
import { getSkillMetadata, isKnownSkillId } from "../skills-registry.ts";
import type {
  AfterAttackHookInput,
  AfterAttackHookResult,
  CharacterState,
  CombatModifierContext,
  DefenseModifierContext,
  SkillId,
  SurvivorCombatModifiers,
  SurvivorDefenseModifiers,
} from "../types.ts";
import { hasSkill, matchesCombatType } from "./helpers.ts";

interface CombatModifierAccumulator {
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

function applyCombatSkillToAccumulator(
  acc: CombatModifierAccumulator,
  rawId: string,
  survivor: CharacterState,
  context: CombatModifierContext,
  wounds: number,
  dualMultiplier: number,
): void {
  const meta = getSkillMetadata(rawId);
  if (!meta) return;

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
      break;

    case "frenzy_combat":
    case "frenzy_melee":
    case "frenzy_ranged":
    case "frenzy_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.extraDice += wounds * dualMultiplier;
      }
      break;

    case "plus_1_to_dice_roll_combat":
    case "plus_1_to_dice_roll_melee":
    case "plus_1_to_dice_roll_ranged":
    case "plus_1_to_dice_roll_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.diceRollBonus += 1;
      }
      break;

    case "plus_1_damage_combat":
    case "plus_1_damage_melee":
    case "plus_1_damage_ranged":
    case "plus_1_damage_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.damageBonus += 1;
      }
      break;

    case "plus_1_damage_with_equipment": {
      const targetEquip = survivor.skillParameters?.plus_1_damage_with_equipment;
      if (targetEquip !== undefined && targetEquip !== "" && context.equipmentId === targetEquip) {
        acc.damageBonus += 1;
      }
      break;
    }

    case "super_strength":
      if (actionType === "melee") {
        acc.overrideMeleeDamageTo = 3;
      }
      break;

    case "plus_1_max_range":
      if (actionType === "ranged" || actionType === "magic") {
        acc.maxRangeBonus += 1;
      }
      break;

    case "barbarian":
      if (actionType === "melee") {
        acc.substituteDiceWithZombieCount = true;
      }
      break;

    case "iron_rain":
      if (actionType === "ranged") {
        acc.substituteDiceWithZombieCount = true;
      }
      break;

    case "mana_rain":
      if (actionType === "magic") {
        acc.substituteDiceWithZombieCount = true;
      }
      break;

    case "marksman":
      if (actionType === "ranged" || actionType === "magic") {
        acc.canChooseTargetsFreely = true;
        acc.ignoreFriendlyFire = true;
      }
      break;

    case "point_blank":
      if (actionType === "ranged" || actionType === "magic") {
        acc.allowRangeZeroOverride = true;
        if (context.range === 0) {
          acc.canChooseTargetsFreely = true;
          acc.ignoreFriendlyFire = true;
        }
      }
      break;

    case "steady_hand":
      if (actionType === "ranged" || actionType === "magic") {
        acc.ignoreFriendlyFire = true;
      }
      break;

    case "ambidextrous":
      acc.treatAsDual = true;
      break;

    case "swordmaster":
      if (actionType === "melee") {
        acc.treatAsDual = true;
      }
      break;

    case "reaper_combat":
    case "reaper_melee":
    case "reaper_ranged":
    case "reaper_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.reaperExtraKill = true;
      }
      break;

    case "roll_6_plus_1_die_combat":
    case "roll_6_plus_1_die_melee":
    case "roll_6_plus_1_die_ranged":
    case "roll_6_plus_1_die_magic":
      if (matchesCombatType(meta.combatType, actionType)) {
        acc.explodingSixes = true;
      }
      break;

    case "free_reload":
      if (actionType === "ranged") {
        acc.freeReload = true;
      }
      break;

    case "trick_shot":
      if (actionType === "ranged" || actionType === "magic") {
        acc.canSplitDualTargets = true;
      }
      break;

    case "lucky":
      acc.canRerollAllDiceOnce = true;
      break;

    case "spellbook":
      acc.spellbookActive = true;
      break;

    default:
      break;
  }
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

  const acc: CombatModifierAccumulator = {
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

  for (const rawId of survivor.unlockedSkillIds) {
    applyCombatSkillToAccumulator(acc, rawId, survivor, context, wounds, dualMultiplier);
  }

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
