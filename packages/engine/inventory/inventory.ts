export {
  canEquipInBodySlot,
  canUseCardEffectInSlot,
  createInventory,
  DEFAULT_BACKPACK_CAPACITY,
  DEFAULT_HAND_CAPACITY,
  findItemLocation,
  getFreeCapacity,
  listAllInventoryItems,
} from "./internal/slots.ts";

export { resolveSearchLoot, searchItem } from "./internal/search.ts";

export {
  clearInventoryToDiscard,
  consumeFoodForXp,
  discardItem,
  discardItemFree,
  equipItem,
  unequipItem,
} from "./internal/equip.ts";

export { reorganizeInventory, tradeAndReorganize, tradeItems } from "./internal/trade.ts";

export { checkInventoryConservation } from "./internal/conservation.ts";
