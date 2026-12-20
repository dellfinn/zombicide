import {
  discardEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
  type ItemInstance,
} from '../equipment/index.ts'
import { listAllInventoryItems, type InventoryState } from '../inventory/index.ts'
import {
  DEFAULT_ITEM_DEFINITIONS,
  OFFICIAL_EQUIPMENT_CARDS,
} from '../scenarios/index.ts'
import type { DebugSimulationEvent, DebugStepSummary } from './debugSimulation.ts'
import type { SoloMatchState } from './types.ts'

export interface DebugEquipmentCatalogEntry {
  readonly definitionId: string
  readonly name: string
  readonly category: 'melee' | 'ranged' | 'magic' | 'shield' | 'armor' | 'item'
  readonly targetSlot: 'hands' | 'armor' | 'backpack'
}

const CATEGORY_SORT_ORDER: Readonly<Record<DebugEquipmentCatalogEntry['category'], number>> = {
  melee: 0,
  ranged: 1,
  magic: 2,
  shield: 3,
  armor: 4,
  item: 5,
}

let debugEquipmentEventCounter = 0

function nextEquipmentEventId(prefix: string): string {
  debugEquipmentEventCounter += 1
  return `${prefix}-${debugEquipmentEventCounter}`
}

function emptyDebugStep(
  state: SoloMatchState,
  message: string,
  ok = true,
  events: readonly DebugSimulationEvent[] = [],
): DebugStepSummary {
  return {
    ok,
    state,
    message,
    events,
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  }
}

function isTrapDefinition(def: ItemDefinition): boolean {
  return (
    def.category === 'event' ||
    def.kind === 'event' ||
    def.metadata?.trap === true ||
    def.metadata?.ambush === true
  )
}

function classifyItemDefinition(def: ItemDefinition): {
  readonly category: DebugEquipmentCatalogEntry['category']
  readonly targetSlot: DebugEquipmentCatalogEntry['targetSlot']
} {
  if (def.metadata?.shieldReroll === true || def.id === 'shield' || def.id === 'buckler') {
    return { category: 'shield', targetSlot: 'hands' }
  }
  if (def.category === 'armor' || def.equippableInArmorSlot === true) {
    return { category: 'armor', targetSlot: 'armor' }
  }
  if (def.category === 'spell') {
    return { category: 'magic', targetSlot: 'hands' }
  }
  if (def.category === 'weapon') {
    const isRanged =
      (typeof def.metadata?.rangeMax === 'number' && def.metadata.rangeMax > 0) ||
      def.metadata?.ammoType !== undefined
    return { category: isRanged ? 'ranged' : 'melee', targetSlot: 'hands' }
  }
  return {
    category: 'item',
    targetSlot: (def.handsRequired ?? 0) > 0 ? 'hands' : 'backpack',
  }
}

/**
 * Lista todos os equipamentos equipáveis definidos no catálogo base do motor,
 * categorizados e ordenados para uso direto no Debug Director Drawer.
 */
export function listDebugEquipmentCatalog(): readonly DebugEquipmentCatalogEntry[] {
  const seen = new Set<string>()
  const entries: DebugEquipmentCatalogEntry[] = []

  for (const card of OFFICIAL_EQUIPMENT_CARDS) {
    if (seen.has(card.definitionId)) continue
    const def = DEFAULT_ITEM_DEFINITIONS[card.definitionId]
    if (!def || isTrapDefinition(def)) continue
    seen.add(card.definitionId)

    const { category, targetSlot } = classifyItemDefinition(def)
    entries.push({
      definitionId: def.id,
      name: def.name,
      category,
      targetSlot,
    })
  }

  entries.sort((a, b) => {
    const catDiff = CATEGORY_SORT_ORDER[a.category] - CATEGORY_SORT_ORDER[b.category]
    if (catDiff !== 0) return catDiff
    return a.name.localeCompare(b.name, 'pt-BR')
  })

  return entries
}

function collectAllInstanceIds(
  deck: EquipmentDeck,
  inventories: Readonly<Record<string, InventoryState>>,
): Set<string> {
  const ids = new Set<string>()
  for (const card of deck.drawPile) ids.add(card.instanceId)
  for (const card of deck.discardPile) ids.add(card.instanceId)
  for (const card of deck.removedVaultCards ?? []) ids.add(card.instanceId)
  for (const inv of Object.values(inventories)) {
    for (const item of listAllInventoryItems(inv)) {
      ids.add(item.instanceId)
    }
  }
  return ids
}

