import type {
  CreateDeckEntry,
  DrawCardOptions,
  DrawCardResult,
  EquipmentDeck,
  ItemDefinition,
  ItemDefinitionId,
  ItemInstance,
} from './types.ts'

function resolveDefinition(
  cardOrDef: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<ItemDefinitionId, ItemDefinition>>,
): ItemDefinition | undefined {
  if ('category' in cardOrDef) {
    return cardOrDef
  }
  return definitions?.[cardOrDef.definitionId]
}

/**
 * Identifica cartas de Vault (ex.: Inferno, Orcish Crossbow).
 * Regra Black Plague (pp. 19, 37): cartas de Vault nunca entram no reembaralhamento do baralho padrão.
 */
export function isVaultCard(
  cardOrDef: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<ItemDefinitionId, ItemDefinition>>,
): boolean {
  const def = resolveDefinition(cardOrDef, definitions)
  if (!def) return false
  return def.vault === true || def.metadata?.vault === true
}

/**
 * Identifica cartas de emboscada `Aaahh!!` (E01–E04).
 */
export function isAaahhCard(
  cardOrDef: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<ItemDefinitionId, ItemDefinition>>,
): boolean {
  const def = resolveDefinition(cardOrDef, definitions)
  if (def) {
    if (def.kind === 'event' || def.category === 'event') return true
    if (def.metadata?.event === 'aaahh' || def.metadata?.ambush === true) return true
    if (/^aaahh/i.test(def.id) || /^aaahh/i.test(def.name)) return true
  }
  if ('definitionId' in cardOrDef) {
    return /^aaahh/i.test(cardOrDef.definitionId)
  }
  return false
}

export function shuffleInstances(
  items: readonly ItemInstance[],
  random: () => number = Math.random,
): ItemInstance[] {
  const copy = items.map(item => ({ ...item }))
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function createEquipmentDeck(
  entries: readonly CreateDeckEntry[],
  random?: () => number,
): EquipmentDeck {
  const definitions: Record<ItemDefinitionId, ItemDefinition> = {}
  const instances: ItemInstance[] = []

  for (const entry of entries) {
    if (!Number.isInteger(entry.copies) || entry.copies < 0) {
      throw new Error(`Quantidade de cópias inválida para "${entry.definition.id}": ${entry.copies}`)
    }
    if (definitions[entry.definition.id]) {
      throw new Error(`Definição de item duplicada: "${entry.definition.id}"`)
    }
    definitions[entry.definition.id] = structuredClone(entry.definition)
    for (let i = 1; i <= entry.copies; i++) {
      instances.push({
        instanceId: `${entry.definition.id}#${i}`,
        definitionId: entry.definition.id,
      })
    }
  }

  const drawPile = random ? shuffleInstances(instances, random) : instances
  return {
    definitions,
    drawPile,
    discardPile: [],
    removedVaultCards: [],
  }
}

export function drawEquipmentCard(
  deck: EquipmentDeck,
  options: DrawCardOptions = {},
): DrawCardResult {
  const reshuffleDiscardWhenEmpty = options.reshuffleDiscardWhenEmpty ?? true
  const existingRemovedVault = [...(deck.removedVaultCards ?? [])]

  let workingDrawPile = deck.drawPile
  let workingDiscardPile = [...deck.discardPile]
  let reshuffled = false

  if (workingDrawPile.length === 0) {
    if (!reshuffleDiscardWhenEmpty || workingDiscardPile.length === 0) {
      return {
        ok: false,
        errorCode: 'DECK_EXHAUSTED',
        errorMessage: 'Baralho e pilha de descarte esgotados.',
        deck,
      }
    }

    // Regra Black Plague (pp. 19, 37): excluir estritamente cartas de Vault do reembaralhamento
    const eligibleForReshuffle: ItemInstance[] = []
    for (const card of workingDiscardPile) {
      if (isVaultCard(card, deck.definitions)) {
        existingRemovedVault.push({ ...card })
      } else {
        eligibleForReshuffle.push({ ...card })
      }
    }

    if (eligibleForReshuffle.length === 0) {
      return {
        ok: false,
        errorCode: 'DECK_EXHAUSTED',
        errorMessage: 'Baralho e pilha de descarte esgotados (somente cartas de Vault foram descartadas).',
        deck: {
          definitions: deck.definitions,
          drawPile: [],
          discardPile: [],
          removedVaultCards: existingRemovedVault,
        },
      }
    }

    workingDrawPile = shuffleInstances(eligibleForReshuffle, options.random ?? Math.random)
    workingDiscardPile = []
    reshuffled = true
  }

  const [drawnCard, ...rest] = workingDrawPile
  const cardCopy: ItemInstance = { ...drawnCard }

  // Regra Black Plague (p. 19, E01–E04): carta Aaahh!! é descartada imediatamente e sinaliza emboscada de 1 Walker.
  if (isAaahhCard(cardCopy, deck.definitions)) {
    return {
      ok: true,
      card: cardCopy,
      reshuffled,
      ambush: true,
      spawnType: 'walker',
      deck: {
        definitions: deck.definitions,
        drawPile: rest,
        discardPile: [...workingDiscardPile, cardCopy],
        removedVaultCards: existingRemovedVault,
      },
    }
  }

  return {
    ok: true,
    card: cardCopy,
    reshuffled,
    ambush: false,
    deck: {
      definitions: deck.definitions,
      drawPile: rest,
      discardPile: workingDiscardPile,
      removedVaultCards: existingRemovedVault,
    },
  }
}

export function discardEquipmentCard(
  deck: EquipmentDeck,
  card: ItemInstance,
): EquipmentDeck {
  const existingRemovedVault = [...(deck.removedVaultCards ?? [])]
  if (isVaultCard(card, deck.definitions)) {
    return {
      definitions: deck.definitions,
      drawPile: [...deck.drawPile],
      discardPile: [...deck.discardPile],
      removedVaultCards: [...existingRemovedVault, { ...card }],
    }
  }

  return {
    definitions: deck.definitions,
    drawPile: [...deck.drawPile],
    discardPile: [...deck.discardPile, { ...card }],
    removedVaultCards: existingRemovedVault,
  }
}

export function countDeckCards(deck: EquipmentDeck): number {
  return (
    deck.drawPile.length +
    deck.discardPile.length +
    (deck.removedVaultCards?.length ?? 0)
  )
}
