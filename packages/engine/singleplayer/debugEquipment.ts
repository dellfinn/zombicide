import { discardEquipmentCard, type ItemDefinition } from "../equipment/index.ts";
import type { InventoryState } from "../inventory/index.ts";
import { DEFAULT_ITEM_DEFINITIONS, OFFICIAL_EQUIPMENT_CARDS } from "../scenarios/index.ts";
import { acquireDebugItemInstance, placeDebugItemInInventory } from "./debugEquipmentHelpers.ts";
import type { DebugSimulationEvent, DebugStepSummary } from "./debugSimulation.ts";
import { sortImmutable } from "./sortHelper.ts";
import type { SoloMatchState } from "./types.ts";

export interface DebugEquipmentCatalogEntry {
  readonly definitionId: string;
  readonly name: string;
  readonly category: "melee" | "ranged" | "magic" | "shield" | "armor" | "item";
  readonly targetSlot: "hands" | "armor" | "backpack";
}

const CATEGORY_SORT_ORDER: Readonly<Record<DebugEquipmentCatalogEntry["category"], number>> = {
  melee: 0,
  ranged: 1,
  magic: 2,
  shield: 3,
  armor: 4,
  item: 5,
};

let debugEquipmentEventCounter = 0;

function nextEquipmentEventId(prefix: string): string {
  debugEquipmentEventCounter += 1;
  return `${prefix}-${debugEquipmentEventCounter}`;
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
  };
}

function isTrapDefinition(def: ItemDefinition): boolean {
  return (
    def.category === "event" ||
    def.kind === "event" ||
    def.metadata?.trap === true ||
    def.metadata?.ambush === true
  );
}

function classifyItemDefinition(def: ItemDefinition): {
  readonly category: DebugEquipmentCatalogEntry["category"];
  readonly targetSlot: DebugEquipmentCatalogEntry["targetSlot"];
} {
  if (def.metadata?.shieldReroll === true || def.id === "shield" || def.id === "buckler") {
    return { category: "shield", targetSlot: "hands" };
  }
  if (def.category === "armor" || def.equippableInArmorSlot === true) {
    return { category: "armor", targetSlot: "armor" };
  }
  if (def.category === "spell") {
    return { category: "magic", targetSlot: "hands" };
  }
  if (def.category === "weapon") {
    const isRanged =
      (typeof def.metadata?.rangeMax === "number" && def.metadata.rangeMax > 0) ||
      def.metadata?.ammoType !== undefined;
    return { category: isRanged ? "ranged" : "melee", targetSlot: "hands" };
  }
  return {
    category: "item",
    targetSlot: (def.handsRequired ?? 0) > 0 ? "hands" : "backpack",
  };
}

/**
 * Lista todos os equipamentos equipáveis definidos no catálogo base do motor,
 * categorizados e ordenados para uso direto no Debug Director Drawer.
 */
export function listDebugEquipmentCatalog(): readonly DebugEquipmentCatalogEntry[] {
  const seen = new Set<string>();
  const entries: DebugEquipmentCatalogEntry[] = [];

  for (const card of OFFICIAL_EQUIPMENT_CARDS) {
    if (seen.has(card.definitionId)) continue;
    const def = DEFAULT_ITEM_DEFINITIONS[card.definitionId];
    if (def === undefined || isTrapDefinition(def)) continue;
    seen.add(card.definitionId);
    const { category, targetSlot } = classifyItemDefinition(def);
    entries.push({ definitionId: def.id, name: def.name, category, targetSlot });
  }

  return sortImmutable(entries, (a, b) => {
    const catDiff = CATEGORY_SORT_ORDER[a.category] - CATEGORY_SORT_ORDER[b.category];
    return catDiff !== 0 ? catDiff : a.name.localeCompare(b.name, "pt-BR");
  });
}

function buildEquippedNextState(
  state: SoloMatchState,
  characterId: string,
  nextInventory: InventoryState,
  acquired: ReturnType<typeof acquireDebugItemInstance>,
  displaced: ReturnType<typeof placeDebugItemInInventory>["displaced"],
): SoloMatchState {
  const nextDeck = displaced ? discardEquipmentCard(acquired.deck, displaced) : acquired.deck;
  return {
    ...state,
    unloadedWeaponIds: displaced
      ? state.unloadedWeaponIds.filter((id) => id !== displaced.instanceId)
      : state.unloadedWeaponIds,
    castEnchantmentCopyIdsThisTurn: displaced
      ? state.castEnchantmentCopyIdsThisTurn.filter((id) => id !== displaced.instanceId)
      : state.castEnchantmentCopyIdsThisTurn,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      equipmentDeck: nextDeck,
      inventories: { ...state.match.inventories, [characterId]: nextInventory },
      conservation: {
        ...state.match.conservation,
        expectedEquipmentCards:
          state.match.conservation.expectedEquipmentCards + (acquired.synthesized ? 1 : 0),
      },
    },
  };
}

