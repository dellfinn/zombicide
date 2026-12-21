/* oxlint-disable max-lines -- Definições públicas de tipos do módulo de missões e quests oficiais */
import type { DoorId, NavigationGraph, ZoneId } from "../navigation/types.ts";

export type MissionStatus = "in_progress" | "victory" | "defeat";

export type QuestDifficulty = "easy" | "medium" | "hard";
export type QuestNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type ObjectiveTokenColor = "red" | "blue" | "green";
export type ColoredDoorColor = "blue" | "green" | "violet" | "yellow";
export type VaultColor = "violet" | "yellow";

export type QuestRuleTrigger =
  | { readonly kind: "unlock_door_color"; readonly color: ColoredDoorColor }
  | { readonly kind: "activate_spawn_color"; readonly color: "blue" | "green" }
  | { readonly kind: "spawn_necromancer_or_abomination" }
  | { readonly kind: "immediate_zombie_spawn" }
  | { readonly kind: "grant_free_dragon_bile" }
  | { readonly kind: "grant_random_vault_artifact" };

export interface ObjectiveTokenDefinition {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly color: ObjectiveTokenColor;
  readonly hiddenColor?: boolean;
  readonly xpReward?: number;
  readonly label?: string;
  readonly triggers?: readonly QuestRuleTrigger[];
}

export interface ObjectiveTokenState {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly color: ObjectiveTokenColor;
  readonly revealed: boolean;
  readonly taken: boolean;
  readonly takenBySurvivorId?: string;
}

export type DoorUnlockCondition =
  | { readonly kind: "always_openable" }
  | { readonly kind: "objective_color"; readonly color: "blue" | "green" }
  | { readonly kind: "all_objectives" };

export interface ColoredDoorDefinition {
  readonly doorId: DoorId;
  readonly color: ColoredDoorColor;
  readonly zones: readonly [ZoneId, ZoneId];
  readonly unlockCondition: DoorUnlockCondition;
  readonly isVaultDoor?: boolean;
  readonly vaultId?: string;
}

export interface VaultDefinition {
  readonly id: string;
  readonly color: VaultColor;
  readonly zoneId: ZoneId;
  readonly linkedBoardZones: readonly ZoneId[];
  readonly doorIds: readonly DoorId[];
  readonly initialArtifacts: readonly string[];
  readonly searchable: false;
}

export interface VaultState {
  readonly id: string;
  readonly color: VaultColor;
  readonly zoneId: ZoneId;
  readonly remainingArtifacts: readonly string[];
  readonly takenArtifacts: readonly string[];
}

export interface ColoredSpawnZoneDefinition {
  readonly zoneId: ZoneId;
  readonly color: "blue" | "green";
  readonly initiallyActive: boolean;
}

export type QuestGoalRequirement =
  | { readonly kind: "take_all_objectives" }
  | { readonly kind: "take_specific_objective"; readonly objectiveId: string }
  | { readonly kind: "take_vault_artifacts"; readonly count: number }
  | {
      readonly kind: "kill_enemy_type";
      readonly enemyType: "abomination" | "necromancer";
      readonly count: number;
    }
  | { readonly kind: "reach_danger_level"; readonly level: "red"; readonly minXp?: number }
  | { readonly kind: "gather_food_cards"; readonly requiredCards: Readonly<Record<string, number>> }
  | {
      readonly kind: "all_survivors_in_zone_end_phase";
      readonly zoneId: ZoneId;
      readonly requireNoZombies: boolean;
      readonly requireAllStartingAlive?: boolean;
    }
  | {
      readonly kind: "all_survivors_escape";
      readonly exitZoneId: ZoneId;
      readonly requireNoZombies: boolean;
    }
  | { readonly kind: "consolidate_all_spawns_in_zone"; readonly targetZoneId: ZoneId }
  | { readonly kind: "trigger_dragon_fire_in_zone"; readonly targetZoneId: ZoneId };

export interface OfficialQuestObjective {
  readonly kind: "official_quest";
  readonly questNumber: QuestNumber;
  readonly officialTitle: string;
  readonly difficulty: QuestDifficulty;
  readonly ordered?: boolean;
  readonly requirements: readonly QuestGoalRequirement[];
  readonly finalRequirement?: QuestGoalRequirement;
  readonly specialRules: readonly string[];
  readonly excludeNecromancerCards?: boolean;
  readonly abominationAsFatty?: boolean;
  readonly exactSurvivorCount?: number;
  readonly failOnAnySurvivorDeath?: boolean;
}

