import type { EquipmentDeck, ItemInstance, ItemInstanceId } from "../../equipment/index.ts";
import type { ConservationCheck, InventoryState } from "../types.ts";
import { listAllInventoryItems } from "./slots.ts";

export function checkInventoryConservation(
  deck: EquipmentDeck,
  inventories: readonly InventoryState[],
  expectedTotal: number,
): ConservationCheck {
  const seen = new Set<ItemInstanceId>();
  const duplicates: ItemInstanceId[] = [];

  const register = (items: readonly ItemInstance[]) => {
    for (const item of items) {
      if (seen.has(item.instanceId)) {
        duplicates.push(item.instanceId);
      } else {
        seen.add(item.instanceId);
      }
    }
  };

  const removedVaultCards = deck.removedVaultCards ?? [];

  register(deck.drawPile);
  register(deck.discardPile);
  register(removedVaultCards);
  for (const inv of inventories) {
    register(listAllInventoryItems(inv));
  }

  const totalFound =
    deck.drawPile.length +
    deck.discardPile.length +
    removedVaultCards.length +
    inventories.reduce((acc, inv) => acc + listAllInventoryItems(inv).length, 0);

  return {
    valid: duplicates.length === 0 && totalFound === expectedTotal,
    totalFound,
    expectedTotal,
    duplicateInstanceIds: duplicates,
  };
}
