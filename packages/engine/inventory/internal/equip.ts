import {
  discardEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
  type ItemInstanceId,
} from '../../equipment/index.ts'
import { INVENTORY_ERROR_CODES } from '../errors.ts'
import type {
  BodySlotContext,
  ClearInventoryResult,
  ConsumeFoodResult,
  FreeDiscardResult,
  InventoryEvent,
  InventoryMutationResult,
  InventoryState,
} from '../types.ts'
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
  listAllInventoryItems,
} from './slots.ts'

const KNOWN_FOOD_XP_IDS = new Set(['apples', 'salted-meat', 'water'])

export function equipItem(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
  targetSlot: 'hands' | 'armor' | 'body' = 'hands',
  definitions?: Readonly<Record<string, ItemDefinition>>,
  bodyContext?: Omit<BodySlotContext, 'definitions'>,
): InventoryMutationResult {
  const normalizedTarget: 'hands' | 'armor' = targetSlot === 'body' ? 'armor' : targetSlot
  const found = findItemLocation(inventory, instanceId)
  if (!found) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    }
  }

  if (found.slot === normalizedTarget) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
      errorMessage: `Exemplar "${instanceId}" já está equipado em "${normalizedTarget}".`,
      events: [],
    }
  }

  if (normalizedTarget === 'armor') {
    const fullContext: BodySlotContext = {
      ...(definitions !== undefined ? { definitions } : {}),
      ...(bodyContext ?? {}),
    }
    const hasValidationContext =
      definitions !== undefined ||
      bodyContext?.characterSpecialBodyItemId !== undefined ||
      bodyContext?.allowedBodyWeaponIds !== undefined
    if (hasValidationContext && !canEquipInBodySlot(found.item, fullContext)) {
      const defName = definitions?.[found.item.definitionId]?.name ?? found.item.definitionId
      return {
        ok: false,
        inventory,
        errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
        errorMessage: `Item "${defName}" não pode ser equipado no espaço de corpo/armadura.`,
        events: [],
      }
    }
    if (inventory.armor !== null) {
      return {
        ok: false,
        inventory,
        errorCode: INVENTORY_ERROR_CODES.ARMOR_SLOT_OCCUPIED,
        errorMessage: 'Espaço de armadura já está ocupado.',
        events: [],
      }
    }

    const nextInventory: InventoryState = {
      ...inventory,
      hands: inventory.hands.filter(i => i.instanceId !== instanceId),
      backpack: inventory.backpack.filter(i => i.instanceId !== instanceId),
      armor: { ...found.item },
    }
    return {
      ok: true,
      inventory: nextInventory,
      events: [
        {
          type: 'ITEM_EQUIPPED',
          ownerId: inventory.ownerId,
          instanceId,
          slot: 'armor',
        },
      ],
    }
  }

  // Equipar nas mãos
  if (definitions && !canPlaceInHandsSlot(found.item, definitions)) {
    const defName = definitions[found.item.definitionId]?.name ?? found.item.definitionId
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
      errorMessage: `Item "${defName}" não pode ser equipado nas mãos.`,
      events: [],
    }
  }

  const requiredHands = definitions?.[found.item.definitionId]?.handsRequired ?? 1
  const currentHandsUsed = getHandsUsed(inventory.hands, definitions)
  if (currentHandsUsed + Math.max(1, requiredHands) > inventory.handCapacity) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.HANDS_FULL,
      errorMessage: `Espaço insuficiente nas mãos de "${inventory.ownerId}".`,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: [...inventory.hands, { ...found.item }],
    backpack: inventory.backpack.filter(i => i.instanceId !== instanceId),
    armor: found.slot === 'armor' ? null : inventory.armor,
  }

  return {
    ok: true,
    inventory: nextInventory,
    events: [
      {
        type: 'ITEM_EQUIPPED',
        ownerId: inventory.ownerId,
        instanceId,
        slot: 'hands',
      },
    ],
  }
}

export function unequipItem(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
): InventoryMutationResult {
  const found = findItemLocation(inventory, instanceId)
  if (!found) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    }
  }
  if (found.slot === 'backpack') {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
      errorMessage: `Exemplar "${instanceId}" já está na mochila.`,
      events: [],
    }
  }
  if (inventory.backpack.length >= inventory.backpackCapacity) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.BACKPACK_FULL,
      errorMessage: `Mochila de "${inventory.ownerId}" está cheia.`,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: inventory.hands.filter(i => i.instanceId !== instanceId),
    backpack: [...inventory.backpack, { ...found.item }],
    armor: found.slot === 'armor' ? null : inventory.armor,
  }

  return {
    ok: true,
    inventory: nextInventory,
    events: [
      {
        type: 'ITEM_UNEQUIPPED',
        ownerId: inventory.ownerId,
        instanceId,
      },
    ],
  }
}

