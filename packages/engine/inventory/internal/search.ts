/* oxlint-disable max-lines-per-function -- resolução de busca e alocação de loot com múltiplos slots e emboscada Aaahh!! */
import {
  drawEquipmentCard,
  type DrawCardOptions,
  type EquipmentDeck,
  type ItemInstance,
  type ItemInstanceId,
} from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES } from "../errors.ts";
import type {
  InventoryEvent,
  InventorySlot,
  InventoryState,
  ResolveSearchLootOptions,
  ResolveSearchLootResult,
  SearchResult,
} from "../types.ts";
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
} from "./slots.ts";

function resolveTargetSearchSlot(
  inventory: InventoryState,
  preferSlot: "hands" | "backpack",
): "hands" | "backpack" | null {
  const canPlaceInBackpack = inventory.backpack.length < inventory.backpackCapacity;
  const canPlaceInHands = inventory.hands.length < inventory.handCapacity;
  if (preferSlot === "hands") {
    return canPlaceInHands ? "hands" : canPlaceInBackpack ? "backpack" : null;
  }
  return canPlaceInBackpack ? "backpack" : canPlaceInHands ? "hands" : null;
}

export function searchItem(
  deck: EquipmentDeck,
  inventory: InventoryState,
  options: DrawCardOptions & { readonly preferSlot?: "hands" | "backpack" } = {},
): SearchResult {
  const targetSlot = resolveTargetSearchSlot(inventory, options.preferSlot ?? "backpack");
  if (!targetSlot) {
    return {
      ok: false,
      deck,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
      errorMessage: `Inventário de "${inventory.ownerId}" está cheio.`,
      events: [],
    };
  }

  const draw = drawEquipmentCard(deck, options);
  if (!draw.ok) {
    return {
      ok: false,
      deck,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.DECK_EXHAUSTED,
      errorMessage: draw.errorMessage,
      events: [],
    };
  }

  if (draw.ambush) {
    const spawnType = draw.spawnType ?? "walker";
    return {
      ok: true,
      deck: draw.deck,
      inventory,
      item: draw.card,
      ambush: true,
      spawnType,
      events: [
        {
          type: "AMBUSH_TRIGGERED",
          ownerId: inventory.ownerId,
          instanceId: draw.card.instanceId,
          definitionId: draw.card.definitionId,
          spawnType,
          reshuffled: draw.reshuffled,
        },
      ],
    };
  }

  const nextInventory: InventoryState =
    targetSlot === "hands"
      ? { ...inventory, hands: [...inventory.hands, draw.card], backpack: [...inventory.backpack] }
      : { ...inventory, hands: [...inventory.hands], backpack: [...inventory.backpack, draw.card] };

  return {
    ok: true,
    deck: draw.deck,
    inventory: nextInventory,
    item: draw.card,
    ambush: false,
    events: [
      {
        type: "ITEM_DRAWN",
        ownerId: inventory.ownerId,
        instanceId: draw.card.instanceId,
        definitionId: draw.card.definitionId,
        slot: targetSlot,
        reshuffled: draw.reshuffled,
      },
    ],
  };
}

function buildDiscardEvents(ownerId: string, discardedCard: ItemInstance | null): InventoryEvent[] {
  return discardedCard
    ? [{ type: "ITEM_DISCARDED", ownerId, instanceId: discardedCard.instanceId }]
    : [];
}

function tryPlaceLootInSlot(
  workingInventory: InventoryState,
  drawnCard: ItemInstance,
  slot: InventorySlot,
  discardedCard: ItemInstance | null,
  options: ResolveSearchLootOptions,
): ResolveSearchLootResult | null {
  if (slot === "backpack" && workingInventory.backpack.length < workingInventory.backpackCapacity) {
    return {
      ok: true,
      inventory: {
        ...workingInventory,
        backpack: [...workingInventory.backpack, { ...drawnCard }],
      },
      keptCard: { ...drawnCard },
      discardedCard,
      placedSlot: "backpack",
      events: buildDiscardEvents(workingInventory.ownerId, discardedCard),
    };
  }

  if (slot === "hands") {
    const requiredHands = options.definitions?.[drawnCard.definitionId]?.handsRequired ?? 1;
    const currentHandsUsed = getHandsUsed(workingInventory.hands, options.definitions);
    if (
      canPlaceInHandsSlot(drawnCard, options.definitions) &&
      workingInventory.hands.length < workingInventory.handCapacity &&
      currentHandsUsed + Math.max(1, requiredHands) <= workingInventory.handCapacity
    ) {
      return {
        ok: true,
        inventory: { ...workingInventory, hands: [...workingInventory.hands, { ...drawnCard }] },
        keptCard: { ...drawnCard },
        discardedCard,
        placedSlot: "hands",
        events: buildDiscardEvents(workingInventory.ownerId, discardedCard),
      };
    }
  }

  if (
    slot === "armor" &&
    workingInventory.armor === null &&
    canEquipInBodySlot(drawnCard, options)
  ) {
    return {
      ok: true,
      inventory: { ...workingInventory, armor: { ...drawnCard } },
      keptCard: { ...drawnCard },
      discardedCard,
      placedSlot: "armor",
      events: buildDiscardEvents(workingInventory.ownerId, discardedCard),
    };
  }

  return null;
}

function buildLootSlotOrder(
  preferSlot: ResolveSearchLootOptions["preferSlot"],
  freedSlot: InventorySlot | undefined,
): InventorySlot[] {
  const order: InventorySlot[] = [];
  const push = (slot: InventorySlot) => {
    if (!order.includes(slot)) order.push(slot);
  };
  if (preferSlot) push(preferSlot === "body" ? "armor" : preferSlot);
  if (freedSlot) push(freedSlot);
  push("backpack");
  push("hands");
  push("armor");
  return order;
}

export function resolveSearchLoot(
  inventory: InventoryState,
  drawnCard: ItemInstance,
  discardCardId?: ItemInstanceId,
  options: ResolveSearchLootOptions = {},
): ResolveSearchLootResult {
  if (discardCardId !== undefined && discardCardId === drawnCard.instanceId) {
    return {
      ok: true,
      inventory,
      keptCard: null,
      discardedCard: { ...drawnCard },
      events: [
        { type: "ITEM_DISCARDED", ownerId: inventory.ownerId, instanceId: drawnCard.instanceId },
      ],
    };
  }

  let workingInventory = inventory;
  let discardedCard: ItemInstance | null = null;
  let freedSlot: InventorySlot | undefined;

  if (discardCardId !== undefined) {
    const found = findItemLocation(inventory, discardCardId);
    if (!found) {
      return {
        ok: false,
        inventory,
        keptCard: null,
        discardedCard: null,
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${discardCardId}" não encontrado no inventário de "${inventory.ownerId}".`,
        events: [],
      };
    }
    freedSlot = found.slot;
    discardedCard = { ...found.item };
    workingInventory = {
      ...inventory,
      hands: inventory.hands.filter((i) => i.instanceId !== discardCardId),
      backpack: inventory.backpack.filter((i) => i.instanceId !== discardCardId),
      armor: found.slot === "armor" ? null : inventory.armor,
    };
  }

  for (const slot of buildLootSlotOrder(options.preferSlot, freedSlot)) {
    const placed = tryPlaceLootInSlot(workingInventory, drawnCard, slot, discardedCard, options);
    if (placed) return placed;
  }

  return {
    ok: false,
    inventory,
    keptCard: null,
    discardedCard: null,
    errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
    errorMessage: `Sem espaço compatível no inventário de "${inventory.ownerId}" para "${drawnCard.instanceId}".`,
    events: [],
  };
}
