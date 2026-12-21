export type ItemDefinitionId = string;
export type ItemInstanceId = string;
export type ItemCategory = "weapon" | "armor" | "consumable" | "utility" | "spell" | "event";
export type EquipmentSlotRestriction = "hand" | "body" | "backpack";

export interface ItemDefinition {
  readonly id: ItemDefinitionId;
  readonly name: string;
  readonly category: ItemCategory;
  readonly kind?: "weapon" | "armor" | "consumable" | "utility" | "spell" | "event" | "food";
  readonly handsRequired?: 0 | 1 | 2;
  readonly equippableInArmorSlot?: boolean;
  readonly noisy?: boolean;
  readonly vault?: boolean;
  readonly startingEquipment?: boolean;
  readonly slotRestriction?: EquipmentSlotRestriction;
  readonly xpBonus?: number;
  readonly metadata?: Readonly<Record<string, string | number | boolean | null>>;
}

export interface ItemInstance {
  readonly instanceId: ItemInstanceId;
  readonly definitionId: ItemDefinitionId;
}

export interface EquipmentDeck {
  readonly definitions: Readonly<Record<ItemDefinitionId, ItemDefinition>>;
  readonly drawPile: readonly ItemInstance[];
  readonly discardPile: readonly ItemInstance[];
  readonly removedVaultCards?: readonly ItemInstance[];
}

export interface CreateDeckEntry {
  readonly definition: ItemDefinition;
  readonly copies: number;
}

export interface DrawCardOptions {
  readonly reshuffleDiscardWhenEmpty?: boolean;
  readonly random?: () => number;
}

export type DrawCardResult =
  | {
      readonly ok: true;
      readonly card: ItemInstance;
      readonly deck: EquipmentDeck;
      readonly reshuffled: boolean;
      readonly ambush: boolean;
      readonly spawnType?: "walker";
    }
  | {
      readonly ok: false;
      readonly errorCode: "DECK_EXHAUSTED";
      readonly errorMessage: string;
      readonly deck: EquipmentDeck;
    };
