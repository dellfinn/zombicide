/* oxlint-disable max-lines -- definições de tipos completos do domínio de combate */
import type { NavigationGraph, ZoneId } from "../navigation/types.ts";
import type { DiceRollResult, RandomSource } from "../random/dice.ts";
import type { CombatErrorCode } from "./errors.ts";

export type AttackKind = "melee" | "ranged" | "magic";

export type ZombieCategory = "walker" | "fatty" | "abomination" | "runner" | "necromancer";

export type AmmoCategory = "arrows" | "bolts";

export interface WeaponModeProfile {
  readonly kind: AttackKind;
  readonly minRange: number;
  readonly maxRange: number;
  readonly dice: number;
  readonly accuracy: number;
  readonly damage: number;
  readonly reloadRequired?: boolean;
  readonly noisy?: boolean;
  readonly requiresLineOfSight?: boolean;
  readonly rerollOnes?: boolean;
}

export interface WeaponProfile {
  readonly id: string;
  readonly instanceId?: string;
  readonly cardId?: string;
  readonly name: string;
  readonly kind: AttackKind;
  readonly minRange: number;
  readonly maxRange: number;
  readonly dice: number;
  readonly accuracy: number;
  readonly damage: number;
  readonly actionCost?: number;
  readonly requiresLineOfSight?: boolean;
  readonly rerollOnes?: boolean;
  readonly dual?: boolean;
  readonly reloadRequired?: boolean;
  readonly noisy?: boolean;
  readonly ammoCategory?: AmmoCategory;
  readonly meleePartnerDiceBonus?: number;
  readonly profiles?: Readonly<Partial<Record<AttackKind, WeaponModeProfile>>>;
}

export interface CombatAttacker {
  readonly id: string;
  readonly controllerId: string;
  readonly zoneId: ZoneId;
  readonly actionsRemaining: number;
  readonly equippedWeaponIds: readonly string[];
  readonly diceBonus?: number;
  readonly accuracyModifier?: number;
}

export interface CombatEnemy {
  readonly id: string;
  readonly typeId: string;
  readonly zoneId: ZoneId;
  readonly health: number;
  readonly armor: number;
  readonly rewardXp?: number;
}

export interface CombatState {
  readonly graph: NavigationGraph;
  readonly activePlayerId?: string;
  readonly attackers: Readonly<Record<string, CombatAttacker>>;
  readonly weapons: Readonly<Record<string, WeaponProfile>>;
  readonly enemies: Readonly<Record<string, CombatEnemy>>;
  readonly reservesByType: Readonly<Record<string, number>>;
  readonly defeatedEnemyIds: readonly string[];
}

export interface AttackCommand {
  readonly attackerId: string;
  readonly playerId: string;
  readonly weaponId: string;
  readonly targetEnemyId: string;
}

export type CombatEvent =
  | {
      readonly type: "ATTACK_RESOLVED";
      readonly attackerId: string;
      readonly targetEnemyId: string;
      readonly weaponId: string;
      readonly distance: number;
      readonly roll: DiceRollResult;
      readonly totalDamage: number;
      readonly armorBlocked: boolean;
    }
  | {
      readonly type: "DAMAGE_APPLIED";
      readonly targetEnemyId: string;
      readonly amount: number;
      readonly remainingHealth: number;
    }
  | {
      readonly type: "ENEMY_REMOVED";
      readonly enemyId: string;
      readonly typeId: string;
      readonly returnedToReserve: true;
      readonly rewardXp: number;
    }
  | {
      readonly type: "ATTACK_REJECTED";
      readonly attackerId: string;
      readonly targetEnemyId: string;
      readonly code: CombatErrorCode;
      readonly reason: string;
    };

export interface AttackResult {
  readonly ok: boolean;
  readonly state: CombatState;
  readonly costApplied: number;
  readonly roll?: DiceRollResult;
  readonly totalDamage: number;
  readonly enemyDefeated: boolean;
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly CombatEvent[];
}

/* ============================================================================
 * Black Plague Combat, Reload, Armor Save, Dragon Fire & Enchantment Contracts
 * ============================================================================ */

