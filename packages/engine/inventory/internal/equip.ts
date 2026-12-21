/* oxlint-disable max-lines, max-lines-per-function -- Operações de equipar, desequipar, descartar e consumir comida no inventário */
import {
  discardEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
  type ItemInstanceId,
} from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES } from "../errors.ts";
import type {
  BodySlotContext,
  ClearInventoryResult,
  ConsumeFoodResult,
  FreeDiscardResult,
  InventoryEvent,
  InventoryMutationResult,
  InventoryState,
} from "../types.ts";
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
  listAllInventoryItems,
} from "./slots.ts";

const KNOWN_FOOD_XP_IDS = new Set(["apples", "salted-meat", "water"]);

function failMutation(
  inventory: InventoryState,
  errorCode: NonNullable<InventoryMutationResult["errorCode"]>,
  errorMessage: string,
  deck?: EquipmentDeck,
): InventoryMutationResult {
  return { ok: false, inventory, ...(deck ? { deck } : {}), errorCode, errorMessage, events: [] };
}

function removeFromInventory(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
  slot: "hands" | "backpack" | "armor",
): InventoryState {
  return {
    ...inventory,
    hands: inventory.hands.filter((i) => i.instanceId !== instanceId),
    backpack: inventory.backpack.filter((i) => i.instanceId !== instanceId),
    armor: slot === "armor" ? null : inventory.armor,
  };
}

function equipInArmorSlot(
  inventory: InventoryState,
  item: { readonly instanceId: string; readonly definitionId: string },
  definitions?: Readonly<Record<string, ItemDefinition>>,
  bodyContext?: Omit<BodySlotContext, "definitions">,
): InventoryMutationResult {
  const fullContext: BodySlotContext = {
    ...(definitions !== undefined ? { definitions } : {}),
    ...bodyContext,
  };
  const hasValidationContext =
    definitions !== undefined ||
    bodyContext?.characterSpecialBodyItemId !== undefined ||
    bodyContext?.allowedBodyWeaponIds !== undefined;
  if (hasValidationContext && !canEquipInBodySlot(item, fullContext)) {
    const defName = definitions?.[item.definitionId]?.name ?? item.definitionId;
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.INVALID_SLOT,
      `Item "${defName}" não pode ser equipado no espaço de corpo/armadura.`,
    );
  }
  if (inventory.armor !== null) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.ARMOR_SLOT_OCCUPIED,
      "Espaço de armadura já está ocupado.",
    );
  }
  const nextInventory: InventoryState = {
    ...inventory,
    hands: inventory.hands.filter((i) => i.instanceId !== item.instanceId),
    backpack: inventory.backpack.filter((i) => i.instanceId !== item.instanceId),
    armor: { ...item },
  };
  return {
    ok: true,
    inventory: nextInventory,
    events: [
      {
        type: "ITEM_EQUIPPED",
        ownerId: inventory.ownerId,
        instanceId: item.instanceId,
        slot: "armor",
      },
    ],
  };
}

export function equipItem(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
  targetSlot: "hands" | "armor" | "body" = "hands",
  definitions?: Readonly<Record<string, ItemDefinition>>,
  bodyContext?: Omit<BodySlotContext, "definitions">,
): InventoryMutationResult {
  const normalizedTarget: "hands" | "armor" = targetSlot === "body" ? "armor" : targetSlot;
  const found = findItemLocation(inventory, instanceId);
  if (!found) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
    );
  }
  if (found.slot === normalizedTarget) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.INVALID_SLOT,
      `Exemplar "${instanceId}" já está equipado em "${normalizedTarget}".`,
    );
  }
  if (normalizedTarget === "armor") {
    return equipInArmorSlot(inventory, found.item, definitions, bodyContext);
  }
  if (definitions && !canPlaceInHandsSlot(found.item, definitions)) {
    const defName = definitions[found.item.definitionId]?.name ?? found.item.definitionId;
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.INVALID_SLOT,
      `Item "${defName}" não pode ser equipado nas mãos.`,
    );
  }
  const requiredHands = definitions?.[found.item.definitionId]?.handsRequired ?? 1;
  if (
    getHandsUsed(inventory.hands, definitions) + Math.max(1, requiredHands) >
    inventory.handCapacity
  ) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.HANDS_FULL,
      `Espaço insuficiente nas mãos de "${inventory.ownerId}".`,
    );
  }
  const nextInventory: InventoryState = {
    ...inventory,
    hands: [...inventory.hands, { ...found.item }],
    backpack: inventory.backpack.filter((i) => i.instanceId !== instanceId),
    armor: found.slot === "armor" ? null : inventory.armor,
  };
  return {
    ok: true,
    inventory: nextInventory,
    events: [{ type: "ITEM_EQUIPPED", ownerId: inventory.ownerId, instanceId, slot: "hands" }],
  };
}

