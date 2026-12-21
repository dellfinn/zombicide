import { getSurvivorCombatModifiers, type CharacterState } from "../../../characters/index.ts";
import type { AttackKind } from "../../../combat/index.ts";
import { getDistance, hasLineOfSight } from "../../../navigation/index.ts";
import type { SoloMatchState } from "../../types.ts";
import type { EquippedWeaponEntry } from "../weapons.ts";

export type EnemyItem = SoloMatchState["match"]["enemies"][number];

export interface PreparedAttack {
  readonly attackerZone: string;
  readonly targetZoneId: string;
  readonly targetEnemy: EnemyItem | undefined;
  readonly enemiesInTargetZone: readonly EnemyItem[];
  readonly primaryEntry: EquippedWeaponEntry;
  readonly secondaryEntry: EquippedWeaponEntry | undefined;
  readonly effectiveMode: AttackKind;
  readonly actionSurvivor: CharacterState;
}

export function findSecondaryWeapon(
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
  primaryEntry: EquippedWeaponEntry,
  effectiveMode: AttackKind,
  requestedSecondaryId?: string,
): EquippedWeaponEntry | undefined {
  if (requestedSecondaryId !== undefined && requestedSecondaryId.length > 0) {
    return equippedWeaponPairs.find(
      (w) =>
        w.instance.instanceId !== primaryEntry.instance.instanceId &&
        (w.profile.id === requestedSecondaryId || w.instance.instanceId === requestedSecondaryId),
    );
  }
  return equippedWeaponPairs.find(
    (w) =>
      w.instance.instanceId !== primaryEntry.instance.instanceId &&
      ((primaryEntry.profile.dual && w.profile.id === primaryEntry.profile.id) ||
        (effectiveMode === "melee" && w.profile.id === "dagger")),
  );
}

export function computeAttackModifiersAndRange(
  state: SoloMatchState,
  activeChar: CharacterState,
  setup: PreparedAttack,
) {
  const { attackerZone, targetZoneId, primaryEntry, secondaryEntry, effectiveMode } = setup;
  const chosenWeapon = primaryEntry.profile;
  const modeProf = chosenWeapon.profiles?.[effectiveMode];
  const distance = getDistance(state.match.navigation.graph, attackerZone, targetZoneId);
  const combatMods = getSurvivorCombatModifiers(activeChar, {
    actionType: effectiveMode,
    isDual:
      secondaryEntry !== undefined &&
      secondaryEntry.profile.id === chosenWeapon.id &&
      chosenWeapon.dual,
    range: distance ?? 0,
    baseDice: modeProf?.dice ?? chosenWeapon.dice,
    baseDamage: modeProf?.damage ?? chosenWeapon.damage,
    baseMinRange: modeProf?.minRange ?? chosenWeapon.minRange,
    baseMaxRange: modeProf?.maxRange ?? chosenWeapon.maxRange,
    targetZoneZombieCount: setup.enemiesInTargetZone.length,
  });
  const effectiveMaxRange =
    (modeProf?.maxRange ?? chosenWeapon.maxRange) + combatMods.maxRangeBonus;
  const los =
    attackerZone === targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, attackerZone, targetZoneId, {
      maxRange: effectiveMaxRange,
    });
  return { distance, combatMods, effectiveMaxRange, los };
}
