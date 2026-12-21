import type { ItemInstance, ItemInstanceId } from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES, type InventoryErrorCode } from "../errors.ts";
import type {
  BodySlotContext,
  InventoryEvent,
  InventoryState,
  TradeAndReorganizePlan,
  TradeAndReorganizeResult,
  TradeOptions,
  TradeResult,
} from "../types.ts";
import {
  applyReorganizeOperations,
  validateFinalWorkingInventory,
  type WorkingInventory,
} from "./reorganize.ts";
import {
  canEquipInBodySlot,
  canPlaceInHandsSlot,
  findItemLocation,
  getHandsUsed,
} from "./slots.ts";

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

function buildTradeAndReorganizeFailure(
  invA: InventoryState,
  invB: InventoryState,
  errorCode: InventoryErrorCode,
  errorMessage: string,
): TradeAndReorganizeResult {
  return {
    ok: false,
    invA,
    invB,
    discardedCardsA: [],
    discardedCardsB: [],
    discardedCards: [],
    errorCode,
    errorMessage,
    events: [],
  };
}

function validateTradeAndReorganizeRequest(
  invA: InventoryState,
  invB: InventoryState,
  giveToB: readonly ItemInstanceId[],
  giveToA: readonly ItemInstanceId[],
  plan: TradeAndReorganizePlan,
):
  | {
      readonly ok: true;
      readonly giveToBSet: Set<ItemInstanceId>;
      readonly giveToASet: Set<ItemInstanceId>;
    }
  | { readonly ok: false; readonly result: TradeAndReorganizeResult } {
  if (invA.ownerId === invB.ownerId) {
    return {
      ok: false,
      result: buildTradeAndReorganizeFailure(
        invA,
        invB,
        INVENTORY_ERROR_CODES.SAME_OWNER_TRADE,
        "Não é possível trocar itens consigo mesmo.",
      ),
    };
  }

  if (
    plan.requireSameZone === true &&
    (plan.zoneIdA === undefined || plan.zoneIdA !== plan.zoneIdB)
  ) {
    return {
      ok: false,
      result: buildTradeAndReorganizeFailure(
        invA,
        invB,
        INVENTORY_ERROR_CODES.NOT_SAME_ZONE,
        "Os sobreviventes precisam estar na mesma zona para trocar itens.",
      ),
    };
  }

  const giveToBSet = new Set(giveToB);
  const giveToASet = new Set(giveToA);
  if (giveToBSet.size !== giveToB.length || giveToASet.size !== giveToA.length) {
    return {
      ok: false,
      result: buildTradeAndReorganizeFailure(
        invA,
        invB,
        INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE,
        "Plano de troca contém referências duplicadas de exemplares.",
      ),
    };
  }

  for (const id of giveToBSet) {
    if (!findItemLocation(invA, id)) {
      return {
        ok: false,
        result: buildTradeAndReorganizeFailure(
          invA,
          invB,
          INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          `Exemplar "${id}" não pertence a "${invA.ownerId}".`,
        ),
      };
    }
  }

  for (const id of giveToASet) {
    if (!findItemLocation(invB, id)) {
      return {
        ok: false,
        result: buildTradeAndReorganizeFailure(
          invA,
          invB,
          INVENTORY_ERROR_CODES.ITEM_NOT_FOUND,
          `Exemplar "${id}" não pertence a "${invB.ownerId}".`,
        ),
      };
    }
  }

  return { ok: true, giveToBSet, giveToASet };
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

  const precheck = validateTradeAndReorganizeRequest(invA, invB, giveToB, giveToA, plan);
  if (!precheck.ok) {
    return precheck.result;
  }

  const removedFromA = removeItemsById(invA, precheck.giveToBSet);
  const removedFromB = removeItemsById(invB, precheck.giveToASet);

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
    return buildTradeAndReorganizeFailure(invA, invB, appliedA.code, appliedA.message);
  }

  const appliedB = applyReorganizeOperations(workingB, reorganizeB);
  if (!appliedB.ok) {
    return buildTradeAndReorganizeFailure(invA, invB, appliedB.code, appliedB.message);
  }

  if (reorganizeA.length === 0) {
    spillOverflowFromBackpack(workingA, invA, contextA);
  }
  if (reorganizeB.length === 0) {
    spillOverflowFromBackpack(workingB, invB, contextB);
  }

  const validA = validateFinalWorkingInventory(workingA, invA, contextA);
  if (!validA.ok) {
    return buildTradeAndReorganizeFailure(invA, invB, validA.code, validA.message);
  }

  const validB = validateFinalWorkingInventory(workingB, invB, contextB);
  if (!validB.ok) {
    return buildTradeAndReorganizeFailure(invA, invB, validB.code, validB.message);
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
