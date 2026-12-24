import type { ItemDefinition } from "../../../../../../packages/engine/equipment/types";
import type { CharacterSheetViewModel, HudInventoryAction } from "../types.ts";
import { resolveItemDetails } from "./itemInfo.ts";
import type {
  InventoryDragSource,
  InventoryDropTarget,
  ItemDetailInfo,
  ItemSlotLocation,
} from "./types.ts";

export function canItemFitSlot(details: ItemDetailInfo, slot: ItemSlotLocation): boolean {
  switch (slot) {
    case "leftHand":
    case "rightHand":
      return details.canEquipInHands;
    case "armor":
      return details.canEquipInArmor;
    case "backpack":
      return true;
    default:
      return false;
  }
}

/**
 * Resolve qual ação de inventário (equipar, guardar ou substituir/trocar) deve ser
 * disparada ao soltar um item arrastado sobre um espaço do HUD.
 * Retorna `null` se a jogada não for permitida (turno inativo, sem PA, incompatível ou no-op).
 */
export function resolveInventoryDropAction(
  source: InventoryDragSource,
  target: InventoryDropTarget,
  sheet: CharacterSheetViewModel,
  definitions: Readonly<Record<string, ItemDefinition>>,
  options: { readonly freeReorganizeAllowed?: boolean } = {},
): HudInventoryAction | null {
  if (!sheet.isActiveTurn) return null;
  const canReorganize = Boolean(options.freeReorganizeAllowed) || sheet.actionsRemaining >= 1;
  if (!canReorganize) return null;

  if (target.existingItem?.instanceId === source.instanceId) return null;
  if (source.slotLocation === "backpack" && target.slotLocation === "backpack") return null;

  const bodyOpts =
    sheet.bodySlotEquipmentId !== undefined
      ? { bodySlotEquipmentId: sheet.bodySlotEquipmentId }
      : undefined;
  const sourceDetails = resolveItemDetails(source.item, definitions, bodyOpts);
  if (!canItemFitSlot(sourceDetails, target.slotLocation)) return null;

  // Espaço de destino ocupado -> substitui o item do destino (troca atômica entre os dois espaços)
  if (target.existingItem) {
    const targetDetails = resolveItemDetails(target.existingItem, definitions, bodyOpts);
    if (!canItemFitSlot(targetDetails, source.slotLocation)) return null;
    return {
      type: "swap",
      characterId: sheet.characterId,
      instanceIdA: source.instanceId,
      instanceIdB: target.existingItem.instanceId,
    };
  }

  // Espaço de destino vazio -> move / equipa / guarda na mochila
  if (target.slotLocation === "backpack") {
    if (sheet.backpack.length >= sheet.backpackCapacity) return null;
    return {
      type: "unequip",
      characterId: sheet.characterId,
      instanceId: source.instanceId,
    };
  }

  if (target.slotLocation === "armor") {
    if (source.slotLocation === "armor" || sheet.armor !== null) return null;
    return {
      type: "equip",
      characterId: sheet.characterId,
      instanceId: source.instanceId,
      targetSlot: "armor",
    };
  }

  // leftHand ou rightHand vazio
  if (source.slotLocation === "leftHand" || source.slotLocation === "rightHand") {
    return null;
  }
  if (sheet.hands.length >= sheet.handCapacity) return null;
  return {
    type: "equip",
    characterId: sheet.characterId,
    instanceId: source.instanceId,
    targetSlot: target.slotLocation,
  };
}
