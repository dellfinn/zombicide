export { INVENTORY_ERROR_CODES } from './errors.ts'
export type { InventoryErrorCode } from './errors.ts'

export type {
  ConservationCheck,
  InventoryConfig,
  InventoryEvent,
  InventoryMutationResult,
  InventorySlot,
  InventoryState,
  SearchResult,
  TradeOptions,
  TradeResult,
} from './types.ts'

export {
  checkInventoryConservation,
  createInventory,
  DEFAULT_BACKPACK_CAPACITY,
  DEFAULT_HAND_CAPACITY,
  discardItem,
  equipItem,
  findItemLocation,
  getFreeCapacity,
  listAllInventoryItems,
  searchItem,
  tradeItems,
  unequipItem,
} from './inventory.ts'
