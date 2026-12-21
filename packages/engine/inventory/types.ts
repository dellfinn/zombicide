import type {
  EquipmentDeck,
  ItemDefinition,
  ItemInstance,
  ItemInstanceId,
} from "../equipment/types.ts";
import type { InventoryErrorCode } from "./errors.ts";

export type InventorySlot = "hands" | "backpack" | "armor";
export type EquipmentSlotName = "leftHand" | "rightHand" | "hands" | "body" | "armor" | "backpack";

export interface InventoryConfig {
  readonly handCapacity?: number;
  readonly backpackCapacity?: number;
}

export interface InventoryState {
  readonly ownerId: string;
  readonly handCapacity: number;
  readonly backpackCapacity: number;
  readonly hands: readonly ItemInstance[];
  readonly backpack: readonly ItemInstance[];
  readonly armor: ItemInstance | null;
}

export interface BodySlotContext {
  readonly definitions?: Readonly<Record<string, ItemDefinition>>;
  readonly allowedBodyWeaponIds?: readonly string[];
  readonly characterSpecialBodyItemId?: string;
}

export type ReorganizeOperation =
  | {
      readonly type: "move";
      readonly instanceId: ItemInstanceId;
      readonly to: EquipmentSlotName;
    }
  | {
      readonly type: "swap";
      readonly instanceIdA: ItemInstanceId;
      readonly instanceIdB: ItemInstanceId;
    }
  | {
      readonly type: "discard";
      readonly instanceId: ItemInstanceId;
    };

export interface ReorganizeOptions extends BodySlotContext {
  readonly free?: boolean;
  readonly reason?: "action" | "post_search" | "trade";
}

export interface ReorganizeResult {
  readonly ok: boolean;
  readonly inventory: InventoryState;
  readonly discardedCards: readonly ItemInstance[];
  readonly free: boolean;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface TradeAndReorganizePlan {
  readonly giveToB?: readonly ItemInstanceId[];
  readonly giveToA?: readonly ItemInstanceId[];
  readonly reorganizeA?: readonly ReorganizeOperation[];
  readonly reorganizeB?: readonly ReorganizeOperation[];
  readonly requireSameZone?: boolean;
  readonly zoneIdA?: string;
  readonly zoneIdB?: string;
  readonly definitions?: Readonly<Record<string, ItemDefinition>>;
  readonly bodyContextA?: BodySlotContext;
  readonly bodyContextB?: BodySlotContext;
}

export interface TradeAndReorganizeResult {
  readonly ok: boolean;
  readonly invA: InventoryState;
  readonly invB: InventoryState;
  readonly discardedCardsA: readonly ItemInstance[];
  readonly discardedCardsB: readonly ItemInstance[];
  readonly discardedCards: readonly ItemInstance[];
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface FreeDiscardResult {
  readonly ok: boolean;
  readonly inventory: InventoryState;
  readonly discardedCard: ItemInstance | null;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface ClearInventoryResult {
  readonly inventory: InventoryState;
  readonly discardedCards: readonly ItemInstance[];
  readonly events: readonly InventoryEvent[];
}

export interface ConsumeFoodResult {
  readonly ok: boolean;
  readonly inventory: InventoryState;
  readonly discardedCard: ItemInstance | null;
  readonly xpGained: number;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface ResolveSearchLootOptions extends BodySlotContext {
  readonly preferSlot?: "hands" | "backpack" | "body" | "armor";
}

export interface ResolveSearchLootResult {
  readonly ok: boolean;
  readonly inventory: InventoryState;
  readonly keptCard: ItemInstance | null;
  readonly discardedCard: ItemInstance | null;
  readonly placedSlot?: InventorySlot;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export type InventoryEvent =
  | {
      readonly type: "ITEM_DRAWN";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
      readonly definitionId: string;
      readonly slot: InventorySlot;
      readonly reshuffled: boolean;
    }
  | {
      readonly type: "AMBUSH_TRIGGERED";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
      readonly definitionId: string;
      readonly spawnType: "walker";
      readonly reshuffled: boolean;
    }
  | {
      readonly type: "ITEM_EQUIPPED";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
      readonly slot: "hands" | "armor";
    }
  | {
      readonly type: "ITEM_UNEQUIPPED";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
    }
  | {
      readonly type: "ITEM_DISCARDED";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
    }
  | {
      readonly type: "FOOD_CONSUMED";
      readonly ownerId: string;
      readonly instanceId: ItemInstanceId;
      readonly xpGained: number;
    }
  | {
      readonly type: "INVENTORY_REORGANIZED";
      readonly ownerId: string;
      readonly free: boolean;
    }
  | {
      readonly type: "ITEM_TRANSFERRED";
      readonly fromOwnerId: string;
      readonly toOwnerId: string;
      readonly sentIds: readonly ItemInstanceId[];
      readonly receivedIds: readonly ItemInstanceId[];
    };

export interface SearchResult {
  readonly ok: boolean;
  readonly deck: EquipmentDeck;
  readonly inventory: InventoryState;
  readonly item?: ItemInstance;
  readonly ambush?: boolean;
  readonly spawnType?: "walker";
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface InventoryMutationResult {
  readonly ok: boolean;
  readonly inventory: InventoryState;
  readonly deck?: EquipmentDeck;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface TradeOptions {
  readonly requireSameZone?: boolean;
  readonly fromZoneId?: string;
  readonly toZoneId?: string;
}

export interface TradeResult {
  readonly ok: boolean;
  readonly fromInventory: InventoryState;
  readonly toInventory: InventoryState;
  readonly errorCode?: InventoryErrorCode;
  readonly errorMessage?: string;
  readonly events: readonly InventoryEvent[];
}

export interface ConservationCheck {
  readonly valid: boolean;
  readonly totalFound: number;
  readonly expectedTotal: number;
  readonly duplicateInstanceIds: readonly ItemInstanceId[];
}
