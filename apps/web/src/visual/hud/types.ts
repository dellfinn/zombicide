import type { ReactNode } from "react";
import type { DangerLevel } from "../../../../../packages/engine/characters/types";
import type {
  MissionObjective,
  MissionStatus,
  ObjectiveTokenState,
  OfficialQuestObjective,
} from "../../../../../packages/engine/missions/types";
import type {
  ActionAvailability,
  BoardViewModel,
  CharacterSheetViewModel,
  EquippedItemView,
} from "../../../../../packages/engine/view/types";

export type {
  ActionAvailability,
  BoardViewModel,
  CharacterSheetViewModel,
  DangerLevel,
  EquippedItemView,
  MissionObjective,
  MissionStatus,
  ObjectiveTokenState,
  OfficialQuestObjective,
};

export type HudActionKind =
  | "move"
  | "search"
  | "equip"
  | "trade"
  | "attack"
  | "open_door"
  | "make_noise"
  | "interact"
  | "end_turn";

export type HudActionIntent =
  | { readonly type: "move"; readonly characterId: string }
  | { readonly type: "search"; readonly characterId: string }
  | {
      readonly type: "equip";
      readonly characterId: string;
      readonly itemInstanceId?: string;
    }
  | { readonly type: "trade"; readonly characterId: string }
  | {
      readonly type: "attack";
      readonly characterId: string;
      readonly weaponInstanceId?: string;
    }
  | { readonly type: "open_door"; readonly characterId: string }
  | { readonly type: "make_noise"; readonly characterId: string }
  | { readonly type: "interact"; readonly characterId: string }
  | { readonly type: "end_turn"; readonly characterId: string };

export interface HudActionButtonView {
  readonly kind: HudActionKind;
  readonly label: string;
  readonly shortLabel: string;
  readonly shortcut: string;
  readonly enabled: boolean;
  readonly disabledReason: string | null;
  readonly isPrimary: boolean;
  readonly isDestructive?: boolean;
}

export interface ActionBarExtraAvailability {
  readonly canEquip?: boolean;
  readonly equipDisabledReason?: string | null;
  readonly canInteract?: boolean;
  readonly interactDisabledReason?: string | null;
  readonly interactLabel?: string;
  readonly interactShortLabel?: string;
}

export interface FormattedDangerLevel {
  readonly level: DangerLevel;
  readonly label: string;
  readonly badgeClass: "blue" | "yellow" | "orange" | "red";
}

export interface FormattedEquipmentSlot {
  readonly slotIndex: number;
  readonly item: EquippedItemView | null;
  readonly emptyLabel: string;
}

export interface FormattedCharacterSheet {
  readonly characterId: string;
  readonly name: string;
  readonly controllerId: string;
  readonly zoneId: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly healthText: string;
  readonly healthPercent: number;
  readonly isHealthCritical: boolean;
  readonly isDefeated: boolean;
  readonly actionsRemaining: number;
  readonly actionsText: string;
  readonly xp: number;
  readonly danger: FormattedDangerLevel;
  readonly pressureLevel: number;
  readonly pressureLabel: string;
  readonly isActiveTurn: boolean;
  readonly unlockedSkills: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
  }[];
  readonly handSlots: readonly FormattedEquipmentSlot[];
  readonly armor: EquippedItemView | null;
  readonly backpackSlots: readonly FormattedEquipmentSlot[];
  readonly handSummary: string;
  readonly backpackSummary: string;
}

export interface EliminatedEnemySummary {
  readonly id: string;
  readonly name: string;
}

export interface CombatResultView {
  readonly attackId: string;
  readonly attackerId: string;
  readonly attackerName: string;
  readonly weaponName: string;
  readonly targetName: string;
  readonly rolls: readonly number[];
  readonly effectiveRolls?: readonly number[];
  readonly accuracy: number;
  readonly hits: number;
  readonly totalDamage: number;
  readonly armorBlocked?: boolean;
  readonly eliminatedEnemies: readonly EliminatedEnemySummary[];
  readonly xpGained: number;
  readonly timestamp?: string;
}

