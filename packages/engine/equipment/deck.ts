import type {
  CreateDeckEntry,
  DrawCardOptions,
  DrawCardResult,
  EquipmentDeck,
  ItemDefinition,
  ItemDefinitionId,
  ItemInstance,
} from './types.ts'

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
  }
}

export function drawEquipmentCard(
  deck: EquipmentDeck,
  options: DrawCardOptions = {},
): DrawCardResult {
  if (deck.drawPile.length > 0) {
    const [card, ...rest] = deck.drawPile
    return {
      ok: true,
      card: { ...card },
      reshuffled: false,
      deck: {
        definitions: deck.definitions,
        drawPile: rest,
        discardPile: [...deck.discardPile],
      },
    }
  }

  if (options.reshuffleDiscardWhenEmpty && deck.discardPile.length > 0) {
    const reshuffledPile = shuffleInstances(deck.discardPile, options.random ?? Math.random)
    const [card, ...rest] = reshuffledPile
    return {
      ok: true,
      card: { ...card },
      reshuffled: true,
      deck: {
        definitions: deck.definitions,
        drawPile: rest,
        discardPile: [],
      },
    }
  }

  return {
    ok: false,
    errorCode: 'DECK_EXHAUSTED',
    errorMessage: 'Baralho e pilha de descarte esgotados.',
    deck,
  }
}

export function discardEquipmentCard(
  deck: EquipmentDeck,
  card: ItemInstance,
): EquipmentDeck {
  return {
    definitions: deck.definitions,
    drawPile: [...deck.drawPile],
    discardPile: [...deck.discardPile, { ...card }],
  }
}
