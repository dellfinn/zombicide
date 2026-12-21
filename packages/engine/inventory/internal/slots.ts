/* oxlint-disable max-lines-per-function -- Inicialização e validação completa de slots de inventário */
import type {
  EquipmentSlotRestriction,
  ItemDefinition,
  ItemInstance,
  ItemInstanceId,
} from "../../equipment/index.ts";
import type {
  BodySlotContext,
  EquipmentSlotName,
  InventoryConfig,
  InventorySlot,
  InventoryState,
} from "../types.ts";

export const DEFAULT_HAND_CAPACITY = 2;
export const DEFAULT_BACKPACK_CAPACITY = 5;

const KNOWN_BACKPACK_ONLY_IDS = new Set(["plenty-of-arrows", "plenty-of-bolts"]);

export function resolveCardDefinition(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): ItemDefinition | undefined {
  if ("category" in card) {
    return card;
  }
  return definitions?.[card.definitionId];
}

export function resolveCardDefinitionId(card: ItemDefinition | ItemInstance): string {
  return "category" in card ? card.id : card.definitionId;
}

export function getEffectiveSlotRestriction(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): EquipmentSlotRestriction {
  const def = resolveCardDefinition(card, definitions);
  const defId = resolveCardDefinitionId(card);

  if (def?.slotRestriction) {
    return def.slotRestriction;
  }
  if (def?.metadata?.inBackpack === true || KNOWN_BACKPACK_ONLY_IDS.has(defId)) {
    return "backpack";
  }
  if (def?.metadata?.shieldReroll === true) {
    return "hand";
  }
  if (def?.category === "armor" || def?.equippableInArmorSlot === true) {
    return "body";
  }
  return "hand";
}

/**
 * Valida se uma carta pode ser equipada no slot Body (armadura OU arma especial
 * do personagem pela regra "Three Hands", manual Black Plague pp. 17, 32).
 */
export function canEquipInBodySlot(
  card: ItemDefinition | ItemInstance,
  context: BodySlotContext = {},
): boolean {
  const defId = resolveCardDefinitionId(card);
  const restriction = getEffectiveSlotRestriction(card, context.definitions);

  // Cartas exclusivas de mochila nunca podem ir no slot Body
  if (restriction === "backpack") {
    return false;
  }

  // Cartas com símbolo Body (armaduras vestíveis) vão no slot Body
  if (restriction === "body") {
    return true;
  }

  // Cartas com símbolo Hand (armas, feitiços, escudo) só podem ir no slot Body
  // pela regra "Three Hands" quando correspondem ao equipamento especial do sobrevivente.
  if (
    context.characterSpecialBodyItemId !== undefined &&
    context.characterSpecialBodyItemId === defId
  ) {
    return true;
  }

  if (context.allowedBodyWeaponIds !== undefined && context.allowedBodyWeaponIds.includes(defId)) {
    return true;
  }

  return false;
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
  const restriction = getEffectiveSlotRestriction(card, context.definitions);
  const normalizedSlot =
    slot === "leftHand" || slot === "rightHand" || slot === "hands"
      ? "hand"
      : slot === "body" || slot === "armor"
        ? "body"
        : "backpack";

  if (restriction === "backpack") {
    return normalizedSlot === "backpack";
  }
  if (restriction === "body") {
    return normalizedSlot === "body";
  }
  if (normalizedSlot === "hand") {
    return true;
  }
  if (normalizedSlot === "body") {
    return canEquipInBodySlot(card, context);
  }
  return false;
}

export function canPlaceInHandsSlot(
  card: ItemDefinition | ItemInstance,
  definitions?: Readonly<Record<string, ItemDefinition>>,
): boolean {
  const restriction = getEffectiveSlotRestriction(card, definitions);
  return restriction === "hand";
}

export function createInventory(
  ownerId: string,
  config: InventoryConfig = {},
  initialItems: {
    readonly hands?: readonly ItemInstance[];
    readonly backpack?: readonly ItemInstance[];
    readonly armor?: ItemInstance | null;
  } = {},
): InventoryState {
  const handCapacity = config.handCapacity ?? DEFAULT_HAND_CAPACITY;
  const backpackCapacity = config.backpackCapacity ?? DEFAULT_BACKPACK_CAPACITY;
  if (!Number.isInteger(handCapacity) || handCapacity < 0) {
    throw new Error(`Capacidade de mãos inválida: ${handCapacity}`);
  }
  if (!Number.isInteger(backpackCapacity) || backpackCapacity < 0) {
    throw new Error(`Capacidade de mochila inválida: ${backpackCapacity}`);
  }

  const hands = (initialItems.hands ?? []).map((i) => ({
    instanceId: i.instanceId,
    definitionId: i.definitionId,
  }));
  const backpack = (initialItems.backpack ?? []).map((i) => ({
    instanceId: i.instanceId,
    definitionId: i.definitionId,
  }));
  const armor = initialItems.armor ? { ...initialItems.armor } : null;

  if (hands.length > handCapacity) {
    throw new Error("Itens iniciais excedem capacidade das mãos.");
  }
  if (backpack.length > backpackCapacity) {
    throw new Error("Itens iniciais excedem capacidade da mochila.");
  }

  const seen = new Set<ItemInstanceId>();
  for (const item of [...hands, ...backpack, ...(armor ? [armor] : [])]) {
    if (seen.has(item.instanceId)) {
      throw new Error(`Exemplar duplicado no inventário inicial: "${item.instanceId}"`);
    }
    seen.add(item.instanceId);
  }

  return {
    ownerId,
    handCapacity,
    backpackCapacity,
    hands,
    backpack,
    armor,
  };
}

export function listAllInventoryItems(inventory: InventoryState): readonly ItemInstance[] {
  return [...inventory.hands, ...inventory.backpack, ...(inventory.armor ? [inventory.armor] : [])];
}

export function findItemLocation(
  inventory: InventoryState,
  instanceId: ItemInstanceId,
): { readonly slot: InventorySlot; readonly item: ItemInstance } | undefined {
  const inHands = inventory.hands.find((i) => i.instanceId === instanceId);
  if (inHands) return { slot: "hands", item: inHands };
  const inBackpack = inventory.backpack.find((i) => i.instanceId === instanceId);
  if (inBackpack) return { slot: "backpack", item: inBackpack };
  if (inventory.armor?.instanceId === instanceId) {
    return { slot: "armor", item: inventory.armor };
  }
  return undefined;
}

export function getFreeCapacity(inventory: InventoryState): number {
  return (
    inventory.handCapacity -
    inventory.hands.length +
    (inventory.backpackCapacity - inventory.backpack.length)
  );
}

export function getHandsUsed(
  hands: readonly ItemInstance[],
  definitions?: Readonly<Record<string, ItemDefinition>>,
): number {
  if (!definitions) return hands.length;
  return hands.reduce((sum, item) => {
    const req = definitions[item.definitionId]?.handsRequired;
    return sum + (req !== undefined && req > 0 ? req : 1);
  }, 0);
}