export type MissionObjective =
  | {
      readonly kind: "beacon_and_exit";
      readonly beaconZoneId: ZoneId;
      readonly exitZoneId: ZoneId;
    }
  | {
      readonly kind: "escort_cart";
      readonly originZoneId: ZoneId;
      readonly destinationZoneId: ZoneId;
    }
  | {
      readonly kind: "hold_beacons";
      readonly beaconZoneIds: readonly [ZoneId, ZoneId];
      readonly requiredRounds: number;
    };

export interface MissionDefinition {
  readonly id: string;
  readonly level: 1 | 2 | 3;
  readonly name: string;
  readonly description: string;
  readonly experimental: boolean;
  readonly graph: NavigationGraph;
  readonly startZoneId: ZoneId;
  readonly initialLitZones: readonly ZoneId[];
  readonly initialResources: Readonly<Record<string, number>>;
  readonly objective: MissionObjective;
  readonly officialQuest?: OfficialQuestObjective;
  readonly objectiveTokens?: readonly ObjectiveTokenDefinition[];
  readonly coloredDoors?: readonly ColoredDoorDefinition[];
  readonly vaults?: readonly VaultDefinition[];
  readonly coloredSpawnZones?: readonly ColoredSpawnZoneDefinition[];
  readonly activeSpawnZones?: readonly ZoneId[];
  readonly necromancerEscapeSpawnLimit?: number;
}

export interface MissionSurvivor {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly alive: boolean;
  readonly xp?: number;
  readonly escaped?: boolean;
  readonly vaultArtifactsTaken?: readonly string[];
}

export interface MissionState {
  readonly missionId: string;
  readonly status: MissionStatus;
  readonly round: number;
  readonly litZones: readonly ZoneId[];
  readonly activeBeaconZones: readonly ZoneId[];
  readonly beaconHoldRounds: number;
  readonly cartZoneId?: ZoneId;
  readonly survivors: Readonly<Record<string, MissionSurvivor>>;
  readonly pressureLevel: number;
  readonly outcomeReason?: string;
  readonly objectiveTokens?: Readonly<Record<string, ObjectiveTokenState>>;
  readonly unlockedDoorIds?: readonly DoorId[];
  readonly openedDoorIds?: readonly DoorId[];
  readonly vaults?: Readonly<Record<string, VaultState>>;
  readonly activeSpawnZones?: readonly ZoneId[];
  readonly activatedSpawnColors?: readonly ("blue" | "green")[];
  readonly activeSpawnTokenCount?: number;
  readonly necromancerEscapeSpawnLimit?: number;
  readonly necromancerEscaped?: boolean;
  readonly killedEnemiesByType?: Readonly<Record<string, number>>;
  readonly teamFoodCards?: Readonly<Record<string, number>>;
  readonly zombieCountByZone?: Readonly<Record<ZoneId, number>>;
  readonly dragonFireZones?: readonly ZoneId[];
  readonly orderedStageCompleted?: number;
  readonly startingSurvivorCount?: number;
}

export interface MissionValidationResult {
  readonly valid: boolean;
  readonly issues: readonly string[];
}

export type MissionCommand =
  | { readonly type: "LIGHT_BEACON"; readonly survivorId: string; readonly zoneId: ZoneId }
  | { readonly type: "EXTINGUISH_LIGHT"; readonly zoneId: ZoneId }
  | { readonly type: "MOVE_SURVIVOR"; readonly survivorId: string; readonly toZoneId: ZoneId }
  | { readonly type: "MOVE_CART"; readonly survivorId: string; readonly toZoneId: ZoneId }
  | { readonly type: "TAKE_OBJECTIVE"; readonly survivorId: string; readonly objectiveId: string }
  | {
      readonly type: "TAKE_VAULT_ARTIFACT";
      readonly survivorId: string;
      readonly vaultId: string;
      readonly artifactId?: string;
    }
  | { readonly type: "OPEN_COLORED_DOOR"; readonly survivorId: string; readonly doorId: DoorId }
  | {
      readonly type: "RECORD_ENEMY_KILL";
      readonly survivorId: string;
      readonly enemyType: "walker" | "runner" | "fatty" | "abomination" | "necromancer";
      readonly xpGained?: number;
    }
  | { readonly type: "RECORD_SURVIVOR_XP"; readonly survivorId: string; readonly xpDelta: number }
  | { readonly type: "UPDATE_TEAM_FOOD"; readonly foodCounts: Readonly<Record<string, number>> }
  | { readonly type: "SET_ZONE_ZOMBIE_COUNT"; readonly zoneId: ZoneId; readonly count: number }
  | { readonly type: "ESCAPE_SURVIVOR"; readonly survivorId: string }
  | { readonly type: "CONSOLIDATE_SPAWN_ZONES"; readonly spawnZones: readonly ZoneId[] }
  | { readonly type: "TRIGGER_DRAGON_FIRE"; readonly survivorId: string; readonly zoneId: ZoneId }
  | { readonly type: "RECORD_NECROMANCER_ESCAPE"; readonly totalSpawnTokensOnBoard?: number }
  | { readonly type: "MARK_SURVIVOR_DEAD"; readonly survivorId: string }
  | { readonly type: "END_ROUND" };

