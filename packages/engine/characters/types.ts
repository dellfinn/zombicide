/* oxlint-disable max-lines -- Definições públicas de tipos do módulo de personagens e skills */
export type DangerLevel = "blue" | "yellow" | "orange" | "red";

export type SkillTrigger =
  | "before_move"
  | "after_move"
  | "before_attack"
  | "after_attack"
  | "before_damage"
  | "after_damage"
  | "on_interact"
  | "on_equip"
  | "on_search"
  | "on_turn_start"
  | "on_turn_end"
  | "on_round_end"
  | "on_zombie_spawn"
  | "active_action";

export type SkillCategory =
  | "free_action"
  | "combat_modifier"
  | "movement_modifier"
  | "defense_modifier"
  | "search_modifier"
  | "special_action"
  | "passive";

export type CombatActionType = "melee" | "ranged" | "magic";

export type TypedFreeActionKind =
  | "move"
  | "combat"
  | "melee"
  | "ranged"
  | "magic"
  | "enchantment"
  | "search"
  | "open_door";

export type ConcreteActionType =
  | "move"
  | "melee"
  | "ranged"
  | "magic"
  | "enchantment"
  | "search"
  | "open_door";

export type CoreSurvivorId = "ann" | "baldric" | "clovis" | "nelly" | "samson" | "silas";

export type SkillTierWithChoice = "orange" | "red";

export type SkillId =
  | "plus_1_action"
  | "plus_1_damage_combat"
  | "plus_1_damage_magic"
  | "plus_1_damage_melee"
  | "plus_1_damage_ranged"
  | "plus_1_damage_with_equipment"
  | "plus_1_to_dice_roll_combat"
  | "plus_1_to_dice_roll_magic"
  | "plus_1_to_dice_roll_melee"
  | "plus_1_to_dice_roll_ranged"
  | "plus_1_die_combat"
  | "plus_1_die_magic"
  | "plus_1_die_melee"
  | "plus_1_die_ranged"
  | "plus_1_free_combat_action"
  | "plus_1_free_enchantment_action"
  | "plus_1_free_magic_action"
  | "plus_1_free_melee_action"
  | "plus_1_free_move_action"
  | "plus_1_free_ranged_action"
  | "plus_1_free_search_action"
  | "plus_1_max_range"
  | "plus_1_zone_per_move"
  | "two_zones_per_move_action"
  | "ambidextrous"
  | "barbarian"
  | "blitz"
  | "bloodlust_combat"
  | "bloodlust_magic"
  | "bloodlust_melee"
  | "bloodlust_ranged"
  | "born_leader"
  | "break_in"
  | "charge"
  | "collector"
  | "destiny"
  | "free_reload"
  | "frenzy_combat"
  | "frenzy_magic"
  | "frenzy_melee"
  | "frenzy_ranged"
  | "hit_and_run"
  | "hold_your_nose"
  | "ironclad"
  | "iron_hide"
  | "iron_rain"
  | "is_that_all_youve_got"
  | "jump"
  | "lifesaver"
  | "lock_it_down"
  | "loud"
  | "low_profile"
  | "lucky"
  | "mana_rain"
  | "marksman"
  | "matching_set"
  | "medic"
  | "point_blank"
  | "reaper_combat"
  | "reaper_magic"
  | "reaper_melee"
  | "reaper_ranged"
  | "regeneration"
  | "roll_6_plus_1_die_combat"
  | "roll_6_plus_1_die_magic"
  | "roll_6_plus_1_die_melee"
  | "roll_6_plus_1_die_ranged"
  | "rotten"
  | "scavenger"
  | "search_plus_1_card"
  | "shove"
  | "slippery"
  | "spellbook"
  | "spellcaster"
  | "sprint"
  | "super_strength"
  | "starts_with_equipment"
  | "steady_hand"
  | "swordmaster"
  | "tactician"
  | "taunt"
  | "tough"
  | "transmutation"
  | "trick_shot"
  | "zombie_link";

