/* oxlint-disable max-lines, max-lines-per-function -- transações atômicas de reorganização e troca com validações de invariantes */
import type { ItemInstance, ItemInstanceId } from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES, type InventoryErrorCode } from "../errors.ts";
import type {
  BodySlotContext,
  InventoryEvent,
  InventoryState,
  ReorganizeOperation,
  ReorganizeOptions,
  ReorganizeResult,
  TradeAndReorganizePlan,
  TradeAndReorganizeResult,
  TradeOptions,
  TradeResult,
} from "../types.ts";
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
} from "./slots.ts";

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

export function removeItemsById(
  inventory: InventoryState,
  ids: ReadonlySet<ItemInstanceId>,
): { readonly next: InventoryState; readonly removed: ItemInstance[] } {
  const removed: ItemInstance[] = [];
  const hands: ItemInstance[] = [];
  const backpack: ItemInstance[] = [];
  let armor = inventory.armor;

  for (const item of inventory.hands) {
    if (ids.has(item.instanceId)) removed.push({ ...item });
    else hands.push({ ...item });
  }
  for (const item of inventory.backpack) {
    if (ids.has(item.instanceId)) removed.push({ ...item });
    else backpack.push({ ...item });
  }
  if (armor && ids.has(armor.instanceId)) {
    removed.push({ ...armor });
    armor = null;
  }

  return {
    next: {
      ...inventory,
      hands,
      backpack,
      armor,
    },
    removed,
  };
}

export function placeIncomingItems(
  inventory: InventoryState,
  incoming: readonly ItemInstance[],
): InventoryState | null {
  const hands = [...inventory.hands];
  const backpack = [...inventory.backpack];

  for (const item of incoming) {
    if (backpack.length < inventory.backpackCapacity) {
      backpack.push({ ...item });
    } else if (hands.length < inventory.handCapacity) {
      hands.push({ ...item });
    } else {
      return null;
    }
  }

  return {
    ...inventory,
    hands,
    backpack,
  };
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
      errorMessage: "Não é possível trocar itens consigo mesmo.",
      events: [],
    };
  }

  if (
    options.requireSameZone === true &&
    (options.fromZoneId === undefined || options.fromZoneId !== options.toZoneId)
  ) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.NOT_SAME_ZONE,
      errorMessage: "Os participantes precisam estar na mesma zona para trocar itens.",
      events: [],
    };
  }

  const offerSet = new Set(offerInstanceIds);
  const requestSet = new Set(requestInstanceIds);
  if (offerSet.size !== offerInstanceIds.length || requestSet.size !== requestInstanceIds.length) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
      errorMessage: "A lista de troca contém referências duplicadas de exemplares.",
      events: [],
    };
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
      };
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
      };
    }
  }

  const fromRemoved = removeItemsById(fromInventory, offerSet);
  const toRemoved = removeItemsById(toInventory, requestSet);

  const nextFrom = placeIncomingItems(fromRemoved.next, toRemoved.removed);
  const nextTo = placeIncomingItems(toRemoved.next, fromRemoved.removed);

  if (!nextFrom || !nextTo) {
    return {
      ok: false,
      fromInventory,
      toInventory,
      errorCode: INVENTORY_ERROR_CODES.INVENTORY_FULL,
      errorMessage: "Espaço insuficiente para concluir a troca de itens.",
      events: [],
    };
  }

  return {
    ok: true,
    fromInventory: nextFrom,
    toInventory: nextTo,
    events: [
      {
        type: "ITEM_TRANSFERRED",
        fromOwnerId: fromInventory.ownerId,
        toOwnerId: toInventory.ownerId,
        sentIds: [...offerInstanceIds],
        receivedIds: [...requestInstanceIds],
      },
    ],
  };
}