export function unequipItem(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
): InventoryMutationResult {
  const found = findItemLocation(inventory, instanceId);
  if (!found) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
    );
  }
  if (found.slot === "backpack") {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.INVALID_SLOT,
      `Exemplar "${instanceId}" já está na mochila.`,
    );
  }
  if (inventory.backpack.length >= inventory.backpackCapacity) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.BACKPACK_FULL,
      `Mochila de "${inventory.ownerId}" está cheia.`,
    );
  }
  const nextInventory: InventoryState = {
    ...removeFromInventory(inventory, instanceId, found.slot),
    backpack: [...inventory.backpack, { ...found.item }],
  };
  return {
    ok: true,
    inventory: nextInventory,
    events: [{ type: "ITEM_UNEQUIPPED", ownerId: inventory.ownerId, instanceId }],
  };
}

export function discardItem(
  inventory: InventoryState,
  deck: EquipmentDeck,
  instanceId: ItemInstanceId,
): InventoryMutationResult {
  const found = findItemLocation(inventory, instanceId);
  if (!found) {
    return failMutation(
      inventory,
      INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
      deck,
    );
  }
  return {
    ok: true,
    inventory: removeFromInventory(inventory, instanceId, found.slot),
    deck: discardEquipmentCard(deck, found.item),
    events: [{ type: "ITEM_DISCARDED", ownerId: inventory.ownerId, instanceId }],
  };
}

export function discardItemFree(
  inventory: InventoryState,
  cardId: ItemInstanceId,
): FreeDiscardResult {
  const found = findItemLocation(inventory, cardId);
  if (!found) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${cardId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    };
  }
  return {
    ok: true,
    inventory: removeFromInventory(inventory, cardId, found.slot),
    discardedCard: { ...found.item },
    events: [{ type: "ITEM_DISCARDED", ownerId: inventory.ownerId, instanceId: cardId }],
  };
}

export function clearInventoryToDiscard(inventory: InventoryState): ClearInventoryResult {
  const discardedCards = listAllInventoryItems(inventory).map((item) => ({
    instanceId: item.instanceId,
    definitionId: item.definitionId,
  }));
  const events: InventoryEvent[] = discardedCards.map((card) => ({
    type: "ITEM_DISCARDED",
    ownerId: inventory.ownerId,
    instanceId: card.instanceId,
  }));
  return {
    inventory: { ...inventory, hands: [], backpack: [], armor: null },
    discardedCards,
    events,
  };
}

function resolveFoodXpBonus(
  definitionId: string,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): number {
  const def = definitions?.[definitionId];
  if (typeof def?.xpBonus === "number") return def.xpBonus;
  if (typeof def?.metadata?.xpBonus === "number") return def.metadata.xpBonus;
  if (definitions === undefined && KNOWN_FOOD_XP_IDS.has(definitionId)) return 1;
  return 0;
}

export function consumeFoodForXp(
  inventory: InventoryState,
  cardId: ItemInstanceId,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): ConsumeFoodResult {
  const found = findItemLocation(inventory, cardId);
  if (!found) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      xpGained: 0,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${cardId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    };
  }
  const xpBonus = resolveFoodXpBonus(found.item.definitionId, definitions);
  if (xpBonus <= 0) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      xpGained: 0,
      errorCode: INVENTORY_ERROR_CODES.INVALID_ITEM,
      errorMessage: `Exemplar "${cardId}" não é uma carta de comida com bônus de XP.`,
      events: [],
    };
  }
  return {
    ok: true,
    inventory: removeFromInventory(inventory, cardId, found.slot),
    discardedCard: { ...found.item },
    xpGained: xpBonus,
    events: [
      { type: "FOOD_CONSUMED", ownerId: inventory.ownerId, instanceId: cardId, xpGained: xpBonus },
      { type: "ITEM_DISCARDED", ownerId: inventory.ownerId, instanceId: cardId },
    ],
  };
}