export interface SkillEffect {
  readonly kind:
    | "bonus_actions"
    | "bonus_dice"
    | "accuracy_modifier"
    | "damage_modifier"
    | "free_move"
    | "damage_reduction"
    | "typed_free_action"
    | "armor_roll"
    | "range_modifier"
    | "movement_modifier"
    | "defense_modifier"
    | "search_modifier"
    | "special_action"
    | "passive";
  readonly value: number;
  readonly combatType?: CombatActionType | "combat";
  readonly typedFreeAction?: TypedFreeActionKind;
}

export interface GlossarySkillDefinition {
  readonly id: SkillId;
  readonly name: string;
  readonly namePt: string;
  readonly description: string;
  readonly category: SkillCategory;
  readonly trigger: SkillTrigger;
  readonly typedFreeAction?: TypedFreeActionKind;
  readonly allowedActionTypes?: readonly ConcreteActionType[];
  readonly combatType?: CombatActionType | "combat";
  readonly oncePerTurn?: boolean;
  readonly parameterized?: "zombie_type" | "equipment";
  readonly effect: SkillEffect;
}

export interface SkillDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly trigger: SkillTrigger;
  readonly unlockAt: DangerLevel;
  readonly effect: SkillEffect;
  readonly priority?: number;
  readonly skillId?: SkillId;
  readonly category?: SkillCategory;
  readonly typedFreeAction?: TypedFreeActionKind;
}

export interface SurvivorSkillTree {
  readonly survivorId: CoreSurvivorId;
  readonly name: string;
  readonly bodySlotEquipmentId: string;
  readonly defaultStartingItemId: string;
  readonly blue: SkillId;
  readonly yellow: SkillId;
  readonly orange: readonly [SkillId, SkillId];
  readonly red: readonly [SkillId, SkillId, SkillId];
}

export interface PendingSkillChoice {
  readonly tier: SkillTierWithChoice;
  readonly options: readonly SkillId[];
}

export interface CharacterDefinition {
  readonly id: string;
  readonly name: string;
  readonly maxHealth: number;
  readonly baseActionsPerTurn: number;
  readonly startingItemIds: readonly string[];
  readonly skills: readonly SkillDefinition[];
  readonly bodySlotEquipmentId?: string;
  readonly skillTree?: SurvivorSkillTree;
}

export interface CharacterState {
  readonly characterId: string;
  readonly controllerId: string;
  readonly zoneId: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly xp: number;
  readonly dangerLevel: DangerLevel;
  readonly actionsRemaining: number;
  readonly unlockedSkillIds: readonly string[];
  readonly conditions: readonly string[];
  readonly pressureLevel: number;
  readonly selectedTierSkills?: Readonly<Partial<Record<SkillTierWithChoice, SkillId>>>;
  readonly pendingSkillChoices?: readonly PendingSkillChoice[];
  readonly typedFreeActionsRemaining?: Readonly<Partial<Record<TypedFreeActionKind, number>>>;
  readonly usedOncePerTurnSkills?: readonly SkillId[];
  readonly rottenActive?: boolean;
  readonly toughUsedThisZombiePhase?: boolean;
  readonly bornLeaderBonusActions?: number;
  readonly pendingHitAndRunMoves?: number;
  readonly pendingBlitzMoves?: number;
  readonly skillParameters?: Readonly<Partial<Record<SkillId, string>>>;
}

export interface PressureState {
  readonly level: number;
  readonly lightsLost: number;
  readonly scenarioId: string;
}

export interface AwardXpResult {
  readonly survivor: CharacterState;
  readonly previousXp: number;
  readonly newXp: number;
  readonly previousDangerLevel: DangerLevel;
  readonly newDangerLevel: DangerLevel;
  readonly crossedLevels: readonly DangerLevel[];
  readonly immediateBonusActions: number;
  readonly newlyUnlockedSkillIds: readonly SkillId[];
  readonly pendingSkillChoices: readonly PendingSkillChoice[];
}

export type SkillSelectionErrorCode =
  | "TIER_NOT_REACHED"
  | "TIER_ALREADY_SELECTED"
  | "INVALID_SKILL_FOR_TIER"
  | "UNKNOWN_SURVIVOR_TREE";