export function spillOverflowFromBackpack(
  working: WorkingInventory,
  base: InventoryState,
  context: BodySlotContext,
): void {
  while (working.backpack.length > base.backpackCapacity) {
    // Tenta mover algum item compatível da mochila para mãos ou body se houver espaço
    const idxForHands = working.backpack.findIndex((item) => {
      if (working.hands.length >= base.handCapacity) return false;
      if (context.definitions && !canPlaceInHandsSlot(item, context.definitions)) return false;
      const req = context.definitions?.[item.definitionId]?.handsRequired ?? 1;
      return (
        getHandsUsed(working.hands, context.definitions) + Math.max(1, req) <= base.handCapacity
      );
    });
    if (idxForHands !== -1) {
      const [moved] = working.backpack.splice(idxForHands, 1);
      working.hands.push(moved);
      continue;
    }

    const idxForBody = working.backpack.findIndex(
      (item) => working.body.length === 0 && canEquipInBodySlot(item, context),
    );
    if (idxForBody !== -1) {
      const [moved] = working.backpack.splice(idxForBody, 1);
      working.body.push(moved);
      continue;
    }

    break;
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
  const giveToB = plan.giveToB ?? [];
  const giveToA = plan.giveToA ?? [];
  const reorganizeA = plan.reorganizeA ?? [];
  const reorganizeB = plan.reorganizeB ?? [];

  if (invA.ownerId === invB.ownerId) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: INVENTORY_ERROR_CODES.SAME_OWNER_TRADE,
      errorMessage: "Não é possível trocar itens consigo mesmo.",
      events: [],
    };
  }

  if (
    plan.requireSameZone === true &&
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
      errorMessage: "Os sobreviventes precisam estar na mesma zona para trocar itens.",
      events: [],
    };
  }

  const giveToBSet = new Set(giveToB);
  const giveToASet = new Set(giveToA);
  if (giveToBSet.size !== giveToB.length || giveToASet.size !== giveToA.length) {
    return {
      ok: false,
      invA,
      invB,
      discardedCardsA: [],
      discardedCardsB: [],
      discardedCards: [],
      errorCode: INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
      errorMessage: "Plano de troca contém referências duplicadas de exemplares.",
      events: [],
    };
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
      };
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
      };
    }
  }

  const removedFromA = removeItemsById(invA, giveToBSet);
  const removedFromB = removeItemsById(invB, giveToASet);

  const workingA: WorkingInventory = {
    hands: removedFromA.next.hands.map((i) => ({ ...i })),
    backpack: [...removedFromA.next.backpack.map((i) => ({ ...i })), ...removedFromB.removed],
    body: removedFromA.next.armor ? [{ ...removedFromA.next.armor }] : [],
  };
  const workingB: WorkingInventory = {
    hands: removedFromB.next.hands.map((i) => ({ ...i })),
    backpack: [...removedFromB.next.backpack.map((i) => ({ ...i })), ...removedFromA.removed],
    body: removedFromB.next.armor ? [{ ...removedFromB.next.armor }] : [],
  };

  const contextA: BodySlotContext = {
    ...(plan.definitions !== undefined ? { definitions: plan.definitions } : {}),
    ...plan.bodyContextA,
  };
  const contextB: BodySlotContext = {
    ...(plan.definitions !== undefined ? { definitions: plan.definitions } : {}),
    ...plan.bodyContextB,
  };

  const appliedA = applyReorganizeOperations(workingA, reorganizeA);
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
    };
  }

  const appliedB = applyReorganizeOperations(workingB, reorganizeB);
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
    };
  }

  // Se não houve operações explícitas de reorganização e a mochila transbordou com recebidos, acomoda em slots livres
  if (reorganizeA.length === 0) {
    spillOverflowFromBackpack(workingA, invA, contextA);
  }
  if (reorganizeB.length === 0) {
    spillOverflowFromBackpack(workingB, invB, contextB);
  }

  const validA = validateFinalWorkingInventory(workingA, invA, contextA);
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
    };
  }

  const validB = validateFinalWorkingInventory(workingB, invB, contextB);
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
    };
  }

  const nextInvA: InventoryState = {
    ...invA,
    hands: workingA.hands,
    backpack: workingA.backpack,
    armor: workingA.body[0] ?? null,
  };
  const nextInvB: InventoryState = {
    ...invB,
    hands: workingB.hands,
    backpack: workingB.backpack,
    armor: workingB.body[0] ?? null,
  };

  const events: InventoryEvent[] = [];
  if (giveToB.length > 0 || giveToA.length > 0) {
    events.push({
      type: "ITEM_TRANSFERRED",
      fromOwnerId: invA.ownerId,
      toOwnerId: invB.ownerId,
      sentIds: [...giveToB],
      receivedIds: [...giveToA],
    });
  }
  for (const card of appliedA.discarded) {
    events.push({ type: "ITEM_DISCARDED", ownerId: invA.ownerId, instanceId: card.instanceId });
  }
  for (const card of appliedB.discarded) {
    events.push({ type: "ITEM_DISCARDED", ownerId: invB.ownerId, instanceId: card.instanceId });
  }
  events.push(
    { type: "INVENTORY_REORGANIZED", ownerId: invA.ownerId, free: false },
    { type: "INVENTORY_REORGANIZED", ownerId: invB.ownerId, free: true },
  );

  return {
    ok: true,
    invA: nextInvA,
    invB: nextInvB,
    discardedCardsA: appliedA.discarded,
    discardedCardsB: appliedB.discarded,
    discardedCards: [...appliedA.discarded, ...appliedB.discarded],
    events,
  };
}