export interface CombatZoneEnemy {
  readonly id: string;
  readonly category: ZombieCategory;
  readonly minDamageToKill?: number;
  readonly rewardXp?: number;
}

export type ArmorSaveChoiceMode = "armor_with_shield_reroll" | "shield_only";

export type EffectiveArmorSaveMode =
  | "armor_with_shield_reroll"
  | "shield_only"
  | "armor_only"
  | "none";

export interface CombatZoneSurvivor {
  readonly id: string;
  readonly armorTarget?: number | null;
  readonly shieldTarget?: number | null;
  readonly hasShield?: boolean;
  readonly armorSaveMode?: ArmorSaveChoiceMode;
  readonly ironHideBonus?: number;
}

export interface ReloadableWeaponState {
  readonly instanceId: string;
  readonly cardId: string;
  readonly name?: string;
  readonly reloadRequired: boolean;
  readonly unloaded: boolean;
  readonly dual?: boolean;
  readonly ownerSurvivorId?: string;
}

export interface ReloadWeaponsResult {
  readonly ok: boolean;
  readonly weapons: readonly ReloadableWeaponState[];
  readonly reloadedWeaponIds: readonly string[];
  readonly actionCost: number;
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
}

export interface EndPhaseReloadResult {
  readonly weapons: readonly ReloadableWeaponState[];
  readonly reloadedWeaponIds: readonly string[];
}

export interface ResolveArmorSaveInput {
  readonly wounds: number;
  readonly armorTarget?: number | null;
  readonly shieldTarget?: number | null;
  readonly hasShield?: boolean;
  readonly mode?: ArmorSaveChoiceMode;
  readonly ignoresArmor?: boolean;
  readonly ironHideBonus?: number;
  readonly rng: RandomSource;
}

export interface ResolveArmorSaveResult {
  readonly woundsIncoming: number;
  readonly woundsPrevented: number;
  readonly woundsTaken: number;
  readonly armorIgnored: boolean;
  readonly modeUsed: EffectiveArmorSaveMode;
  readonly targetUsed: number | null;
  readonly initialRolls: readonly number[];
  readonly rerollRolls: readonly number[];
  readonly rerolled: boolean;
  readonly diceCallsMade: number;
}

export interface HitAllocation {
  readonly enemyId: string;
  readonly category: ZombieCategory;
  readonly damageDealt: number;
  readonly killed: boolean;
  readonly wasted: boolean;
  readonly rewardXp: number;
}

export interface FriendlyFireAllocation {
  readonly survivorId: string;
  readonly hits: number;
  readonly wounds: number;
  readonly weaponDamagePerHit: number;
  readonly armorSave?: ResolveArmorSaveResult;
}

export interface ResolveCombatAttackInput {
  readonly attackerId?: string;
  readonly attackerZoneId?: ZoneId;
  readonly targetZoneId: ZoneId;
  readonly enemiesInZone: readonly CombatZoneEnemy[];
  readonly survivorsInZone?: readonly CombatZoneSurvivor[];
  readonly weapon: WeaponProfile;
  readonly secondaryWeapon?: WeaponProfile;
  readonly attackMode?: AttackKind;
  readonly distance?: number;
  readonly hasLineOfSight?: boolean;
  readonly preferredTargetIds?: readonly string[];
  readonly fattyAbominationTieBreak?: "fatty" | "abomination";
  readonly friendlyFireTargetOrder?: readonly string[];
  readonly ammoRerollAvailable?: boolean;
  readonly weaponUnloaded?: boolean;
  readonly secondaryWeaponUnloaded?: boolean;
  readonly diceBonus?: number;
  readonly accuracyModifier?: number;
  readonly damageBonus?: number;
  readonly resolveFriendlyFireArmorSaves?: boolean;
  readonly rng: RandomSource;
}

export interface ResolveCombatAttackResult {
  readonly ok: boolean;
  readonly targetZoneId: ZoneId;
  readonly attackKind: AttackKind;
  readonly isDualAttack: boolean;
  readonly diceRolled: number;
  readonly initialRolls: readonly number[];
  readonly ammoRerollUsed: boolean;
  readonly ammoRerollRolls: readonly number[];
  readonly totalHits: number;
  readonly totalMisses: number;
  readonly hitsApplied: readonly HitAllocation[];
  readonly killedEnemyIds: readonly string[];
  readonly survivingEnemyIds: readonly string[];
  readonly xpGained: number;
  readonly friendlyFire: readonly FriendlyFireAllocation[];
  readonly unloaded: boolean;
  readonly unloadedWeaponIds: readonly string[];
  readonly noiseGenerated: boolean;
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
}

