import type { EquipmentDeck, ItemDefinition, ItemInstance } from "../equipment/index.ts";
import { listAllInventoryItems, type InventoryState } from "../inventory/index.ts";

function collectAllInstanceIds(
  deck: EquipmentDeck,
  inventories: Readonly<Record<string, InventoryState>>,
): Set<string> {
  const ids = new Set<string>();
  for (const card of deck.drawPile) ids.add(card.instanceId);
  for (const card of deck.discardPile) ids.add(card.instanceId);
  for (const card of deck.removedVaultCards ?? []) ids.add(card.instanceId);
  for (const inv of Object.values(inventories)) {
    for (const item of listAllInventoryItems(inv)) ids.add(item.instanceId);
  }
  return ids;
}

function takeFromPile(
  pile: readonly ItemInstance[],
  defId: string,
): { readonly picked: ItemInstance; readonly rest: ItemInstance[] } | null {
  const idx = pile.findIndex((card) => card.definitionId === defId);
  if (idx === -1) return null;
  return {
    picked: { ...pile[idx] },
    rest: [...pile.slice(0, idx), ...pile.slice(idx + 1)],
  };
}

function synthesizeDebugItem(
  deck: EquipmentDeck,
  inventories: Readonly<Record<string, InventoryState>>,
  nextDefinitions: Record<string, ItemDefinition>,
  defId: string,
) {
  const existingIds = collectAllInstanceIds(deck, inventories);
  let seq = 1;
  let instanceId = `debug:${defId}#${seq}`;
  while (existingIds.has(instanceId)) {
    seq += 1;
    instanceId = `debug:${defId}#${seq}`;
  }
  return {
    deck: { ...deck, definitions: nextDefinitions },
    item: { instanceId, definitionId: defId },
    synthesized: true,
  };
}

export function acquireDebugItemInstance(
  deck: EquipmentDeck,
  inventories: Readonly<Record<string, InventoryState>>,
  definition: ItemDefinition,
): {
  readonly deck: EquipmentDeck;
  readonly item: ItemInstance;
  readonly synthesized: boolean;
} {
  const defId = definition.id;
  const nextDefinitions: Record<string, ItemDefinition> =
    defId in deck.definitions
      ? { ...deck.definitions }
      : { ...deck.definitions, [defId]: definition };

  const fromDraw = takeFromPile(deck.drawPile, defId);
  if (fromDraw) {
    return {
      deck: { ...deck, definitions: nextDefinitions, drawPile: fromDraw.rest },
      item: fromDraw.picked,
      synthesized: false,
    };
  }
  const fromDiscard = takeFromPile(deck.discardPile, defId);
  if (fromDiscard) {
    return {
      deck: { ...deck, definitions: nextDefinitions, discardPile: fromDiscard.rest },
      item: fromDiscard.picked,
      synthesized: false,
    };
  }
  const fromVault = takeFromPile(deck.removedVaultCards ?? [], defId);
  if (fromVault) {
    return {
      deck: { ...deck, definitions: nextDefinitions, removedVaultCards: fromVault.rest },
      item: fromVault.picked,
      synthesized: false,
    };
  }
  return synthesizeDebugItem(deck, inventories, nextDefinitions, defId);
}

function placeInHands(inventory: InventoryState, item: ItemInstance, handSlot?: 0 | 1) {
  const nextHands = [...inventory.hands];
  const capacity = Math.max(1, inventory.handCapacity);
  let displaced: ItemInstance | null = null;
  let placedSlotLabel: string;
  if (handSlot !== undefined) {
    if (handSlot < nextHands.length) {
      displaced = nextHands[handSlot];
      nextHands[handSlot] = item;
    } else if (nextHands.length < capacity) {
      nextHands.push(item);
    } else {
      const replaceIdx = Math.min(handSlot, nextHands.length - 1);
      displaced = nextHands[replaceIdx];
      nextHands[replaceIdx] = item;
    }
    placedSlotLabel = `mão ${handSlot + 1}`;
  } else if (nextHands.length < capacity) {
    nextHands.push(item);
    placedSlotLabel = `mão ${nextHands.length}`;
  } else {
    displaced = nextHands[0];
    nextHands[0] = item;
    placedSlotLabel = "mão 1";
  }
  return { nextInventory: { ...inventory, hands: nextHands }, displaced, placedSlotLabel };
}

export function placeDebugItemInInventory(
  inventory: InventoryState,
  item: ItemInstance,
  targetSlot: "hands" | "armor" | "backpack",
  handSlot?: 0 | 1,
): {
  readonly nextInventory: InventoryState;
  readonly displaced: ItemInstance | null;
  readonly placedSlotLabel: string;
} {
  if (targetSlot === "armor") {
    return {
      nextInventory: { ...inventory, armor: item },
      displaced: inventory.armor,
      placedSlotLabel: "armadura",
    };
  }
  if (targetSlot === "backpack") {
    const nextBackpack = [...inventory.backpack];
    let displaced: ItemInstance | null = null;
    if (nextBackpack.length >= inventory.backpackCapacity) {
      displaced = nextBackpack[0] ?? null;
      nextBackpack.splice(0, 1);
    }
    nextBackpack.push(item);
    return {
      nextInventory: { ...inventory, backpack: nextBackpack },
      displaced,
      placedSlotLabel: "mochila",
    };
  }
  return placeInHands(inventory, item, handSlot);
}