export function discardItem(
  inventory: InventoryState,
  deck: EquipmentDeck,
  instanceId: ItemInstanceId,
): InventoryMutationResult {
  const found = findItemLocation(inventory, instanceId)
  if (!found) {
    return {
      ok: false,
      inventory,
      deck,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${instanceId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: inventory.hands.filter(i => i.instanceId !== instanceId),
    backpack: inventory.backpack.filter(i => i.instanceId !== instanceId),
    armor: found.slot === 'armor' ? null : inventory.armor,
  }
  const nextDeck = discardEquipmentCard(deck, found.item)

  return {
    ok: true,
    inventory: nextInventory,
    deck: nextDeck,
    events: [
      {
        type: 'ITEM_DISCARDED',
        ownerId: inventory.ownerId,
        instanceId,
      },
    ],
  }
}

/**
 * Descarte gratuito a qualquer momento (manual Black Plague pp. 17, 19).
 */
export function discardItemFree(
  inventory: InventoryState,
  cardId: ItemInstanceId,
): FreeDiscardResult {
  const found = findItemLocation(inventory, cardId)
  if (!found) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${cardId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: inventory.hands.filter(i => i.instanceId !== cardId),
    backpack: inventory.backpack.filter(i => i.instanceId !== cardId),
    armor: found.slot === 'armor' ? null : inventory.armor,
  }

  return {
    ok: true,
    inventory: nextInventory,
    discardedCard: { ...found.item },
    events: [
      {
        type: 'ITEM_DISCARDED',
        ownerId: inventory.ownerId,
        instanceId: cardId,
      },
    ],
  }
}

/**
 * Descarta todos os itens (mãos, corpo e mochila) ao morrer um sobrevivente (manual Black Plague pp. 12, 23).
 */
export function clearInventoryToDiscard(inventory: InventoryState): ClearInventoryResult {
  const discardedCards = listAllInventoryItems(inventory).map(item => ({ ...item }))
  const nextInventory: InventoryState = {
    ...inventory,
    hands: [],
    backpack: [],
    armor: null,
  }
  const events: InventoryEvent[] = discardedCards.map(card => ({
    type: 'ITEM_DISCARDED',
    ownerId: inventory.ownerId,
    instanceId: card.instanceId,
  }))

  return {
    inventory: nextInventory,
    discardedCards,
    events,
  }
}

/**
 * Consome uma carta de comida (xpBonus > 0, ex.: apples, salted-meat, water),
 * descartando-a e retornando o XP ganho.
 */
export function consumeFoodForXp(
  inventory: InventoryState,
  cardId: ItemInstanceId,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): ConsumeFoodResult {
  const found = findItemLocation(inventory, cardId)
  if (!found) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      xpGained: 0,
      errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
      errorMessage: `Exemplar "${cardId}" não encontrado no inventário de "${inventory.ownerId}".`,
      events: [],
    }
  }

  const def = definitions?.[found.item.definitionId]
  let xpBonus = 0
  if (typeof def?.xpBonus === 'number') {
    xpBonus = def.xpBonus
  } else if (typeof def?.metadata?.xpBonus === 'number') {
    xpBonus = def.metadata.xpBonus
  } else if (definitions === undefined && KNOWN_FOOD_XP_IDS.has(found.item.definitionId)) {
    xpBonus = 1
  }

  if (xpBonus <= 0) {
    return {
      ok: false,
      inventory,
      discardedCard: null,
      xpGained: 0,
      errorCode: INVENTORY_ERROR_CODES.INVALID_ITEM,
      errorMessage: `Exemplar "${cardId}" não é uma carta de comida com bônus de XP.`,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: inventory.hands.filter(i => i.instanceId !== cardId),
    backpack: inventory.backpack.filter(i => i.instanceId !== cardId),
    armor: found.slot === 'armor' ? null : inventory.armor,
  }

  return {
    ok: true,
    inventory: nextInventory,
    discardedCard: { ...found.item },
    xpGained: xpBonus,
    events: [
      {
        type: 'FOOD_CONSUMED',
        ownerId: inventory.ownerId,
        instanceId: cardId,
        xpGained: xpBonus,
      },
      {
        type: 'ITEM_DISCARDED',
        ownerId: inventory.ownerId,
        instanceId: cardId,
      },
    ],
  }
}
