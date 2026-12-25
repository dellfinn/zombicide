import { BLACK_PLAGUE_ENEMY_DEFINITIONS } from "../enemies/blackPlagueDefinitions.ts";
import type { AttackKind, WeaponModeProfile, WeaponProfile, ZombieCategory } from "./types.ts";

export const DEFAULT_MIN_DAMAGE_BY_CATEGORY: Readonly<Record<ZombieCategory, number>> = {
  walker: BLACK_PLAGUE_ENEMY_DEFINITIONS.walker.armor,
  runner: BLACK_PLAGUE_ENEMY_DEFINITIONS.runner.armor,
  necromancer: BLACK_PLAGUE_ENEMY_DEFINITIONS.necromancer.armor,
  fatty: BLACK_PLAGUE_ENEMY_DEFINITIONS.fatty.armor,
  abomination: BLACK_PLAGUE_ENEMY_DEFINITIONS.abomination.armor,
};

export const DEFAULT_XP_BY_CATEGORY: Readonly<Record<ZombieCategory, number>> = {
  walker: BLACK_PLAGUE_ENEMY_DEFINITIONS.walker.rewardXp ?? 1,
  runner: BLACK_PLAGUE_ENEMY_DEFINITIONS.runner.rewardXp ?? 1,
  necromancer: BLACK_PLAGUE_ENEMY_DEFINITIONS.necromancer.rewardXp ?? 1,
  fatty: BLACK_PLAGUE_ENEMY_DEFINITIONS.fatty.rewardXp ?? 1,
  abomination: BLACK_PLAGUE_ENEMY_DEFINITIONS.abomination.rewardXp ?? 5,
};

