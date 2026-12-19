import {
  discardEquipmentCard,
  drawEquipmentCard,
  type DrawCardOptions,
  type EquipmentDeck,
  type EquipmentSlotRestriction,
  type ItemDefinition,
  type ItemInstance,
  type ItemInstanceId,
} from '../equipment/index.ts'
import { INVENTORY_ERROR_CODES, type InventoryErrorCode } from './errors.ts'
import type {
  BodySlotContext,
  ClearInventoryResult,
  ConservationCheck,
  ConsumeFoodResult,
  EquipmentSlotName,
  FreeDiscardResult,
  InventoryConfig,
  InventoryEvent,
  InventoryMutationResult,
  InventorySlot,
  InventoryState,
  ReorganizeOperation,
  ReorganizeOptions,
  ReorganizeResult,
  ResolveSearchLootOptions,
  ResolveSearchLootResult,
  SearchResult,
  TradeAndReorganizePlan,
  TradeAndReorganizeResult,
  TradeOptions,
  TradeResult,
} from './types.ts'

export const DEFAULT_HAND_CAPACITY = 2
export const DEFAULT_BACKPACK_CAPACITY = 5

const KNOWN_BACKPACK_ONLY_IDS = new Set(['plenty-of-arrows', 'plenty-of-bolts'])
const KNOWN_FOOD_XP_IDS = new Set(['apples', 'salted-meat', 'water'])

function resolveCardDefinition(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): ItemDefinition | undefined {
  if ('category' in card) {
    return card
  }
  return definitions?.[card.definitionId]
}

function resolveCardDefinitionId(card: ItemDefinition | ItemInstance): string {
  return 'category' in card ? card.id : card.definitionId
}

function getEffectiveSlotRestriction(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): EquipmentSlotRestriction {
  const def = resolveCardDefinition(card, definitions)
  const defId = resolveCardDefinitionId(card)

  if (def?.slotRestriction) {
    return def.slotRestriction
  }
  if (def?.metadata?.inBackpack === true || KNOWN_BACKPACK_ONLY_IDS.has(defId)) {
    return 'backpack'
  }
  if (def?.category === 'armor' || def?.equippableInArmorSlot === true) {
    return 'body'
  }
  return 'hand'
}

/**
 * Valida se uma carta pode ser equipada no slot Body (armadura OU arma especial
 * do personagem pela regra "Three Hands", manual Black Plague pp. 17, 32).
 */
export function canEquipInBodySlot(
  card: ItemDefinition | ItemInstance,
  context: BodySlotContext = {},
): boolean {
  const def = resolveCardDefinition(card, context.definitions)
  const defId = resolveCardDefinitionId(card)

  // Cartas exclusivas de mochila nunca podem ir no slot Body
  if (getEffectiveSlotRestriction(card, context.definitions) === 'backpack') {
    return false
  }

  if (def && (def.category === 'armor' || def.equippableInArmorSlot === true || def.slotRestriction === 'body')) {
    return true
  }

  if (context.characterSpecialBodyItemId !== undefined && context.characterSpecialBodyItemId === defId) {
    return true
  }

  if (context.allowedBodyWeaponIds !== undefined && context.allowedBodyWeaponIds.includes(defId)) {
    return true
  }

  return false
}

/**
 * Valida se o efeito de uma carta está ativo no slot informado (manual Black Plague p. 17):
 * - Cartas com ícone "In Backpack" (ex.: plenty-of-arrows, plenty-of-bolts): ativas SOMENTE na mochila.
 * - Cartas com ícone "Body" (armaduras): ativas SOMENTE no slot Body.
 * - Cartas com ícone "In Hand" (armas, magias, encantamentos, tocha, escudo): ativas nas Mãos,
 *   ou no slot Body se for a arma especial "Three Hands" do personagem.
 */
export function canUseCardEffectInSlot(
  card: ItemDefinition | ItemInstance,
  slot: EquipmentSlotName,
  context: BodySlotContext = {},
): boolean {
  const restriction = getEffectiveSlotRestriction(card, context.definitions)
  const normalizedSlot =
    slot === 'leftHand' || slot === 'rightHand' || slot === 'hands'
      ? 'hand'
      : slot === 'body' || slot === 'armor'
        ? 'body'
        : 'backpack'

  if (restriction === 'backpack') {
    return normalizedSlot === 'backpack'
  }
  if (restriction === 'body') {
    return normalizedSlot === 'body'
  }
  if (normalizedSlot === 'hand') {
    return true
  }
  if (normalizedSlot === 'body') {
    return canEquipInBodySlot(card, context)
  }
  return false
}

function canPlaceInHandsSlot(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): boolean {
  const restriction = getEffectiveSlotRestriction(card, definitions)
  return restriction === 'hand'
}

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

