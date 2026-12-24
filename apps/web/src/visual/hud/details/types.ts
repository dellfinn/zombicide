import type { EquippedItemView } from "../types.ts";

export type ItemSlotLocation = "leftHand" | "rightHand" | "armor" | "backpack";

export type EnchantmentKind = "healing" | "invisibility" | "repulse" | "speed";

export interface ItemWeaponStats {
  readonly range: string;
  readonly dice: string;
  readonly accuracy: string;
  readonly damage: string;
}

export interface ItemDetailTag {
  readonly id: string;
  readonly label: string;
  readonly tone: "gold" | "crimson" | "arcane" | "emerald" | "neutral";
}

export interface ItemDetailInfo {
  readonly definitionId: string;
  readonly name: string;
  readonly categoryLabel: string;
  readonly slotHint: string;
  readonly weaponStats: ItemWeaponStats | null;
  readonly meleeProfile: ItemWeaponStats | null;
  readonly armorRoll: string | null;
  readonly tags: readonly ItemDetailTag[];
  readonly description: string;
  readonly isFood: boolean;
  readonly foodXpBonus: number;
  readonly isEnchantment: boolean;
  readonly enchantmentId: EnchantmentKind | null;
  readonly canEquipInHands: boolean;
  readonly canEquipInArmor: boolean;
  readonly isBackpackPassive: boolean;
}

export type InventoryActionOption =
  | {
      readonly id: string;
      readonly kind: "equip";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly targetSlot: "hands" | "armor";
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "unequip";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "swap";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly swapWithInstanceId: string;
      readonly swapWithName: string;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "consume_food";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly xpBonus: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "cast_enchantment";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enchantmentId: EnchantmentKind;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "reload_weapon";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "throw_dragon_bile";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "ignite_dragon_fire";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: number;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "primary" | "neutral" | "arcane" | "emerald" | "danger";
    }
  | {
      readonly id: string;
      readonly kind: "discard";
      readonly label: string;
      readonly sublabel?: string;
      readonly apCost: 0;
      readonly enabled: boolean;
      readonly disabledReason: string | null;
      readonly tone: "danger";
    };

export interface ComputeItemActionsOptions {
  readonly freeReorganizeAllowed?: boolean;
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[];
  readonly unloadedWeaponIds?: readonly string[];
  readonly hasFreeReload?: boolean;
  readonly canThrowDragonBile?: boolean;
  readonly canIgniteDragonFire?: boolean;
  readonly canCastRepulse?: boolean;
  readonly canCastHealing?: boolean;
}

export interface ItemActionModel {
  readonly details: ItemDetailInfo;
  readonly slotLabel: string;
  readonly isFreeReorganize: boolean;
  readonly actions: readonly InventoryActionOption[];
  readonly note: string | null;
}

export interface InventoryDragSource {
  readonly instanceId: string;
  readonly item: EquippedItemView;
  readonly slotLocation: ItemSlotLocation;
}

export interface InventoryDropTarget {
  readonly slotLocation: ItemSlotLocation;
  readonly existingItem: EquippedItemView | null;
}
