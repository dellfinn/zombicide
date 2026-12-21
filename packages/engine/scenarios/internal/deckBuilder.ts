import type { CharacterDefinition } from "../../characters/index.ts";
import type { CreateDeckEntry, ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import { DEFAULT_ITEM_DEFINITIONS, VAULT_EQUIPMENT_ENTRIES } from "../defaults.ts";

export function buildCompleteDeckEntries(
  baseEntries: readonly CreateDeckEntry[],
  characterDefinitions: Readonly<Record<string, CharacterDefinition>>,
  assignedStartingItems: Readonly<Record<string, readonly ItemInstance[]>>,
  excludeDeckCardIds: readonly string[] = [],
): readonly CreateDeckEntry[] {
  const excludedSet = new Set(excludeDeckCardIds);
  const entries: CreateDeckEntry[] = baseEntries.map((entry) =>
    excludedSet.has(entry.definition.id) ? { definition: entry.definition, copies: 0 } : entry,
  );
  const knownIds = new Set(entries.map((e) => e.definition.id));

  // Registra definições de Vault (com 0 cópias no drawPile) para que artefatos de Vault sejam resolvíveis
  for (const vaultEntry of VAULT_EQUIPMENT_ENTRIES) {
    if (!knownIds.has(vaultEntry.definition.id)) {
      entries.push({ definition: vaultEntry.definition, copies: 0 });
      knownIds.add(vaultEntry.definition.id);
    }
  }

  for (const def of Object.values(characterDefinitions)) {
    for (const itemId of def.startingItemIds) {
      if (!knownIds.has(itemId)) {
        if (!Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, itemId)) {
          throw new Error(
            `Item inicial "${itemId}" do personagem "${def.id}" não possui definição no baralho.`,
          );
        }
        const fallbackDef: ItemDefinition = DEFAULT_ITEM_DEFINITIONS[itemId];
        entries.push({ definition: fallbackDef, copies: 0 });
        knownIds.add(itemId);
      }
    }
  }

  for (const items of Object.values(assignedStartingItems)) {
    for (const item of items) {
      if (!knownIds.has(item.definitionId)) {
        if (!Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, item.definitionId)) {
          throw new Error(
            `Item inicial atribuído "${item.definitionId}" não possui definição no baralho.`,
          );
        }
        const fallbackDef: ItemDefinition = DEFAULT_ITEM_DEFINITIONS[item.definitionId];
        entries.push({ definition: fallbackDef, copies: 0 });
        knownIds.add(item.definitionId);
      }
    }
  }

  return entries;
}