export type SelectTierSkillResult =
  | {
      readonly ok: true;
      readonly survivor: CharacterState;
      readonly tier: SkillTierWithChoice;
      readonly selectedSkillId: SkillId;
      readonly remainingPendingChoices: readonly PendingSkillChoice[];
    }
  | {
      readonly ok: false;
      readonly errorCode: SkillSelectionErrorCode;
      readonly message: string;
    };

export interface CombatModifierContext {
  readonly actionType: CombatActionType;
  readonly isDual?: boolean;
  readonly range?: number;
  readonly baseDice?: number;
  readonly baseDamage?: number;
  readonly baseMinRange?: number;
  readonly baseMaxRange?: number;
  readonly targetZoneZombieCount?: number;
  readonly equipmentId?: string;
  readonly wounds?: number;
}

export interface SurvivorCombatModifiers {
  readonly extraDice: number;
  readonly substituteDiceWithZombieCount: boolean;
  readonly effectiveDice: number | null;
  readonly diceRollBonus: number;
  readonly maxDieResult: 6;
  readonly damageBonus: number;
  readonly overrideMeleeDamageTo: number | null;
  readonly effectiveDamage: number | null;
  readonly maxRangeBonus: number;
  readonly effectiveMaxRange: number | null;
  readonly allowRangeZeroOverride: boolean;
  readonly effectiveMinRange: number | null;
  readonly canChooseTargetsFreely: boolean;
  readonly ignoreFriendlyFire: boolean;
  readonly treatAsDual: boolean;
  readonly reaperExtraKill: boolean;
  readonly explodingSixes: boolean;
  readonly freeReload: boolean;
  readonly canSplitDualTargets: boolean;
  readonly canRerollAllDiceOnce: boolean;
  readonly spellbookActive: boolean;
}

export interface DefenseModifierContext {
  readonly hasEquippedArmor?: boolean;
  readonly equippedArmorTarget?: number | null;
  readonly incomingWounds?: number;
  readonly attackerZombieType?: string;
  readonly isFriendlyFire?: boolean;
  readonly isAbomination?: boolean;
  readonly isDragonFire?: boolean;
  readonly availableDiscardableEquipmentCount?: number;
}

export interface SurvivorDefenseModifiers {
  readonly baseArmorTarget: number | null;
  readonly armorRollBonus: number;
  readonly maxDieResult: 6;
  readonly armorNegatedBySource: boolean;
  readonly canRerollArmorOnce: boolean;
  readonly ignoreFirstWoundThisZombiePhase: boolean;
  readonly immuneToFriendlyFire: boolean;
  readonly canNegateWoundByDiscardingEquipment: boolean;
  readonly maxWoundsNegatableByDiscard: number;
  readonly immuneToZombieTypes: readonly string[];
  readonly regeneratesAtEndOfRound: boolean;
  readonly ignoredByZombies: boolean;
}

export interface TypedFreeActionSlot {
  readonly skillId: SkillId;
  readonly typedFreeAction: TypedFreeActionKind;
  readonly allowedActionTypes: readonly ConcreteActionType[];
  readonly remaining: number;
}

export interface SurvivorFreeActionPool {
  readonly totalTypedFreeActions: number;
  readonly byType: Readonly<Record<TypedFreeActionKind, number>>;
  readonly slots: readonly TypedFreeActionSlot[];
}

export interface ConsumeFreeActionResult {
  readonly ok: boolean;
  readonly survivor: CharacterState;
  readonly consumedFrom?: TypedFreeActionKind;
  readonly reason?: string;
}

export interface MovementModifierContext {
  readonly startingZoneZombieCount?: number;
}

export interface SurvivorMovementModifiers {
  readonly zonesPerMoveAction: number;
  readonly sprintMaxZones: number | null;
  readonly sprintAvailable: boolean;
  readonly extraApPerZombieOnExit: number;
  readonly totalExitApCost: number;
  readonly ignoresZombiesOnExit: boolean;
  readonly stopsOnEnteringZombieZone: boolean;
  readonly jumpAvailable: boolean;
  readonly chargeAvailable: boolean;
  readonly hitAndRunEnabled: boolean;
  readonly blitzEnabled: boolean;
  readonly freeMoveActions: number;
  readonly pendingFreeMoves: number;
}

