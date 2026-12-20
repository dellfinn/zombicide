import {
  drawEquipmentCard,
  type DrawCardOptions,
  type EquipmentDeck,
  type ItemInstance,
  type ItemInstanceId,
} from '../../equipment/index.ts'
import { INVENTORY_ERROR_CODES } from '../errors.ts'
import type {
  InventoryEvent,
  InventorySlot,
  InventoryState,
  ResolveSearchLootOptions,
  ResolveSearchLootResult,
  SearchResult,
} from '../types.ts'
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
} from './slots.ts'

export function searchItem(
  deck: EquipmentDeck,
  inventory: InventoryState,
  options: DrawCardOptions & { readonly preferSlot?: 'hands' | 'backpack' } = {},
): SearchResult {
  const preferSlot = options.preferSlot ?? 'backpack'
  const canPlaceInBackpack = inventory.backpack.length < inventory.backpackCapacity
  const canPlaceInHands = inventory.hands.length < inventory.handCapacity

  let targetSlot: 'hands' | 'backpack' | null = null
  if (preferSlot === 'hands') {
    targetSlot = canPlaceInHands ? 'hands' : canPlaceInBackpack ? 'backpack' : null
  } else {
    targetSlot = canPlaceInBackpack ? 'backpack' : canPlaceInHands ? 'hands' : null
  }

  if (!targetSlot) {
    return {
      ok: false,
      deck,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
      errorMessage: `Inventário de "${inventory.ownerId}" está cheio.`,
      events: [],
    }
  }

  const draw = drawEquipmentCard(deck, options)
  if (!draw.ok) {
    return {
      ok: false,
      deck,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.DECK_EXHAUSTED,
      errorMessage: draw.errorMessage,
      events: [],
    }
  }

  // Regra Black Plague (p. 19): Aaahh!! já foi descartada pelo deck e não ocupa slot do inventário
  if (draw.ambush) {
    return {
      ok: true,
      deck: draw.deck,
      inventory,
      item: draw.card,
      ambush: true,
      spawnType: draw.spawnType ?? 'walker',
      events: [
        {
          type: 'AMBUSH_TRIGGERED',
          ownerId: inventory.ownerId,
          instanceId: draw.card.instanceId,
          definitionId: draw.card.definitionId,
          spawnType: draw.spawnType ?? 'walker',
          reshuffled: draw.reshuffled,
        },
      ],
    }
  }

  const nextInventory: InventoryState =
    targetSlot === 'hands'
      ? {
          ...inventory,
          hands: [...inventory.hands, draw.card],
          backpack: [...inventory.backpack],
        }
      : {
          ...inventory,
          hands: [...inventory.hands],
          backpack: [...inventory.backpack, draw.card],
        }

  return {
    ok: true,
    deck: draw.deck,
    inventory: nextInventory,
    item: draw.card,
    ambush: false,
    events: [
      {
        type: 'ITEM_DRAWN',
        ownerId: inventory.ownerId,
        instanceId: draw.card.instanceId,
        definitionId: draw.card.definitionId,
        slot: targetSlot,
        reshuffled: draw.reshuffled,
      },
    ],
  }
}

/**
 * Resolve o recebimento de uma carta recém-comprada em Search, inclusive quando o
 * inventário já está cheio (8/8): permite descartar qualquer carta existente ou a própria
 * carta recém-comprada (manual Black Plague p. 19).
 */
