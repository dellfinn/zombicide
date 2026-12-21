import type { ItemInstance, ItemInstanceId } from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES, type InventoryErrorCode } from "../errors.ts";
import type {
  BodySlotContext,
  InventoryEvent,
  InventoryState,
  ReorganizeOperation,
  ReorganizeOptions,
  ReorganizeResult,
} from "../types.ts";
import { canEquipInBodySlot, canPlaceInHandsSlot, getHandsUsed } from "./slots.ts";

export interface WorkingInventory {
  hands: ItemInstance[];
  backpack: ItemInstance[];
  body: ItemInstance[];
}

export function findInWorking(
  working: WorkingInventory,
  instanceId: ItemInstanceId,
): { container: "hands" | "backpack" | "body"; index: number; item: ItemInstance } | undefined {
  const hIdx = working.hands.findIndex((i) => i.instanceId === instanceId);
  if (hIdx !== -1) return { container: "hands", index: hIdx, item: working.hands[hIdx] };
  const bIdx = working.backpack.findIndex((i) => i.instanceId === instanceId);
  if (bIdx !== -1) return { container: "backpack", index: bIdx, item: working.backpack[bIdx] };
  const bodyIdx = working.body.findIndex((i) => i.instanceId === instanceId);
  if (bodyIdx !== -1) return { container: "body", index: bodyIdx, item: working.body[bodyIdx] };
  return undefined;
}

export function validateFinalWorkingInventory(
  working: WorkingInventory,
  base: InventoryState,
  context: BodySlotContext,
): { ok: true } | { ok: false; code: InventoryErrorCode; message: string } {
  if (working.body.length > 1) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.ARMOR_SLOT_OCCUPIED,
      message: "Slot Body suporta no máximo 1 carta por vez.",
    };
  }

  if (working.body.length === 1) {
    const hasContext =
      context.definitions !== undefined ||
      context.characterSpecialBodyItemId !== undefined ||
      context.allowedBodyWeaponIds !== undefined;
    if (hasContext && !canEquipInBodySlot(working.body[0], context)) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.INVALID_SLOT,
        message: `Item "${working.body[0].definitionId}" não pode ser equipado no slot Body.`,
      };
    }
  }

  if (working.hands.length > base.handCapacity) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.HANDS_FULL,
      message: `Capacidade das mãos excedida (${working.hands.length}/${base.handCapacity}).`,
    };
  }

  if (context.definitions) {
    for (const item of working.hands) {
      if (!canPlaceInHandsSlot(item, context.definitions)) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.INVALID_SLOT,
          message: `Item "${item.definitionId}" não pode ser equipado nas mãos.`,
        };
      }
    }
    const handsUsed = getHandsUsed(working.hands, context.definitions);
    if (handsUsed > base.handCapacity) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.HANDS_FULL,
        message: `Capacidade efetiva das mãos excedida (${handsUsed}/${base.handCapacity}).`,
      };
    }
  }

  if (working.backpack.length > base.backpackCapacity) {
    return {
      ok: false,
      code: INVENTORY_ERROR_CODES.BACKPACK_FULL,
      message: `Capacidade da mochila excedida (${working.backpack.length}/${base.backpackCapacity}).`,
    };
  }

  const seen = new Set<ItemInstanceId>();
  for (const item of [...working.hands, ...working.backpack, ...working.body]) {
    if (seen.has(item.instanceId)) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
        message: `Exemplar duplicado após reorganização: "${item.instanceId}".`,
      };
    }
    seen.add(item.instanceId);
  }

  return { ok: true };
}

export function applyReorganizeOperations(
  working: WorkingInventory,
  operations: readonly ReorganizeOperation[],
):
  | { ok: true; discarded: ItemInstance[] }
  | { ok: false; code: InventoryErrorCode; message: string } {
  const discarded: ItemInstance[] = [];

  for (const op of operations) {
    if (op.type === "discard") {
      const loc = findInWorking(working, op.instanceId);
      if (!loc) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          message: `Exemplar "${op.instanceId}" não encontrado para descarte.`,
        };
      }
      working[loc.container].splice(loc.index, 1);
      discarded.push({ ...loc.item });
      continue;
    }

    if (op.type === "swap") {
      if (op.instanceIdA === op.instanceIdB) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
          message: `Não é possível trocar o exemplar "${op.instanceIdA}" consigo mesmo.`,
        };
      }
      const locA = findInWorking(working, op.instanceIdA);
      const locB = findInWorking(working, op.instanceIdB);
      if (!locA || !locB) {
        return {
          ok: false,
          code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          message: `Exemplares para troca não encontrados ("${op.instanceIdA}", "${op.instanceIdB}").`,
        };
      }
      const itemA = { ...locA.item };
      const itemB = { ...locB.item };
      working[locA.container][locA.index] = itemB;
      working[locB.container][locB.index] = itemA;
      continue;
    }

    // op.type === 'move'
    const loc = findInWorking(working, op.instanceId);
    if (!loc) {
      return {
        ok: false,
        code: INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
        message: `Exemplar "${op.instanceId}" não encontrado para movimentação.`,
      };
    }
    const [removed] = working[loc.container].splice(loc.index, 1);
    const itemCopy = { ...removed };

    if (op.to === "leftHand") {
      working.hands.unshift(itemCopy);
    } else if (op.to === "rightHand" || op.to === "hands") {
      working.hands.push(itemCopy);
    } else if (op.to === "body" || op.to === "armor") {
      working.body.push(itemCopy);
    } else {
      working.backpack.push(itemCopy);
    }
  }

  return { ok: true, discarded };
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
  const free = Boolean(options.free);
  const working: WorkingInventory = {
    hands: inventory.hands.map((i) => ({ ...i })),
    backpack: inventory.backpack.map((i) => ({ ...i })),
    body: inventory.armor ? [{ ...inventory.armor }] : [],
  };

  const applied = applyReorganizeOperations(working, operations);
  if (!applied.ok) {
    return {
      ok: false,
      inventory,
      discardedCards: [],
      free,
      errorCode: applied.code,
      errorMessage: applied.message,
      events: [],
    };
  }

  const validation = validateFinalWorkingInventory(working, inventory, options);
  if (!validation.ok) {
    return {
      ok: false,
      inventory,
      discardedCards: [],
      free,
      errorCode: validation.code,
      errorMessage: validation.message,
      events: [],
    };
  }

  const nextInventory: InventoryState = {
    ...inventory,
    hands: working.hands,
    backpack: working.backpack,
    armor: working.body[0] ?? null,
  };

  const events: InventoryEvent[] = [
    ...applied.discarded.map((card) => ({
      type: "ITEM_DISCARDED" as const,
      ownerId: inventory.ownerId,
      instanceId: card.instanceId,
    })),
    {
      type: "INVENTORY_REORGANIZED",
      ownerId: inventory.ownerId,
      free,
    },
  ];

  return {
    ok: true,
    inventory: nextInventory,
    discardedCards: applied.discarded,
    free,
    events,
  };
}
