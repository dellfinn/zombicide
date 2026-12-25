import type {
  SkillId,
  SkillTierWithChoice,
  SpecialSkillActionRequest,
} from "../characters/types.ts";
import type { ArmorSaveChoiceMode, AttackKind, EnchantmentId } from "../combat/types.ts";
import type { ReorganizeOperation } from "../inventory/types.ts";
import type { DoorId, ZoneId } from "../navigation/types.ts";

export type SoloCommand =
  | {
      readonly type: "select_active_survivor";
      readonly playerId?: string;
      readonly characterId?: string;
    }
  | {
      readonly type: "move";
      readonly targetZoneId: ZoneId;
      readonly pathZoneIds?: readonly ZoneId[];
    }
  | {
      readonly type: "open_door";
      readonly doorId: DoorId;
      readonly roomOrder?: readonly ZoneId[];
      readonly pauseForExtraActivationWounds?: boolean;
    }
  | {
      readonly type: "search";
      readonly preferSlot?: "hands" | "backpack";
      readonly discardCardId?: string;
    }
  | {
      readonly type: "resolve_search_loot";
      readonly discardCardId?: string;
      readonly preferSlot?: "hands" | "backpack" | "body" | "armor";
    }
  | {
      readonly type: "equip";
      readonly instanceId: string;
      readonly targetSlot?: "hands" | "armor" | "body";
    }
  | { readonly type: "unequip"; readonly instanceId: string }
  | { readonly type: "discard"; readonly instanceId: string }
  | { readonly type: "discard_item"; readonly instanceId: string }
  | {
      readonly type: "reorganize";
      readonly operations: readonly ReorganizeOperation[];
      readonly free?: boolean;
    }
  | {
      readonly type: "trade";
      readonly targetCharacterId: string;
      readonly giveToTarget?: readonly string[];
      readonly giveToActor?: readonly string[];
      readonly reorganizeActor?: readonly ReorganizeOperation[];
      readonly reorganizeTarget?: readonly ReorganizeOperation[];
    }
  | { readonly type: "consume_food"; readonly instanceId: string }
  | { readonly type: "make_noise" }
  | {
      readonly type: "cast_enchantment";
      readonly enchantmentId: EnchantmentId;
      readonly copyInstanceId?: string;
      readonly targetSurvivorId?: string;
      readonly targetZoneId?: ZoneId;
      readonly repulseDestinationZoneId?: ZoneId;
    }
  | { readonly type: "pickup_objective"; readonly objectiveId?: string }
  | {
      readonly type: "pickup_vault_artifact";
      readonly vaultId?: string;
      readonly artifactId?: string;
    }
  | {
      readonly type: "attack";
      readonly targetEnemyId?: string;
      readonly targetZoneId?: ZoneId;
      readonly weaponId?: string;
      readonly secondaryWeaponId?: string;
      readonly attackMode?: AttackKind;
      readonly preferredTargetIds?: readonly string[];
      readonly fattyAbominationTieBreak?: "fatty" | "abomination";
      readonly friendlyFireTargetOrder?: readonly string[];
      readonly armorSaveModeBySurvivor?: Readonly<Record<string, ArmorSaveChoiceMode>>;
    }
  | { readonly type: "reload_weapon"; readonly weaponInstanceId?: string }
  | {
      readonly type: "throw_dragon_bile";
      readonly targetZoneId: ZoneId;
      readonly replaceTokenId?: string;
    }
  | { readonly type: "ignite_dragon_fire"; readonly targetZoneId: ZoneId }
  | {
      readonly type: "choose_necromancer_spawn_removal";
      readonly tokenId: string;
      readonly necromancerId?: string;
    }
  | {
      readonly type: "choose_skill";
      readonly tier: SkillTierWithChoice;
      readonly skillId: SkillId;
      readonly characterId?: string;
    }
  | { readonly type: "use_skill_action"; readonly request: SpecialSkillActionRequest }
  | { readonly type: "escape_exit" }
  | { readonly type: "interact" }
  | {
      readonly type: "end_turn";
      readonly woundAllocation?: Readonly<Record<ZoneId, readonly string[]>>;
      readonly tieBreakDirection?: Readonly<Record<string, ZoneId>>;
      readonly armorSaveModeBySurvivor?: Readonly<Record<string, ArmorSaveChoiceMode>>;
      readonly pauseForExtraActivationWounds?: boolean;
    }
  | {
      readonly type: "resolve_extra_activation_wounds";
      readonly woundAllocation?: Readonly<Record<ZoneId, readonly string[]>>;
    };