export const BLACK_PLAGUE_WEAPON_PROFILES: Readonly<Record<string, WeaponProfile>> = {
  dagger: {
    id: "dagger",
    cardId: "dagger",
    name: "Dagger",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    meleePartnerDiceBonus: 1,
    noisy: false,
  },
  "short-sword": {
    id: "short-sword",
    cardId: "short-sword",
    name: "Short Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: false,
  },
  sword: {
    id: "sword",
    cardId: "sword",
    name: "Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 2,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: false,
  },
  hammer: {
    id: "hammer",
    cardId: "hammer",
    name: "Hammer",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 2,
    dual: true,
    noisy: false,
  },
  axe: {
    id: "axe",
    cardId: "axe",
    name: "Axe",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: false,
  },
  "great-sword": {
    id: "great-sword",
    cardId: "great-sword",
    name: "Great Sword",
    kind: "melee",
    minRange: 0,
    maxRange: 0,
    dice: 5,
    accuracy: 5,
    damage: 1,
    dual: false,
    noisy: false,
  },
  "short-bow": {
    id: "short-bow",
    cardId: "short-bow",
    name: "Short Bow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 1,
    accuracy: 3,
    damage: 1,
    dual: false,
    noisy: false,
    ammoCategory: "arrows",
    requiresLineOfSight: true,
  },
  longbow: {
    id: "longbow",
    cardId: "longbow",
    name: "Longbow",
    kind: "ranged",
    minRange: 1,
    maxRange: 3,
    dice: 1,
    accuracy: 3,
    damage: 1,
    dual: false,
    noisy: false,
    ammoCategory: "arrows",
    requiresLineOfSight: true,
  },
  crossbow: {
    id: "crossbow",
    cardId: "crossbow",
    name: "Crossbow",
    kind: "ranged",
    minRange: 1,
    maxRange: 3,
    dice: 2,
    accuracy: 4,
    damage: 2,
    dual: false,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "hand-crossbow": {
    id: "hand-crossbow",
    cardId: "hand-crossbow",
    name: "Hand Crossbow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 2,
    accuracy: 3,
    damage: 1,
    dual: true,
    reloadRequired: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "repeating-crossbow": {
    id: "repeating-crossbow",
    cardId: "repeating-crossbow",
    name: "Repeating Crossbow",
    kind: "ranged",
    minRange: 0,
    maxRange: 1,
    dice: 3,
    accuracy: 5,
    damage: 1,
    dual: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
  },
  "orcish-crossbow": {
    id: "orcish-crossbow",
    cardId: "orcish-crossbow",
    name: "Orcish Crossbow",
    kind: "ranged",
    minRange: 1,
    maxRange: 2,
    dice: 2,
    accuracy: 3,
    damage: 2,
    dual: false,
    reloadRequired: true,
    noisy: false,
    ammoCategory: "bolts",
    requiresLineOfSight: true,
    profiles: {
      ranged: {
        kind: "ranged",
        minRange: 1,
        maxRange: 2,
        dice: 2,
        accuracy: 3,
        damage: 2,
        reloadRequired: true,
        noisy: false,
        requiresLineOfSight: true,
      },
      melee: {
        kind: "melee",
        minRange: 0,
        maxRange: 0,
        dice: 2,
        accuracy: 3,
        damage: 2,
        reloadRequired: false,
        noisy: false,
        requiresLineOfSight: false,
      },
    },
  },
  "mana-blast": {
    id: "mana-blast",
    cardId: "mana-blast",
    name: "Mana Blast",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
  fireball: {
    id: "fireball",
    cardId: "fireball",
    name: "Fireball",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 3,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
  "lightning-bolt": {
    id: "lightning-bolt",
    cardId: "lightning-bolt",
    name: "Lightning Bolt",
    kind: "magic",
    minRange: 0,
    maxRange: 3,
    dice: 1,
    accuracy: 4,
    damage: 1,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
  "death-strike": {
    id: "death-strike",
    cardId: "death-strike",
    name: "Death Strike",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 1,
    accuracy: 4,
    damage: 2,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
  inferno: {
    id: "inferno",
    cardId: "inferno",
    name: "Inferno",
    kind: "magic",
    minRange: 0,
    maxRange: 1,
    dice: 4,
    accuracy: 4,
    damage: 2,
    dual: true,
    noisy: true,
    requiresLineOfSight: true,
  },
};

/**
 * Projeta um perfil canônico de combate (`BLACK_PLAGUE_WEAPON_PROFILES`) nos metadados
 * de catálogo/HUD (`DEFAULT_ITEM_DEFINITIONS`), garantindo uma única fonte de verdade.
 */
export function buildWeaponItemMetadata(
  profile: WeaponProfile,
  extra: Readonly<Record<string, string | number | boolean | null>> = {},
): Readonly<Record<string, string | number | boolean | null>> {
  const ammoType =
    profile.ammoCategory === "arrows"
      ? "bow"
      : profile.ammoCategory === "bolts"
        ? "crossbow"
        : undefined;
  const meleeProfile = profile.kind !== "melee" ? profile.profiles?.melee : undefined;

  return {
    rangeMin: profile.minRange,
    rangeMax: profile.maxRange,
    dice: profile.dice,
    accuracy: profile.accuracy,
    damage: profile.damage,
    dual: Boolean(profile.dual),
    ...(ammoType !== undefined ? { ammoType } : {}),
    ...(profile.reloadRequired === true ? { reloadRequired: true } : {}),
    ...(typeof profile.meleePartnerDiceBonus === "number" && profile.meleePartnerDiceBonus !== 0
      ? { meleeBonusDice: profile.meleePartnerDiceBonus }
      : {}),
    ...(meleeProfile !== undefined
      ? {
          hasMeleeProfile: true,
          meleeRangeMin: meleeProfile.minRange,
          meleeRangeMax: meleeProfile.maxRange,
          meleeDice: meleeProfile.dice,
          meleeAccuracy: meleeProfile.accuracy,
          meleeDamage: meleeProfile.damage,
          meleeNoisy: Boolean(meleeProfile.noisy),
        }
      : {}),
    ...extra,
  };
}

export function resolveActiveWeaponMode(
  weapon: WeaponProfile,
  attackMode?: AttackKind,
): WeaponModeProfile | null {
  if (attackMode === undefined) {
    return {
      kind: weapon.kind,
      minRange: weapon.minRange,
      maxRange: weapon.maxRange,
      dice: weapon.dice,
      accuracy: weapon.accuracy,
      damage: weapon.damage,
      reloadRequired: weapon.reloadRequired,
      noisy: weapon.noisy,
      requiresLineOfSight: weapon.requiresLineOfSight,
      rerollOnes: weapon.rerollOnes,
    };
  }

  const modeProfile = weapon.profiles?.[attackMode];
  if (modeProfile) {
    return modeProfile;
  }

  if (weapon.kind === attackMode) {
    return {
      kind: weapon.kind,
      minRange: weapon.minRange,
      maxRange: weapon.maxRange,
      dice: weapon.dice,
      accuracy: weapon.accuracy,
      damage: weapon.damage,
      reloadRequired: weapon.reloadRequired,
      noisy: weapon.noisy,
      requiresLineOfSight: weapon.requiresLineOfSight,
      rerollOnes: weapon.rerollOnes,
    };
  }

  return null;
}
