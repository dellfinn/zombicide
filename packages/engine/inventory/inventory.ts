import {
  discardEquipmentCard,
  drawEquipmentCard,
  type DrawCardOptions,
  type EquipmentDeck,
  type ItemDefinition,
  type ItemInstance,
  type ItemInstanceId,
} from '../equipment/index.ts'
import { INVENTORY_ERROR_CODES } from './errors.ts'
import type {
  ConservationCheck,
  InventoryConfig,
  InventoryMutationResult,
  InventorySlot,
  InventoryState,
  SearchResult,
  TradeOptions,
  TradeResult,
} from './types.ts'

export const DEFAULT_HAND_CAPACITY = 2
export const DEFAULT_BACKPACK_CAPACITY = 3

export function createInventory(
  ownerId: string,
  config: InventoryConfig = {},
  initialItems: {
    readonly hands?: readonly ItemInstance[]
    readonly backpack?: readonly ItemInstance[]
    readonly armor?: ItemInstance | null
  } = {},
): InventoryState {
  const handCapacity = config.handCapacity ?? DEFAULT_HAND_CAPACITY
  const backpackCapacity = config.backpackCapacity ?? DEFAULT_BACKPACK_CAPACITY
  if (!Number.isInteger(handCapacity) || handCapacity < 0) {
    throw new Error(`Capacidade de mãos inválida: ${handCapacity}`)
  }
  if (!Number.isInteger(backpackCapacity) || backpackCapacity < 0) {
    throw new Error(`Capacidade de mochila inválida: ${backpackCapacity}`)
  }

  const hands = (initialItems.hands ?? []).map(i => ({ ...i }))
  const backpack = (initialItems.backpack ?? []).map(i => ({ ...i }))
  const armor = initialItems.armor ? { ...initialItems.armor } : null

  if (hands.length > handCapacity) {
    throw new Error('Itens iniciais excedem capacidade das mãos.')
  }
  if (backpack.length > backpackCapacity) {
    throw new Error('Itens iniciais excedem capacidade da mochila.')
  }

  const seen = new Set<ItemInstanceId>()
  for (const item of [...hands, ...backpack, ...(armor ? [armor] : [])]) {
    if (seen.has(item.instanceId)) {
      throw new Error(`Exemplar duplicado no inventário inicial: "${item.instanceId}"`)
    }
    seen.add(item.instanceId)
  }

  return {
    ownerId,
    handCapacity,
    backpackCapacity,
    hands,
    backpack,
    armor,
  }
}

export function listAllInventoryItems(inventory: InventoryState): readonly ItemInstance[] {
  return [
    ...inventory.hands,
    ...inventory.backpack,
    ...(inventory.armor ? [inventory.armor] : []),
  ]
}

export function findItemLocation(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
): { readonly slot: InventorySlot; readonly item: ItemInstance } | undefined {
  const inHands = inventory.hands.find(i => i.instanceId === instanceId)
  if (inHands) return { slot: 'hands', item: inHands }
  const inBackpack = inventory.backpack.find(i => i.instanceId === instanceId)
  if (inBackpack) return { slot: 'backpack', item: inBackpack }
  if (inventory.armor?.instanceId === instanceId) {
    return { slot: 'armor', item: inventory.armor }
  }
  return undefined
}

export function getFreeCapacity(inventory: InventoryState): number {
  return (
    (inventory.handCapacity - inventory.hands.length) +
    (inventory.backpackCapacity - inventory.backpack.length)
  )
}

function getHandsUsed(
  hands: readonly ItemInstance[],
  definitions?: Readonly<Record<string, ItemDefinition>>,
): number {
  if (!definitions) return hands.length
  return hands.reduce((sum, item) => {
    const req = definitions[item.definitionId]?.handsRequired
    return sum + (req !== undefined && req > 0 ? req : 1)
  }, 0)
}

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

