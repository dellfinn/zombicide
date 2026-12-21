import type { CharacterSheetViewModel } from "./types";

export interface TradePreview {
  readonly actorCapacity: number;
  readonly allyCapacity: number;
  readonly actorUsedBefore: number;
  readonly allyUsedBefore: number;
  readonly actorUsedAfter: number;
  readonly allyUsedAfter: number;
  readonly canConfirm: boolean;
  readonly blockReason: string | null;
}

function countNonArmorItems(sheet: CharacterSheetViewModel): number {
  return sheet.hands.length + sheet.backpack.length;
}

/**
 * Calcula a ocupação resultante de mãos + mochila para ambos os sobreviventes
 * em uma troca (simétrica ou unidirecional), validando capacidade antes de confirmar.
 */
export function computeTradePreview(
  actor: CharacterSheetViewModel | null,
  ally: CharacterSheetViewModel | null,
  giveToTarget: readonly string[],
  giveToActor: readonly string[],
): TradePreview {
  if (!actor || !ally) {
    return {
      actorCapacity: 0,
      allyCapacity: 0,
      actorUsedBefore: 0,
      allyUsedBefore: 0,
      actorUsedAfter: 0,
      allyUsedAfter: 0,
      canConfirm: false,
      blockReason: "Selecione um aliado na mesma zona para trocar.",
    };
  }

  const actorCapacity = actor.handCapacity + actor.backpackCapacity;
  const allyCapacity = ally.handCapacity + ally.backpackCapacity;
  const actorUsedBefore = countNonArmorItems(actor);
  const allyUsedBefore = countNonArmorItems(ally);

  const giveToTargetSet = new Set(giveToTarget);
  const giveToActorSet = new Set(giveToActor);

  // Itens entregues do slot de armadura não liberam slot de mãos/mochila,
  // mas itens recebidos sempre entram em mochila/mãos (exceto se forem equipados depois).
  const actorArmorGiven = actor.armor && giveToTargetSet.has(actor.armor.instanceId) ? 1 : 0;
  const allyArmorGiven = ally.armor && giveToActorSet.has(ally.armor.instanceId) ? 1 : 0;

  const actorNonArmorGiven = giveToTargetSet.size - actorArmorGiven;
  const allyNonArmorGiven = giveToActorSet.size - allyArmorGiven;

  const actorUsedAfter = actorUsedBefore - actorNonArmorGiven + giveToActorSet.size;
  const allyUsedAfter = allyUsedBefore - allyNonArmorGiven + giveToTargetSet.size;

  if (giveToTargetSet.size === 0 && giveToActorSet.size === 0) {
    return {
      actorCapacity,
      allyCapacity,
      actorUsedBefore,
      allyUsedBefore,
      actorUsedAfter,
      allyUsedAfter,
      canConfirm: false,
      blockReason: "Selecione ao menos 1 item para entregar ou receber.",
    };
  }

  if (actorUsedAfter > actorCapacity) {
    return {
      actorCapacity,
      allyCapacity,
      actorUsedBefore,
      allyUsedBefore,
      actorUsedAfter,
      allyUsedAfter,
      canConfirm: false,
      blockReason: `${actor.name} está sem espaço suficiente (${actorUsedAfter}/${actorCapacity}). Entregue algum item para liberar espaço.`,
    };
  }

  if (allyUsedAfter > allyCapacity) {
    return {
      actorCapacity,
      allyCapacity,
      actorUsedBefore,
      allyUsedBefore,
      actorUsedAfter,
      allyUsedAfter,
      canConfirm: false,
      blockReason: `${ally.name} está sem espaço suficiente (${allyUsedAfter}/${allyCapacity}). Receba algum item dele para liberar espaço.`,
    };
  }

  return {
    actorCapacity,
    allyCapacity,
    actorUsedBefore,
    allyUsedBefore,
    actorUsedAfter,
    allyUsedAfter,
    canConfirm: true,
    blockReason: null,
  };
}