export interface SurvivorSearchModifiers {
  readonly extraCards: number;
  readonly totalCardsDrawn: number;
  readonly canSearchAnyZone: boolean;
  readonly matchingSetDualCopy: boolean;
  readonly destinyRerollAvailable: boolean;
  readonly holdYourNoseAvailable: boolean;
  readonly freeSearchActions: number;
  readonly maxSearchesPerTurn: 1;
}

export interface AfterAttackHookInput {
  readonly actionType: CombatActionType;
  readonly zombiesKilled: number;
  readonly killedLastZombieInZone?: boolean;
  readonly hitsScored?: number;
}

export interface AfterAttackHookResult {
  readonly survivor: CharacterState;
  readonly triggeredSkills: readonly SkillId[];
  readonly grantedFreeMoveAction: boolean;
  readonly freeMoveIgnoresZombiesOnExit: boolean;
  readonly reaperAvailable: boolean;
}

export type SpecialSkillActionRequest =
  | {
      readonly skillId:
        | "bloodlust_melee"
        | "bloodlust_ranged"
        | "bloodlust_magic"
        | "bloodlust_combat";
      readonly targetZoneId: string;
      readonly distance: number;
      readonly targetZoneZombieCount: number;
    }
  | {
      readonly skillId: "charge";
      readonly targetZoneId: string;
      readonly distance: number;
      readonly targetZoneZombieCount: number;
    }
  | {
      readonly skillId: "sprint";
      readonly targetZoneId: string;
      readonly distance: number;
    }
  | {
      readonly skillId: "jump";
      readonly targetZoneId: string;
      readonly distance: number;
      readonly hasLineOfSight: boolean;
      readonly startingZoneZombieCount?: number;
    }
  | {
      readonly skillId: "shove";
      readonly targetZoneId: string;
      readonly distance: number;
      readonly hasClearPath: boolean;
      readonly zombiesInCurrentZone: number;
    }
  | {
      readonly skillId: "taunt";
      readonly targetZoneId: string;
      readonly hasLineOfSight: boolean;
      readonly distance?: number;
      readonly zombiesInTargetZone: number;
    }
  | {
      readonly skillId: "born_leader";
      readonly allySurvivorId: string;
    }
  | {
      readonly skillId: "lifesaver";
      readonly sourceZoneId: string;
      readonly distance: number;
      readonly hasClearPath: boolean;
      readonly involvesVault?: boolean;
      readonly zombiesInSourceZone: number;
      readonly rescuedSurvivorIds: readonly string[];
    }
  | {
      readonly skillId: "medic";
      readonly targetSurvivorId: string;
      readonly sameZone: boolean;
      readonly targetWounds: number;
    }
  | {
      readonly skillId: "lock_it_down";
      readonly doorId: string;
      readonly doorCurrentlyOpen: boolean;
    }
  | {
      readonly skillId: "loud";
    }
  | {
      readonly skillId: "transmutation";
      readonly discardedEquipmentId: string;
    }
  | {
      readonly skillId: "break_in";
      readonly doorId: string;
      readonly prerequisitesMet?: boolean;
    }
  | {
      readonly skillId: "is_that_all_youve_got";
      readonly discardedEquipmentIds: readonly string[];
      readonly incomingWounds: number;
    };

export interface SpecialSkillActionResult {
  readonly ok: boolean;
  readonly survivor: CharacterState;
  readonly errorCode?: string;
  readonly message?: string;
  readonly apCost: number;
  readonly movedToZoneId?: string;
  readonly grantedFreeAction?: TypedFreeActionKind;
  readonly affectedZoneId?: string;
  readonly pushedZombieCount?: number;
  readonly tauntedZombieCount?: number;
  readonly allyGrantedBonusAction?: string;
  readonly rescuedSurvivorIds?: readonly string[];
  readonly healedSurvivorId?: string;
  readonly healedWounds?: number;
  readonly closedDoorId?: string;
  readonly openedDoorId?: string;
  readonly makesNoise?: boolean;
  readonly negatedWounds?: number;
  readonly loudZoneId?: string;
  readonly drawReplacementEquipment?: boolean;
}
