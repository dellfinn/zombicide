import type {
  EquipmentDeck,
  ItemInstance,
  ItemInstanceId,
} from '../equipment/types.ts'
import type { InventoryErrorCode } from './errors.ts'

export type InventorySlot = 'hands' | 'backpack' | 'armor'

export interface InventoryConfig {
  readonly handCapacity?: number
  readonly backpackCapacity?: number
}

export interface InventoryState {
  readonly ownerId: string
  readonly handCapacity: number
  readonly backpackCapacity: number
  readonly hands: readonly ItemInstance[]
  readonly backpack: readonly ItemInstance[]
  readonly armor: ItemInstance | null
}

export type InventoryEvent =
  | {
      readonly type: 'ITEM_DRAWN'
      readonly ownerId: string
      readonly instanceId: ItemInstanceId
      readonly definitionId: string
      readonly slot: InventorySlot
      readonly reshuffled: boolean
    }
  | {
      readonly type: 'ITEM_EQUIPPED'
      readonly ownerId: string
      readonly instanceId: ItemInstanceId
      readonly slot: 'hands' | 'armor'
    }
  | {
      readonly type: 'ITEM_UNEQUIPPED'
      readonly ownerId: string
      readonly instanceId: ItemInstanceId
    }
  | {
      readonly type: 'ITEM_DISCARDED'
      readonly ownerId: string
      readonly instanceId: ItemInstanceId
    }
  | {
      readonly type: 'ITEM_TRANSFERRED'
      readonly fromOwnerId: string
      readonly toOwnerId: string
      readonly sentIds: readonly ItemInstanceId[]
      readonly receivedIds: readonly ItemInstanceId[]
    }

export interface SearchResult {
  readonly ok: boolean
  readonly deck: EquipmentDeck
  readonly inventory: InventoryState
  readonly item?: ItemInstance
  readonly errorCode?: InventoryErrorCode
  readonly errorMessage?: string
  readonly events: readonly InventoryEvent[]
}

export interface InventoryMutationResult {
  readonly ok: boolean
  readonly inventory: InventoryState
  readonly deck?: EquipmentDeck
  readonly errorCode?: InventoryErrorCode
  readonly errorMessage?: string
  readonly events: readonly InventoryEvent[]
}

export interface TradeOptions {
  readonly requireSameZone?: boolean
  readonly fromZoneId?: string
  readonly toZoneId?: string
}

export interface TradeResult {
  readonly ok: boolean
  readonly fromInventory: InventoryState
  readonly toInventory: InventoryState
  readonly errorCode?: InventoryErrorCode
  readonly errorMessage?: string
  readonly events: readonly InventoryEvent[]
}

export interface ConservationCheck {
  readonly valid: boolean
  readonly totalFound: number
  readonly expectedTotal: number
  readonly duplicateInstanceIds: readonly ItemInstanceId[]
}
