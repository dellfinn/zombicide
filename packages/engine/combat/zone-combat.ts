import { isDaggerWeapon, isDualWeaponPair } from "./reload.ts";
import {
  getZombieTargetingPriority,
  orderEnemiesForAttack,
  sortEnemiesByTargetingPriority,
} from "./targeting.ts";
import type {
  AttackKind,
  ResolveCombatAttackInput,
  ResolveCombatAttackResult,
  WeaponProfile,
} from "./types.ts";
import { BLACK_PLAGUE_WEAPON_PROFILES, resolveActiveWeaponMode } from "./weaponProfiles.ts";
import {
  allocateHitsToEnemies,
  collectUnloadedWeaponIds,
  resolveFriendlyFireAllocations,
  rollAttackDiceAndAmmoReroll,
  validateZoneAttack,
} from "./zoneAttackHelpers.ts";

export { BLACK_PLAGUE_WEAPON_PROFILES, getZombieTargetingPriority, sortEnemiesByTargetingPriority };

/**
 * Calcula a quantidade total de dados para uma arma ou par Dual.
 *
 * Regra Black Plague (p. 32):
 * - Dual Daggers: cada Adaga (1 dado base) concede +1 dado à outra arma Melee na mão -> 2 + 2 = 4 dados.
 *   (Se o chamador já informou `dice: 2` sem `meleePartnerDiceBonus`, resulta igualmente em 2 + 2 = 4.)
 * - Qualquer par Dual idêntico soma os dados de ambas as armas em 1 única ação.
 * - Uma Adaga na mão secundária junto com outra arma Melee concede +1 dado à arma principal.
 */
export function calculateAttackDice(
  primary: WeaponProfile,
  secondary?: WeaponProfile,
  attackMode?: AttackKind,
  diceBonus = 0,
): { readonly dice: number; readonly isDualAttack: boolean } {
  const primaryMode = resolveActiveWeaponMode(primary, attackMode);
  if (!primaryMode) {
    return { dice: Math.max(0, diceBonus), isDualAttack: false };
  }

  if (!secondary) {
    return {
      dice: Math.max(0, primaryMode.dice + diceBonus),
      isDualAttack: false,
    };
  }

  if (isDualWeaponPair(primary, secondary)) {
    const secondaryMode = resolveActiveWeaponMode(secondary, attackMode);
    const secondaryDice = secondaryMode?.dice ?? secondary.dice;

    if (isDaggerWeapon(primary) && isDaggerWeapon(secondary)) {
      const primaryPartnerBonus = primary.meleePartnerDiceBonus ?? (primaryMode.dice === 1 ? 1 : 0);
      const secondaryPartnerBonus =
        secondary.meleePartnerDiceBonus ?? (secondaryDice === 1 ? 1 : 0);
      const total =
        primaryMode.dice + secondaryPartnerBonus + secondaryDice + primaryPartnerBonus + diceBonus;
      return { dice: Math.max(0, total), isDualAttack: true };
    }

    return {
      dice: Math.max(0, primaryMode.dice + secondaryDice + diceBonus),
      isDualAttack: true,
    };
  }

  // Adaga equipada na outra mão concede +1 dado para outra arma Melee (não-Dual).
  if (primaryMode.kind === "melee" && isDaggerWeapon(secondary)) {
    const bonus = secondary.meleePartnerDiceBonus ?? 1;
    return {
      dice: Math.max(0, primaryMode.dice + bonus + diceBonus),
      isDualAttack: false,
    };
  }

  return {
    dice: Math.max(0, primaryMode.dice + diceBonus),
    isDualAttack: false,
  };
}

/**
 * Resolve um ataque completo de Zombicide: Black Plague (pp. 32–35):
 * - Alvo por zona (Ranged/Magic) e escolha livre de alvos (Melee).
 * - Prioridade oficial de alvo (Walker -> Fatty/Abomination com tie-break -> Runner -> Necromancer).
 * - Acertos com dano insuficiente são desperdiçados no alvo (sem acumular dano).
 * - Dual Weapons (incluindo Dual Daggers = 4 dados) e modo duplo (Orcish Crossbow).
 * - Verificação e atualização de recarga (`reloadRequired` / `unloaded`).
 * - Reroll de munição (`plenty-of-arrows` / `plenty-of-bolts`) ANTES do Friendly Fire.
 * - Friendly Fire em erros de Ranged/Magic com escolha de alocação nos sobreviventes da zona.
 */
export function resolveCombatAttack(input: ResolveCombatAttackInput): ResolveCombatAttackResult {
  const validation = validateZoneAttack(input);
  if (!validation.ok) {
    return validation.result;
  }

  const { activeMode, isDualAttack, secondaryMode } = validation;
  const { dice: diceCount } = calculateAttackDice(
    input.weapon,
    input.secondaryWeapon,
    input.attackMode,
    input.diceBonus ?? 0,
  );

  const rolls = rollAttackDiceAndAmmoReroll(diceCount, activeMode, input);
  const effectiveDamage = activeMode.damage + (input.damageBonus ?? 0);
  const orderedEnemies = orderEnemiesForAttack(
    input.enemiesInZone,
    activeMode.kind,
    input.preferredTargetIds,
    input.fattyAbominationTieBreak ?? "fatty",
  );
  const hitSummary = allocateHitsToEnemies(
    orderedEnemies,
    rolls.totalHits,
    activeMode.kind,
    effectiveDamage,
  );
  const friendlyFire = resolveFriendlyFireAllocations(
    input,
    activeMode.kind,
    rolls.totalMisses,
    effectiveDamage,
  );
  const unloadedWeaponIds = collectUnloadedWeaponIds(
    input,
    activeMode,
    isDualAttack,
    secondaryMode,
  );

  return {
    ok: true,
    targetZoneId: input.targetZoneId,
    attackKind: activeMode.kind,
    isDualAttack,
    diceRolled: diceCount,
    initialRolls: rolls.initialRolls,
    ammoRerollUsed: rolls.ammoRerollUsed,
    ammoRerollRolls: rolls.ammoRerollRolls,
    totalHits: rolls.totalHits,
    totalMisses: rolls.totalMisses,
    hitsApplied: hitSummary.hitsApplied,
    killedEnemyIds: hitSummary.killedEnemyIds,
    survivingEnemyIds: hitSummary.survivingEnemyIds,
    xpGained: hitSummary.xpGained,
    friendlyFire,
    unloaded: unloadedWeaponIds.length > 0,
    unloadedWeaponIds,
    noiseGenerated: Boolean(activeMode.noisy),
  };
}