export interface FormattedDieResult {
  readonly index: number;
  readonly raw: number;
  readonly effective: number;
  readonly isHit: boolean;
}

export interface FormattedCombatResult {
  readonly attackId: string;
  readonly headline: string;
  readonly thresholdLabel: string;
  readonly dice: readonly FormattedDieResult[];
  readonly hitsLabel: string;
  readonly damageLabel: string;
  readonly armorBlocked: boolean;
  readonly eliminatedLabel: string | null;
  readonly xpLabel: string;
  readonly isHitSuccess: boolean;
}

export type HudMatchPhase = "players" | "enemies" | "spawn" | "ended";

export interface MissionStatusView {
  readonly missionId: string;
  readonly missionName: string;
  readonly round: number;
  readonly phase: HudMatchPhase;
  readonly activePlayerId: string;
  readonly activePlayerName: string;
  readonly status: MissionStatus;
  readonly objective: MissionObjective;
  readonly officialQuest?: OfficialQuestObjective;
  readonly objectiveTokens?: Readonly<Record<string, ObjectiveTokenState>>;
  readonly killedEnemiesByType?: Readonly<Record<string, number>>;
  readonly vaultArtifactsTakenCount?: number;
  readonly activeBeaconZones: readonly string[];
  readonly litZones: readonly string[];
  readonly beaconHoldRounds?: number;
  readonly cartZoneId?: string;
  readonly pressureLevel: number;
  readonly outcomeReason?: string;
}

export interface FormattedMissionStatus {
  readonly missionId: string;
  readonly missionName: string;
  readonly roundLabel: string;
  readonly phase: HudMatchPhase;
  readonly phaseLabel: string;
  readonly activePlayerName: string;
  readonly status: MissionStatus;
  readonly statusLabel: string;
  readonly objectiveTitle: string;
  readonly objectiveProgressText: string;
  readonly counterLabel?: string;
  readonly beaconsCountText: string;
  readonly litZonesCount: number;
  readonly pressureLevel: number;
  readonly isEnded: boolean;
  readonly outcomeTitle: string | null;
  readonly outcomeDescription: string | null;
}

export type HudEventCategory = "system" | "action" | "combat" | "mission" | "rejection";

export interface HudLogEntry {
  readonly id: string;
  readonly sequence: number;
  readonly timestamp: string;
  readonly category: HudEventCategory;
  readonly actorName?: string;
  readonly message: string;
  readonly rejectionCode?: string;
  readonly round?: number;
}

export interface EventLogFilterOptions {
  readonly query?: string;
  readonly category?: HudEventCategory | "all";
  readonly limit?: number;
  readonly order?: "asc" | "desc";
}

export interface FormattedLogEntry {
  readonly id: string;
  readonly sequence: number;
  readonly timestamp: string;
  readonly category: HudEventCategory;
  readonly categoryLabel: string;
  readonly actorName?: string;
  readonly displayMessage: string;
  readonly rejectionCode?: string;
  readonly round?: number;
}

export interface GameHudLayoutProps {
  readonly topLeftSlot?: React.ReactNode;
  readonly topSlot?: React.ReactNode;
  readonly bannerSlot?: React.ReactNode;
  readonly leftSlot?: React.ReactNode;
  readonly rightSlot?: React.ReactNode;
  readonly bottomSlot?: React.ReactNode;
  readonly logSlot?: React.ReactNode;
  readonly className?: string;
  readonly ariaLabel?: string;
}

export interface PartyTurnRailProps {
  readonly sheets: readonly CharacterSheetViewModel[];
  readonly selectedCharacterId: string | null;
  readonly completedTurnPlayerIds?: readonly string[];
  readonly escapedCharacterIds?: readonly string[];
  readonly firstPlayerCharacterId?: string | null;
  readonly invisibleSurvivorIds?: readonly string[];
  readonly speedBonusMovesByChar?: Readonly<Record<string, number>>;
  readonly pendingSkillChoiceCharacterIds?: readonly string[];
  readonly onSelectCharacter: (characterId: string) => void;
  readonly onSwitchActiveSurvivor?: (characterId: string) => void;
  readonly className?: string;
}