function acquireDebugItemInstance(
  deck: EquipmentDeck,
  inventories: Readonly<Record<string, InventoryState>>,
  definition: ItemDefinition,
): {
  readonly deck: EquipmentDeck
  readonly item: ItemInstance
  readonly synthesized: boolean
} {
  const defId = definition.id
  const nextDefinitions: Record<string, ItemDefinition> = deck.definitions[defId]
    ? { ...deck.definitions }
    : { ...deck.definitions, [defId]: definition }

  const drawIdx = deck.drawPile.findIndex(card => card.definitionId === defId)
  if (drawIdx !== -1) {
    const picked = { ...deck.drawPile[drawIdx] }
    const nextDraw = [
      ...deck.drawPile.slice(0, drawIdx),
      ...deck.drawPile.slice(drawIdx + 1),
    ]
    return {
      deck: {
        ...deck,
        definitions: nextDefinitions,
        drawPile: nextDraw,
      },
      item: picked,
      synthesized: false,
    }
  }

  const discardIdx = deck.discardPile.findIndex(card => card.definitionId === defId)
  if (discardIdx !== -1) {
    const picked = { ...deck.discardPile[discardIdx] }
    const nextDiscard = [
      ...deck.discardPile.slice(0, discardIdx),
      ...deck.discardPile.slice(discardIdx + 1),
    ]
    return {
      deck: {
        ...deck,
        definitions: nextDefinitions,
        discardPile: nextDiscard,
      },
      item: picked,
      synthesized: false,
    }
  }

  const removedVault = deck.removedVaultCards ?? []
  const vaultIdx = removedVault.findIndex(card => card.definitionId === defId)
  if (vaultIdx !== -1) {
    const picked = { ...removedVault[vaultIdx] }
    const nextRemovedVault = [
      ...removedVault.slice(0, vaultIdx),
      ...removedVault.slice(vaultIdx + 1),
    ]
    return {
      deck: {
        ...deck,
        definitions: nextDefinitions,
        removedVaultCards: nextRemovedVault,
      },
      item: picked,
      synthesized: false,
    }
  }

  // Nenhuma cópia livre no baralho (ex.: carta de Vault ou todas já equipadas): sintetiza exemplar único
  const existingIds = collectAllInstanceIds(deck, inventories)
  let seq = 1
  let instanceId = `debug:${defId}#${seq}`
  while (existingIds.has(instanceId)) {
    seq += 1
    instanceId = `debug:${defId}#${seq}`
  }

  return {
    deck: {
      ...deck,
      definitions: nextDefinitions,
    },
    item: {
      instanceId,
      definitionId: defId,
    },
    synthesized: true,
  }
}

/**
 * Equipa qualquer item do catálogo em um sobrevivente específico no slot adequado
 * (`hands` slot 0 ou 1, `armor` ou `backpack`), preservando imutabilidade, invariantes de
 * conservação do baralho e sem alterar inventários de outros sobreviventes.
 */