export type MissionEvent =
  | { readonly type: "BEACON_LIT"; readonly zoneId: ZoneId; readonly survivorId: string }
  | { readonly type: "LIGHT_EXTINGUISHED"; readonly zoneId: ZoneId; readonly pressureLevel: number }
  | {
      readonly type: "CART_MOVED";
      readonly fromZoneId: ZoneId;
      readonly toZoneId: ZoneId;
      readonly survivorId: string;
    }
  | {
      readonly type: "OBJECTIVE_TAKEN";
      readonly objectiveId: string;
      readonly zoneId: ZoneId;
      readonly survivorId: string;
      readonly color: ObjectiveTokenColor;
      readonly xpAwarded: number;
    }
  | {
      readonly type: "DOOR_UNLOCKED";
      readonly doorId: DoorId;
      readonly color: ColoredDoorColor;
      readonly unlockedByObjectiveId?: string;
    }
  | {
      readonly type: "COLORED_DOOR_OPENED";
      readonly doorId: DoorId;
      readonly color: ColoredDoorColor;
      readonly survivorId: string;
    }
  | {
      readonly type: "SPAWN_ZONE_ACTIVATED";
      readonly zoneId: ZoneId;
      readonly color: "blue" | "green";
    }
  | {
      readonly type: "QUEST_RULE_TRIGGERED";
      readonly triggerKind: QuestRuleTrigger["kind"];
      readonly zoneId: ZoneId;
      readonly survivorId: string;
      readonly objectiveId: string;
    }
  | {
      readonly type: "VAULT_ARTIFACT_TAKEN";
      readonly vaultId: string;
      readonly zoneId: ZoneId;
      readonly survivorId: string;
      readonly artifactId: string;
      readonly actionCost: 1;
      readonly countsAsSearch: false;
    }
  | { readonly type: "SURVIVOR_ESCAPED"; readonly survivorId: string; readonly exitZoneId: ZoneId }
  | { readonly type: "DRAGON_FIRE_TRIGGERED"; readonly survivorId: string; readonly zoneId: ZoneId }
  | {
      readonly type: "NECROMANCER_ESCAPED";
      readonly totalSpawnTokensOnBoard: number;
      readonly spawnTokenLimit: number;
    }
  | { readonly type: "ROUND_FINISHED"; readonly round: number; readonly beaconHoldRounds: number }
  | { readonly type: "MISSION_COMPLETED"; readonly missionId: string; readonly reason: string }
  | { readonly type: "GAME_OVER"; readonly missionId: string; readonly reason: string };

export interface MissionCommandResult {
  readonly ok: boolean;
  readonly state: MissionState;
  readonly errorCode?:
    | "MISSION_ALREADY_ENDED"
    | "INVALID_SURVIVOR"
    | "INVALID_ZONE"
    | "NOT_AT_TARGET_ZONE"
    | "NO_OPEN_PATH"
    | "CART_NOT_CONFIGURED"
    | "INVALID_OBJECTIVE"
    | "OBJECTIVE_ALREADY_TAKEN"
    | "INVALID_VAULT"
    | "NO_VAULT_ARTIFACTS"
    | "INVALID_DOOR"
    | "DOOR_LOCKED"
    | "EXIT_NOT_CONFIGURED"
    | "ALREADY_ESCAPED"
    | "ZOMBIES_IN_EXIT_ZONE";
  readonly errorMessage?: string;
  readonly events: readonly MissionEvent[];
}