export interface CharacterSheetPanelProps {
  readonly referenceNote?: ReactNode;
  readonly sheets: readonly CharacterSheetViewModel[];
  readonly selectedCharacterId: string | null;
  readonly onSelectCharacter: (characterId: string) => void;
  readonly isOpen?: boolean;
  readonly onToggleOpen?: (open: boolean) => void;
  readonly onSelectItem?: (characterId: string, item: EquippedItemView) => void;
  readonly hideSwitcher?: boolean;
  readonly className?: string;
}

export interface ActivatableSkillView {
  readonly skillId: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly apCost: number;
  readonly enabled: boolean;
  readonly disabledReason: string | null;
  readonly isActive?: boolean;
}

export type HudInventoryAction =
  | {
      readonly type: "equip";
      readonly characterId: string;
      readonly instanceId: string;
      readonly targetSlot: "hands" | "leftHand" | "rightHand" | "armor";
    }
  | {
      readonly type: "unequip";
      readonly characterId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "swap";
      readonly characterId: string;
      readonly instanceIdA: string;
      readonly instanceIdB: string;
    }
  | {
      readonly type: "discard";
      readonly characterId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "consume_food";
      readonly characterId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "cast_enchantment";
      readonly characterId: string;
      readonly enchantmentId: "healing" | "invisibility" | "repulse" | "speed";
      readonly copyInstanceId: string;
    }
  | {
      readonly type: "reload_weapon";
      readonly characterId: string;
      readonly weaponInstanceId: string;
    }
  | {
      readonly type: "throw_dragon_bile";
      readonly characterId: string;
      readonly instanceId: string;
    }
  | {
      readonly type: "ignite_dragon_fire";
      readonly characterId: string;
      readonly instanceId: string;
    };

export interface ActionBarProps {
  readonly sheet: CharacterSheetViewModel | null;
  readonly onIntent: (intent: HudActionIntent) => void;
  readonly onSelectItem?: (characterId: string, item: EquippedItemView) => void;
  readonly onInventoryAction?: (action: HudInventoryAction) => void;
  readonly freeReorganizeAllowed?: boolean;
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[];
  readonly unloadedWeaponIds?: readonly string[];
  readonly hasFreeReload?: boolean;
  readonly canThrowDragonBile?: boolean;
  readonly canIgniteDragonFire?: boolean;
  readonly canCastRepulse?: boolean;
  readonly canCastHealing?: boolean;
  readonly onReloadWeapon?: (weaponInstanceId: string) => void;
  readonly activatableSkills?: readonly ActivatableSkillView[];
  readonly onActivateSkill?: (skillId: string) => void;
  readonly activeWeaponInstanceId?: string | null;
  readonly activeAttackMode?: "melee" | "ranged" | "magic" | null;
  readonly isDualModeWeapon?: boolean;
  readonly onSelectAttackWeapon?: (instanceId: string) => void;
  readonly onCycleAttackMode?: () => void;
  readonly extraAvailability?: ActionBarExtraAvailability;
  readonly pendingAction?: HudActionKind | null;
  readonly activeMode?: HudActionKind | null;
  readonly className?: string;
}

export interface CombatResultBannerProps {
  readonly result: CombatResultView | null;
  readonly onDismiss?: () => void;
  readonly className?: string;
}

export interface MissionStatusHudProps {
  readonly mission: MissionStatusView;
  readonly sheets?: readonly CharacterSheetViewModel[];
  readonly selectedCharacterId?: string | null;
  readonly onSelectCharacter?: (characterId: string) => void;
  readonly onAcknowledgeOutcome?: () => void;
  readonly leadingControl?: React.ReactNode;
  readonly className?: string;
}

export interface EventLogPanelProps {
  readonly entries: readonly HudLogEntry[];
  readonly maxEntries?: number;
  readonly initialOrder?: "asc" | "desc";
  readonly isCollapsed?: boolean;
  readonly onToggleCollapse?: (collapsed: boolean) => void;
  readonly explainRejection?: (code: string | undefined, fallback?: string) => string;
  readonly className?: string;
}