interface WorkingInventory {
  hands: ItemInstance[]
  backpack: ItemInstance[]
  body: ItemInstance[]
}

function findInWorking(
  working: WorkingInventory,
  instanceId: ItemInstanceId,
): { container: 'hands' | 'backpack' | 'body'; index: number; item: ItemInstance } | undefined {
  const hIdx = working.hands.findIndex(i => i.instanceId === instanceId)
  if (hIdx !== -1) return { container: 'hands', index: hIdx, item: working.hands[hIdx] }
  const bIdx = working.backpack.findIndex(i => i.instanceId === instanceId)
  if (bIdx !== -1) return { container: 'backpack', index: bIdx, item: working.backpack[bIdx] }
  const bodyIdx = working.body.findIndex(i => i.instanceId === instanceId)
  if (bodyIdx !== -1) return { container: 'body', index: bodyIdx, item: working.body[bodyIdx] }
  return undefined
}

function validateFinalWorkingInventory(
  working: WorkingInventory,
  base: InventoryState,
  context: BodySlotContext,
): { ok: true } | { ok: false; code: InventoryErrorCode; message: string } {
  if (working.body.length > 1) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.ARMOR_SLOT_OCCUPIED,
      message: 'Slot Body suporta no máximo 1 carta por vez.',
    }
  }

  if (working.body.length === 1) {
    const hasContext =
      context.definitions !== undefined ||
      context.characterSpecialBodyItemId !== undefined ||
      context.allowedBodyWeaponIds !== undefined
    if (hasContext && !canEquipInBodySlot(working.body[0], context)) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.INVALID_SLOT,
        message: `Item "${working.body[0].definitionId}" não pode ser equipado no slot Body.`,
      }
    }
  }

  if (working.hands.length > base.handCapacity) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.HANDS_FULL,
      message: `Capacidade das mãos excedida (${working.hands.length}/${base.handCapacity}).`,
    }
  }

  if (context.definitions) {
    for (const item of working.hands) {
      if (!canPlaceInHandsSlot(item, context.definitions)) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.INVALID_SLOT,
          message: `Item "${item.definitionId}" não pode ser equipado nas mãos.`,
        }
      }
    }
    const handsUsed = getHandsUsed(working.hands, context.definitions)
    if (handsUsed > base.handCapacity) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.HANDS_FULL,
        message: `Capacidade efetiva das mãos excedida (${handsUsed}/${base.handCapacity}).`,
      }
    }
  }

  if (working.backpack.length > base.backpackCapacity) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.BACKPACK_FULL,
      message: `Capacidade da mochila excedida (${working.backpack.length}/${base.backpackCapacity}).`,
    }
  }

  const seen = new Set<ItemInstanceId>()
  for (const item of [...working.hands, ...working.backpack, ...working.body]) {
    if (seen.has(item.instanceId)) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
        message: `Exemplar duplicado após reorganização: "${item.instanceId}".`,
      }
    }
    seen.add(item.instanceId)
  }

  return { ok: true }
}

function applyReorganizeOperations(
  working: WorkingInventory,
  operations: readonly ReorganizeOperation[],
): { ok: true; discarded: ItemInstance[] } | { ok: false; code: InventoryErrorCode; message: string } {
  const discarded: ItemInstance[] = []

  for (const op of operations) {
    if (op.type === 'discard') {
      const loc = findInWorking(working, op.instanceId)
      if (!loc) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          message: `Exemplar "${op.instanceId}" não encontrado para descarte.`,
        }
      }
      working[loc.container].splice(loc.index, 1)
      discarded.push({ ...loc.item })
      continue
    }

    if (op.type === 'swap') {
      if (op.instanceIdA === op.instanceIdB) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
          message: `Não é possível trocar o exemplar "${op.instanceIdA}" consigo mesmo.`,
        }
      }
      const locA = findInWorking(working, op.instanceIdA)
      const locB = findInWorking(working, op.instanceIdB)
      if (!locA || !locB) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          message: `Exemplares para troca não encontrados ("${op.instanceIdA}", "${op.instanceIdB}").`,
        }
      }
      const itemA = { ...locA.item }
      const itemB = { ...locB.item }
      working[locA.container][locA.index] = itemB
      working[locB.container][locB.index] = itemA
      continue
    }

    // op.type === 'move'
    const loc = findInWorking(working, op.instanceId)
    if (!loc) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        message: `Exemplar "${op.instanceId}" não encontrado para movimentação.`,
      }
    }
    const [removed] = working[loc.container].splice(loc.index, 1)
    const itemCopy = { ...removed }

    if (op.to === 'leftHand') {
      working.hands.unshift(itemCopy)
    } else if (op.to === 'rightHand' || op.to === 'hands') {
      working.hands.push(itemCopy)
    } else if (op.to === 'body' || op.to === 'armor') {
      working.body.push(itemCopy)
    } else {
      working.backpack.push(itemCopy)
    }
  }

  return { ok: true, discarded }
}