export function resolveSearchLoot(
  inventory: InventoryState,
  drawnCard: ItemInstance,
  discardCardId?: ItemInstanceId,
  options: ResolveSearchLootOptions = {},
): ResolveSearchLootResult {
  // Descartar a própria carta recém-comprada
  if (discardCardId !== undefined && discardCardId === drawnCard.instanceId) {
    return {
      ok: true,
      inventory,
      keptCard: null,
      discardedCard: { ...drawnCard },
      events: [
        {
          type: 'ITEM_DISCARDED',
          ownerId: inventory.ownerId,
          instanceId: drawnCard.instanceId,
        },
      ],
    }
  }

  let workingInventory = inventory
  let discardedCard: ItemInstance | null = null
  let freedSlot: InventorySlot | undefined

  if (discardCardId !== undefined) {
    const found = findItemLocation(inventory, discardCardId)
    if (!found) {
      return {
        ok: false,
        inventory,
        keptCard: null,
        discardedCard: null,
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${discardCardId}" não encontrado no inventário de "${inventory.ownerId}".`,
        events: [],
      }
    }
    freedSlot = found.slot
    discardedCard = { ...found.item }
    workingInventory = {
      ...inventory,
      hands: inventory.hands.filter(i => i.instanceId !== discardCardId),
      backpack: inventory.backpack.filter(i => i.instanceId !== discardCardId),
      armor: found.slot === 'armor' ? null : inventory.armor,
    }
  }

  const candidateOrder: InventorySlot[] = []
  const pushSlot = (slot: InventorySlot) => {
    if (!candidateOrder.includes(slot)) candidateOrder.push(slot)
  }

  if (options.preferSlot) {
    pushSlot(options.preferSlot === 'body' ? 'armor' : options.preferSlot)
  }
  if (freedSlot) {
    pushSlot(freedSlot)
  }
  pushSlot('backpack')
  pushSlot('hands')
  pushSlot('armor')

  for (const slot of candidateOrder) {
    if (slot === 'backpack') {
      if (workingInventory.backpack.length < workingInventory.backpackCapacity) {
        const nextInventory: InventoryState = {
          ...workingInventory,
          backpack: [...workingInventory.backpack, { ...drawnCard }],
        }
        const events: InventoryEvent[] = []
        if (discardedCard) {
          events.push({
            type: 'ITEM_DISCARDED',
            ownerId: inventory.ownerId,
            instanceId: discardedCard.instanceId,
          })
        }
        return {
          ok: true,
          inventory: nextInventory,
          keptCard: { ...drawnCard },
          discardedCard,
          placedSlot: 'backpack',
          events,
        }
      }
    } else if (slot === 'hands') {
      const requiredHands = options.definitions?.[drawnCard.definitionId]?.handsRequired ?? 1
      const currentHandsUsed = getHandsUsed(workingInventory.hands, options.definitions)
      if (
        canPlaceInHandsSlot(drawnCard, options.definitions) &&
        workingInventory.hands.length < workingInventory.handCapacity &&
        currentHandsUsed + Math.max(1, requiredHands) <= workingInventory.handCapacity
      ) {
        const nextInventory: InventoryState = {
          ...workingInventory,
          hands: [...workingInventory.hands, { ...drawnCard }],
        }
        const events: InventoryEvent[] = []
        if (discardedCard) {
          events.push({
            type: 'ITEM_DISCARDED',
            ownerId: inventory.ownerId,
            instanceId: discardedCard.instanceId,
          })
        }
        return {
          ok: true,
          inventory: nextInventory,
          keptCard: { ...drawnCard },
          discardedCard,
          placedSlot: 'hands',
          events,
        }
      }
    } else if (slot === 'armor') {
      if (workingInventory.armor === null && canEquipInBodySlot(drawnCard, options)) {
        const nextInventory: InventoryState = {
          ...workingInventory,
          armor: { ...drawnCard },
        }
        const events: InventoryEvent[] = []
        if (discardedCard) {
          events.push({
            type: 'ITEM_DISCARDED',
            ownerId: inventory.ownerId,
            instanceId: discardedCard.instanceId,
          })
        }
        return {
          ok: true,
          inventory: nextInventory,
          keptCard: { ...drawnCard },
          discardedCard,
          placedSlot: 'armor',
          events,
        }
      }
    }
  }

  return {
    ok: false,
    inventory,
    keptCard: null,
    discardedCard: null,
    errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
    errorMessage: `Sem espaço compatível no inventário de "${inventory.ownerId}" para "${drawnCard.instanceId}".`,
    events: [],
  }
}