export function debugEquipSurvivorItem(
  state: SoloMatchState,
  options: {
    readonly characterId: string
    readonly definitionId: string
    readonly handSlot?: 0 | 1
  },
): DebugStepSummary {
  const { characterId } = options
  const survivor = state.match.characters[characterId]
  const inventory = state.match.inventories[characterId]
  if (!survivor || !inventory) {
    return emptyDebugStep(state, `Sobrevivente "${characterId}" não encontrado.`, false)
  }

  const normalizedDefId = options.definitionId.trim()
  const definition =
    state.match.equipmentDeck.definitions[normalizedDefId] ??
    DEFAULT_ITEM_DEFINITIONS[normalizedDefId]

  if (!definition || isTrapDefinition(definition)) {
    return emptyDebugStep(
      state,
      `Equipamento "${options.definitionId}" não encontrado no catálogo equipável.`,
      false,
    )
  }

  const { targetSlot } = classifyItemDefinition(definition)
  const acquired = acquireDebugItemInstance(
    state.match.equipmentDeck,
    state.match.inventories,
    definition,
  )

  let nextDeck = acquired.deck
  let displaced: ItemInstance | null = null
  let nextInventory: InventoryState
  let placedSlotLabel: string

  if (targetSlot === 'armor') {
    displaced = inventory.armor
    nextInventory = {
      ...inventory,
      armor: acquired.item,
    }
    placedSlotLabel = 'armadura'
  } else if (targetSlot === 'backpack') {
    const nextBackpack = [...inventory.backpack]
    if (nextBackpack.length < inventory.backpackCapacity) {
      nextBackpack.push(acquired.item)
    } else {
      displaced = nextBackpack[0] ?? null
      nextBackpack.splice(0, 1)
      nextBackpack.push(acquired.item)
    }
    nextInventory = {
      ...inventory,
      backpack: nextBackpack,
    }
    placedSlotLabel = 'mochila'
  } else {
    const nextHands = [...inventory.hands]
    const capacity = Math.max(1, inventory.handCapacity)
    if (options.handSlot !== undefined) {
      const slotIdx = options.handSlot
      if (slotIdx < nextHands.length) {
        displaced = nextHands[slotIdx]
        nextHands[slotIdx] = acquired.item
      } else if (nextHands.length < capacity) {
        nextHands.push(acquired.item)
      } else {
        const replaceIdx = Math.min(slotIdx, nextHands.length - 1)
        displaced = nextHands[replaceIdx]
        nextHands[replaceIdx] = acquired.item
      }
      placedSlotLabel = `mão ${slotIdx + 1}`
    } else if (nextHands.length < capacity) {
      nextHands.push(acquired.item)
      placedSlotLabel = `mão ${nextHands.length}`
    } else {
      displaced = nextHands[0]
      nextHands[0] = acquired.item
      placedSlotLabel = 'mão 1'
    }
    nextInventory = {
      ...inventory,
      hands: nextHands,
    }
  }

  if (displaced) {
    nextDeck = discardEquipmentCard(nextDeck, displaced)
  }

  const nextExpectedCards =
    state.match.conservation.expectedEquipmentCards + (acquired.synthesized ? 1 : 0)

  const nextUnloaded = displaced
    ? state.unloadedWeaponIds.filter(id => id !== displaced!.instanceId)
    : state.unloadedWeaponIds
  const nextCastCopyIds = displaced
    ? state.castEnchantmentCopyIdsThisTurn.filter(id => id !== displaced!.instanceId)
    : state.castEnchantmentCopyIdsThisTurn

  const nextState: SoloMatchState = {
    ...state,
    unloadedWeaponIds: nextUnloaded,
    castEnchantmentCopyIdsThisTurn: nextCastCopyIds,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [characterId]: nextInventory,
      },
      conservation: {
        ...state.match.conservation,
        expectedEquipmentCards: nextExpectedCards,
      },
    },
  }

  const survivorName = state.match.characterDefinitions[characterId]?.name ?? characterId
  const message = `${definition.name} equipado em ${survivorName} (${placedSlotLabel}).`

  return emptyDebugStep(nextState, message, true, [
    {
      id: nextEquipmentEventId('equip'),
      category: 'sandbox',
      title: `Equipamento debug: ${definition.name}`,
      detail: `${survivorName} recebeu ${definition.name} (${placedSlotLabel})${displaced ? ` · substituiu ${displaced.definitionId}` : ''}.`,
      zoneId: survivor.zoneId,
      survivorId: characterId,
    },
  ])
}

/**
 * Esvazia as mãos de um sobrevivente (descartando os itens no baralho de equipamentos)
 * para validar o estado `unarmed`, mantendo armadura, mochila e demais sobreviventes intactos.
 */
export function debugClearSurvivorHands(
  state: SoloMatchState,
  characterId: string,
): DebugStepSummary {
  const survivor = state.match.characters[characterId]
  const inventory = state.match.inventories[characterId]
  if (!survivor || !inventory) {
    return emptyDebugStep(state, `Sobrevivente "${characterId}" não encontrado.`, false)
  }

  const survivorName = state.match.characterDefinitions[characterId]?.name ?? characterId
  if (inventory.hands.length === 0) {
    return emptyDebugStep(state, `${survivorName} já está com as mãos vazias.`, true)
  }

  let nextDeck = state.match.equipmentDeck
  const removedIds = new Set<string>()
  for (const item of inventory.hands) {
    nextDeck = discardEquipmentCard(nextDeck, item)
    removedIds.add(item.instanceId)
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: [],
  }

  const nextState: SoloMatchState = {
    ...state,
    unloadedWeaponIds: state.unloadedWeaponIds.filter(id => !removedIds.has(id)),
    castEnchantmentCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn.filter(
      id => !removedIds.has(id),
    ),
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [characterId]: nextInventory,
      },
    },
  }

  const message = `Mãos de ${survivorName} esvaziadas (${removedIds.size} item(ns) descartado(s)).`

  return emptyDebugStep(nextState, message, true, [
    {
      id: nextEquipmentEventId('clear-hands'),
      category: 'sandbox',
      title: `Mãos vazias: ${survivorName}`,
      detail: message,
      zoneId: survivor.zoneId,
      survivorId: characterId,
    },
  ])
}