/**
 * Reorganização atômica de inventário em uma única chamada (ação de 1 AP ou gratuita pós-Search/Trade).
 * Permite múltiplas movimentações, trocas de slot e descartes; se qualquer invariante falhar,
 * o inventário original permanece intacto.
 */
export function reorganizeInventory(
  inventory: InventoryState,
  operations: readonly ReorganizeOperation[],
  options: ReorganizeOptions = {},
): ReorganizeResult {
  const free = Boolean(options.free)
  const working: WorkingInventory = {
    hands: inventory.hands.map(i => ({ ...i })),
    backpack: inventory.backpack.map(i => ({ ...i })),
    body: inventory.armor ? [{ ...inventory.armor }] : [],
  }

  const applied = applyReorganizeOperations(working, operations)
  if (!applied.ok) {
    return {
      ok: false,
      inventory,
      discardedCards: [],
      free,
      errorCode: applied.code,
      errorMessage: applied.message,
      events: [],
    }
  }

  const validation = validateFinalWorkingInventory(working, inventory, options)
  if (!validation.ok) {
    return {
      ok: false,
      inventory,
      discardedCards: [],
      free,
      errorCode: validation.code,
      errorMessage: validation.message,
      events: [],
    }
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: working.hands,
    backpack: working.backpack,
    armor: working.body[0] ?? null,
  }

  const events: InventoryEvent[] = [
    ...applied.discarded.map(card => ({
      type: 'ITEM_DISCARDED' as const,
      ownerId: inventory.ownerId,
      instanceId: card.instanceId,
    })),
    {
      type: 'INVENTORY_REORGANIZED',
      ownerId: inventory.ownerId,
      free,
    },
  ]

  return {
    ok: true,
    inventory: nextInventory,
    discardedCards: applied.discarded,
    free,
    events,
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

function spillOverflowFromBackpack(
  working: WorkingInventory,
  base: InventoryState,
  context: BodySlotContext,
): void {
  while (working.backpack.length > base.backpackCapacity) {
    // Tenta mover algum item compatível da mochila para mãos ou body se houver espaço
    const idxForHands = working.backpack.findIndex(item => {
      if (working.hands.length >= base.handCapacity) return false
      if (context.definitions && !canPlaceInHandsSlot(item, context.definitions)) return false
      const req = context.definitions?.[item.definitionId]?.handsRequired ?? 1
      return getHandsUsed(working.hands, context.definitions) + Math.max(1, req) <= base.handCapacity
    })
    if (idxForHands !== -1) {
      const [moved] = working.backpack.splice(idxForHands, 1)
      working.hands.push(moved)
      continue
    }

    const idxForBody = working.backpack.findIndex(
      item => working.body.length === 0 && canEquipInBodySlot(item, context),
    )
    if (idxForBody !== -1) {
      const [moved] = working.backpack.splice(idxForBody, 1)
      working.body.push(moved)
      continue
    }

    break
  }
}

/**
 * Ação unificada Reorganize / Trade (manual Black Plague p. 20):
 * Permite troca simétrica ou assimétrica/unidirecional (um pode entregar itens sem receber nada)
 * e reorganização simultânea dos inventários dos dois sobreviventes em um único ato atômico.
 */
export function tradeAndReorganize(
  invA: InventoryState,
  invB: InventoryState,
  plan: TradeAndReorganizePlan,
): TradeAndReorganizeResult {
  const giveToB = plan.giveToB ?? []
  const giveToA = plan.giveToA ?? []
  const reorganizeA = plan.reorganizeA ?? []
  const reorganizeB = plan.reorganizeB ?? []

  if (invA.ownerId === invB.ownerId) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: INVENTORY_ERROR_CODES.SAME_OWNER_TRADE,
      errorMessage: 'Não é possível trocar itens consigo mesmo.',
      events: [],
    }
  }

  if (
    plan.requireSameZone &&
    (plan.zoneIdA === undefined || plan.zoneIdA !== plan.zoneIdB)
  ) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: INVENTORY_ERROR_CODES.NOT_SAME_ZONE,
      errorMessage: 'Os sobreviventes precisam estar na mesma zona para trocar itens.',
      events: [],
    }
  }

  const giveToBSet = new Set(giveToB)
  const giveToASet = new Set(giveToA)
  if (giveToBSet.size !== giveToB.length || giveToASet.size !== giveToA.length) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
      errorMessage: 'Plano de troca contém referências duplicadas de exemplares.',
      events: [],
    }
  }

  for (const id of giveToBSet) {
    if (!findItemLocation(invA, id)) {
      return {
        ok: false,
        invA,
        invB,
        discardedCardsA: [],
        discardedCardsB: [],
        discardedCards: [],
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${id}" não pertence a "${invA.ownerId}".`,
        events: [],
      }
    }
  }

  for (const id of giveToASet) {
    if (!findItemLocation(invB, id)) {
      return {
        ok: false,
        invA,
        invB,
        discardedCardsA: [],
        discardedCardsB: [],
        discardedCards: [],
        errorCode: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        errorMessage: `Exemplar "${id}" não pertence a "${invB.ownerId}".`,
        events: [],
      }
    }
  }

  const removedFromA = removeItemsById(invA, giveToBSet)
  const removedFromB = removeItemsById(invB, giveToASet)

  const workingA: WorkingInventory = {
    hands: removedFromA.next.hands.map(i => ({ ...i })),
    backpack: [...removedFromA.next.backpack.map(i => ({ ...i })), ...removedFromB.removed],
    body: removedFromA.next.armor ? [{ ...removedFromA.next.armor }] : [],
  }
  const workingB: WorkingInventory = {
    hands: removedFromB.next.hands.map(i => ({ ...i })),
    backpack: [...removedFromB.next.backpack.map(i => ({ ...i })), ...removedFromA.removed],
    body: removedFromB.next.armor ? [{ ...removedFromB.next.armor }] : [],
  }

  const contextA: BodySlotContext = {
    ...(plan.definitions !== undefined ? { definitions: plan.definitions } : {}),
    ...(plan.bodyContextA ?? {}),
  }
  const contextB: BodySlotContext = {
    ...(plan.definitions !== undefined ? { definitions: plan.definitions } : {}),
    ...(plan.bodyContextB ?? {}),
  }

  const appliedA = applyReorganizeOperations(workingA, reorganizeA)
  if (!appliedA.ok) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: appliedA.code,
      errorMessage: appliedA.message,
      events: [],
    }
  }

  const appliedB = applyReorganizeOperations(workingB, reorganizeB)
  if (!appliedB.ok) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: appliedB.code,
      errorMessage: appliedB.message,
      events: [],
    }
  }

  // Se não houve operações explícitas de reorganização e a mochila transbordou com recebidos, acomoda em slots livres
  if (reorganizeA.length === 0) {
    spillOverflowFromBackpack(workingA, invA, contextA)
  }
  if (reorganizeB.length === 0) {
    spillOverflowFromBackpack(workingB, invB, contextB)
  }

  const validA = validateFinalWorkingInventory(workingA, invA, contextA)
  if (!validA.ok) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: validA.code,
      errorMessage: validA.message,
      events: [],
    }
  }

  const validB = validateFinalWorkingInventory(workingB, invB, contextB)
  if (!validB.ok) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: validB.code,
      errorMessage: validB.message,
      events: [],
    }
  }

  const nextInvA: InventoryState = {
    ...invA,
    hands: workingA.hands,
    backpack: workingA.backpack,
    armor: workingA.body[0] ?? null,
  }
  const nextInvB: InventoryState = {
    ...invB,
    hands: workingB.hands,
    backpack: workingB.backpack,
    armor: workingB.body[0] ?? null,
  }

  const events: InventoryEvent[] = []
  if (giveToB.length > 0 || giveToA.length > 0) {
    events.push({
      type: 'ITEM_TRANSFERRED',
      fromOwnerId: invA.ownerId,
      toOwnerId: invB.ownerId,
      sentIds: [...giveToB],
      receivedIds: [...giveToA],
    })
  }
  for (const card of appliedA.discarded) {
    events.push({ type: 'ITEM_DISCARDED', ownerId: invA.ownerId, instanceId: card.instanceId })
  }
  for (const card of appliedB.discarded) {
    events.push({ type: 'ITEM_DISCARDED', ownerId: invB.ownerId, instanceId: card.instanceId })
  }
  events.push(
    { type: 'INVENTORY_REORGANIZED', ownerId: invA.ownerId, free: false },
    { type: 'INVENTORY_REORGANIZED', ownerId: invB.ownerId, free: true },
  )

  return {
    ok: true,
    invA: nextInvA,
    invB: nextInvB,
    discardedCardsA: appliedA.discarded,
    discardedCardsB: appliedB.discarded,
    discardedCards: [...appliedA.discarded, ...appliedB.discarded],
    events,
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

  const removedVaultCards = deck.removedVaultCards ?? []

  register(deck.drawPile)
  register(deck.discardPile)
  register(removedVaultCards)
  for (const inv of inventories) {
    register(listAllInventoryItems(inv))
  }

  const totalFound =
    deck.drawPile.length +
    deck.discardPile.length +
    removedVaultCards.length +
    inventories.reduce((acc, inv) => acc + listAllInventoryItems(inv).length, 0)

  return {
    valid: duplicates.length === 0 && totalFound === expectedTotal,
    totalFound,
    expectedTotal,
    duplicateInstanceIds: duplicates,
  }
}