export interface DragonBileToken {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly placedOrder: number;
}

export interface PlaceDragonBileOptions {
  readonly replaceTokenId?: string;
  readonly distance?: number;
  readonly hasLineOfSight?: boolean;
  readonly hasDragonBileInHand?: boolean;
}

export interface PlaceDragonBileResult {
  readonly ok: boolean;
  readonly tokens: readonly DragonBileToken[];
  readonly placedToken?: DragonBileToken;
  readonly movedFromZoneId?: ZoneId;
  readonly noiseGenerated: false;
  readonly actionCost: number;
  readonly discardedCard?: "dragon-bile";
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
}

export interface ResolveDragonFireInput {
  readonly targetZoneId: ZoneId;
  readonly dragonBileTokens: readonly DragonBileToken[];
  readonly zombiesInZone: readonly CombatZoneEnemy[];
  readonly survivorsInZone: readonly CombatZoneSurvivor[];
  readonly throwerSurvivorId: string;
  readonly distance?: number;
  readonly hasLineOfSight?: boolean;
  readonly hasTorchInHand?: boolean;
}

export interface ResolveDragonFireResult {
  readonly ok: boolean;
  readonly targetZoneId: ZoneId;
  readonly remainingTokens: readonly DragonBileToken[];
  readonly removedTokenId?: string;
  readonly killedZombieIds: readonly string[];
  readonly killedSurvivorIds: readonly string[];
  readonly ignoresArmor: true;
  readonly noiseGenerated: false;
  readonly xpAwardedToSurvivorId: string;
  readonly xpGained: number;
  readonly actionCost: number;
  readonly discardedCard?: "torch";
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
}

export type EnchantmentId = "healing" | "invisibility" | "repulse" | "speed";

export type EnchantmentEffect =
  | {
      readonly type: "HEALING";
      readonly targetSurvivorId: string;
      readonly woundsHealed: number;
      readonly remainingWounds?: number;
    }
  | {
      readonly type: "INVISIBILITY";
      readonly targetSurvivorId: string;
      readonly invisibleUntil: "next_players_phase";
      readonly zombiesIgnoreForLosAndAttacks: true;
    }
  | {
      readonly type: "REPULSE";
      readonly fromZoneId: ZoneId;
      readonly toZoneId: ZoneId;
      readonly pushedZombieIds: readonly string[];
    }
  | {
      readonly type: "SPEED";
      readonly targetSurvivorId: string;
      readonly freeMoveActionsGranted: 1;
      readonly expiresAt: "end_of_turn";
    };

export interface CastEnchantmentInput {
  readonly enchantmentId: EnchantmentId;
  readonly copyInstanceId: string;
  readonly casterSurvivorId: string;
  readonly casterZoneId?: ZoneId;
  readonly equippedInHand: boolean;
  readonly hasLineOfSight: boolean;
  readonly distance?: number;
  readonly alreadyCastThisTurn?: boolean;
  readonly castCopyIdsThisTurn?: readonly string[];
  readonly targetSurvivorId?: string;
  readonly targetSurvivorWounds?: number;
  readonly targetZoneId?: ZoneId;
  readonly zombiesInTargetZone?: readonly CombatZoneEnemy[];
  readonly repulseDestinationZoneId?: ZoneId;
  readonly repulseDestinationValid?: boolean;
  readonly graph?: NavigationGraph;
  readonly isFreeEnchantmentAction?: boolean;
}

export interface CastEnchantmentResult {
  readonly ok: boolean;
  readonly enchantmentId: EnchantmentId;
  readonly copyInstanceId: string;
  readonly actionCost: number;
  readonly noiseGenerated: false;
  readonly nextCastCopyIdsThisTurn: readonly string[];
  readonly effect?: EnchantmentEffect;
  readonly errorCode?: CombatErrorCode;
  readonly errorMessage?: string;
}