function resolveEquipTarget(state: SoloMatchState, characterId: string, definitionId: string) {
  const survivor = state.match.characters[characterId];
  const inventory = state.match.inventories[characterId];
  if (survivor === undefined || inventory === undefined) {
    return { ok: false, error: `Sobrevivente "${characterId}" não encontrado.` } as const;
  }
  const normalizedDefId = definitionId.trim();
  const definition =
    state.match.equipmentDeck.definitions[normalizedDefId] ??
    DEFAULT_ITEM_DEFINITIONS[normalizedDefId];
  if (definition === undefined || isTrapDefinition(definition)) {
    return {
      ok: false,
      error: `Equipamento "${definitionId}" não encontrado no catálogo equipável.`,
    } as const;
  }
  return { ok: true, survivor, inventory, definition } as const;
}

/**
 * Equipa qualquer item do catálogo em um sobrevivente específico no slot adequado
 * (`hands` slot 0 ou 1, `armor` ou `backpack`), preservando imutabilidade, invariantes de
 * conservação do baralho e sem alterar inventários de outros sobreviventes.
 */
export function debugEquipSurvivorItem(
  state: SoloMatchState,
  options: {
    readonly characterId: string;
    readonly definitionId: string;
    readonly handSlot?: 0 | 1;
  },
): DebugStepSummary {
  const { characterId } = options;
  const resolved = resolveEquipTarget(state, characterId, options.definitionId);
  if (!resolved.ok) return emptyDebugStep(state, resolved.error, false);
  const { survivor, inventory, definition } = resolved;

  const { targetSlot } = classifyItemDefinition(definition);
  const acquired = acquireDebugItemInstance(
    state.match.equipmentDeck,
    state.match.inventories,
    definition,
  );
  const { nextInventory, displaced, placedSlotLabel } = placeDebugItemInInventory(
    inventory,
    acquired.item,
    targetSlot,
    options.handSlot,
  );
  const nextState = buildEquippedNextState(state, characterId, nextInventory, acquired, displaced);
  const survivorName = state.match.characterDefinitions[characterId]?.name ?? characterId;
  const message = `${definition.name} equipado em ${survivorName} (${placedSlotLabel}).`;
  return emptyDebugStep(nextState, message, true, [
    {
      id: nextEquipmentEventId("equip"),
      category: "sandbox",
      title: `Equipamento debug: ${definition.name}`,
      detail: `${survivorName} recebeu ${definition.name} (${placedSlotLabel})${displaced ? ` · substituiu ${displaced.definitionId}` : ""}.`,
      zoneId: survivor.zoneId,
      survivorId: characterId,
    },
  ]);
}

/**
 * Esvazia as mãos de um sobrevivente (descartando os itens no baralho de equipamentos)
 * para validar o estado `unarmed`, mantendo armadura, mochila e demais sobreviventes intactos.
 */
export function debugClearSurvivorHands(
  state: SoloMatchState,
  characterId: string,
): DebugStepSummary {
  const survivor = state.match.characters[characterId];
  const inventory = state.match.inventories[characterId];
  if (survivor === undefined || inventory === undefined) {
    return emptyDebugStep(state, `Sobrevivente "${characterId}" não encontrado.`, false);
  }
  const survivorName = state.match.characterDefinitions[characterId]?.name ?? characterId;
  if (inventory.hands.length === 0) {
    return emptyDebugStep(state, `${survivorName} já está com as mãos vazias.`, true);
  }

  let nextDeck = state.match.equipmentDeck;
  const removedIds = new Set<string>();
  for (const item of inventory.hands) {
    nextDeck = discardEquipmentCard(nextDeck, item);
    removedIds.add(item.instanceId);
  }
  const nextInventory: InventoryState = { ...inventory, hands: [] };
  const nextState: SoloMatchState = {
    ...state,
    unloadedWeaponIds: state.unloadedWeaponIds.filter((id) => !removedIds.has(id)),
    castEnchantmentCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn.filter(
      (id) => !removedIds.has(id),
    ),
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      equipmentDeck: nextDeck,
      inventories: { ...state.match.inventories, [characterId]: nextInventory },
    },
  };
  const message = `Mãos de ${survivorName} esvaziadas (${removedIds.size} item(ns) descartado(s)).`;
  return emptyDebugStep(nextState, message, true, [
    {
      id: nextEquipmentEventId("clear-hands"),
      category: "sandbox",
      title: `Mãos vazias: ${survivorName}`,
      detail: message,
      zoneId: survivor.zoneId,
      survivorId: characterId,
    },
  ]);
}