export function equipItem(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
  targetSlot: 'hands' | 'armor' = 'hands',
  definitions?: Readonly<Record<string, ItemDefinition>>,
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

  if (found.slot === targetSlot) {
    return {
      ok: false,
      inventory,
      errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
      errorMessage: `Exemplar "${instanceId}" já está equipado em "${targetSlot}".`,
      events: [],
    }
  }

  if (targetSlot === 'armor') {
    const def = definitions?.[found.item.definitionId]
    if (def && !def.equippableInArmorSlot && def.category !== 'armor') {
      return {
        ok: false,
        inventory,
        errorCode: INVENTORY_ERROR_CODES.INVALID_SLOT,
        errorMessage: `Item "${def.name}" não pode ser equipado no espaço de armadura.`,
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

function removeItemsById(
  inventory: InventoryState,
  ids: ReadonlySet<ItemInstanceId>,
): { readonly next: InventoryState; readonly removed: ItemInstance[] } {
  const removed: ItemInstance[] = []
  const hands: ItemInstance[] = []
  const backpack: ItemInstance[] = []
  let armor = inventory.armor

  for (const item of inventory.hands) {
    if (ids.has(item.instanceId)) removed.push({ ...item })
    else hands.push({ ...item })
  }
  for (const item of inventory.backpack) {
    if (ids.has(item.instanceId)) removed.push({ ...item })
    else backpack.push({ ...item })
  }
  if (armor && ids.has(armor.instanceId)) {
    removed.push({ ...armor })
    armor = null
  }

  return {
    next: {
      ...inventory,
      hands,
      backpack,
      armor,
    },
    removed,
  }
}

function placeIncomingItems(
  inventory: InventoryState,
  incoming: readonly ItemInstance[],
): InventoryState | null {
  const hands = [...inventory.hands]
  const backpack = [...inventory.backpack]

  for (const item of incoming) {
    if (backpack.length < inventory.backpackCapacity) {
      backpack.push({ ...item })
    } else if (hands.length < inventory.handCapacity) {
      hands.push({ ...item })
    } else {
      return null
    }
  }

  return {
    ...inventory,
    hands,
    backpack,
  }
}

/**
 * Executa transferência / troca atômica de exemplares entre dois inventários.
 * Se qualquer validação falhar (propriedade, duplicação, zona ou espaço), ambos os inventários permanecem intactos.
 */
export function tradeItems(
  fromInventory: InventoryState,
  toInventory: InventoryState,
  offerInstanceIds: readonly ItemInstanceId[],
  requestInstanceIds: readonly ItemInstanceId[] = [],
  options: TradeOptions = {},
): TradeResult {
  if (fromInventory.ownerId === toInventory.ownerId) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.SAME_OWNER_TRADE,
      errorMessage: 'Não é possível trocar itens consigo mesmo.',
      events: [],
    }
  }

  if (
    options.requireSameZone &&
    (options.fromZoneId === undefined || options.fromZoneId !== options.toZoneId)
  ) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.NOT_SAME_ZONE,
      errorMessage: 'Os participantes precisam estar na mesma zona para trocar itens.',
      events: [],
    }
  }

  const offerSet = new Set(offerInstanceIds)
  const requestSet = new Set(requestInstanceIds)
  if (
    offerSet.size !== offerInstanceIds.length ||
    requestSet.size !== requestInstanceIds.length
  ) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
      errorMessage: 'A lista de troca contém referências duplicadas de exemplares.',
      events: [],
    }
  }

  for (const id of offerSet) {
    if (!findItemLocation(fromInventory, id)) {
      return {
        ok: false,
        fromInventory,
        toInventory,
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${id}" não pertence a "${fromInventory.ownerId}".`,
        events: [],
      }
    }
  }

  for (const id of requestSet) {
    if (!findItemLocation(toInventory, id)) {
      return {
        ok: false,
        fromInventory,
        toInventory,
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${id}" não pertence a "${toInventory.ownerId}".`,
        events: [],
      }
    }
  }

  const fromRemoved = removeItemsById(fromInventory, offerSet)
  const toRemoved = removeItemsById(toInventory, requestSet)

  const nextFrom = placeIncomingItems(fromRemoved.next, toRemoved.removed)
  const nextTo = placeIncomingItems(toRemoved.next, fromRemoved.removed)

  if (!nextFrom || !nextTo) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
      errorMessage: 'Espaço insuficiente para concluir a troca de itens.',
      events: [],
    }
  }

  return {
    ok: true,
    fromInventory: nextFrom,
    toInventory: nextTo,
    events: [
      {
        type: 'ITEM_TRANSFERRED',
        fromOwnerId: fromInventory.ownerId,
        toOwnerId: toInventory.ownerId,
        sentIds: [...offerInstanceIds],
        receivedIds: [...requestInstanceIds],
      },
    ],
  }
}

export function checkInventoryConservation(
  deck: EquipmentDeck,
  inventories: readonly InventoryState[],
  expectedTotal: number,
): ConservationCheck {
  const seen = new Set<ItemInstanceId>()
  const duplicates: ItemInstanceId[] = []

  const register = (items: readonly ItemInstance[]) => {
    for (const item of items) {
      if (seen.has(item.instanceId)) {
        duplicates.push(item.instanceId)
      } else {
        seen.add(item.instanceId)
      }
    }
  }

  register(deck.drawPile)
  register(deck.discardPile)
  for (const inv of inventories) {
    register(listAllInventoryItems(inv))
  }

  const totalFound =
    deck.drawPile.length +
    deck.discardPile.length +
    inventories.reduce((acc, inv) => acc + listAllInventoryItems(inv).length, 0)

  return {
    valid: duplicates.length === 0 && totalFound === expectedTotal,
    totalFound,
    expectedTotal,
    duplicateInstanceIds: duplicates,
  }
}
