import {
  discardItem,
  equipItem,
  searchItem,
  unequipItem,
} from "../../../packages/engine/inventory/index.ts";
import type { RoomRuntimeState } from "./commandDispatcher.ts";
import { rejectCommand, type CommandTransitionResult } from "./commandTurnHandlers.ts";
import type { OperationResult } from "./types.ts";

export function requireActiveTurnInventory(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  phaseMessage: string,
) {
  if (room.match.phase !== "player_turn") {
    return rejectCommand("INVALID_PHASE", phaseMessage, {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  if (room.match.activeSessionId !== playerId) {
    return rejectCommand("OUT_OF_TURN", "Ação recusada: fora do turno ativo.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  const inventory = room.match.inventories[playerId];
  if (inventory === undefined) {
    return rejectCommand("INVENTORY_ERROR", "Inventário do jogador não encontrado.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return { ok: true as const, value: inventory };
}

function requireInstanceId(
  payload: Record<string, unknown>,
  commandId: string,
  revision: number,
  message: string,
): OperationResult<string> {
  const instanceId = payload.instanceId;
  if (typeof instanceId !== "string" || instanceId.trim().length === 0) {
    return rejectCommand("INVALID_COMMAND", message, { commandId, currentRevision: revision });
  }
  return { ok: true, value: instanceId };
}

export function handleSearchCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  const inv = requireActiveTurnInventory(
    room,
    playerId,
    commandId,
    "Busca só pode ser executada no turno dos jogadores.",
  );
  if (!inv.ok) return inv;

  const preferSlot =
    payload.preferSlot === "hands" || payload.preferSlot === "backpack"
      ? payload.preferSlot
      : "backpack";
  const result = searchItem(room.match.deck, inv.value, { random: room.rng.next, preferSlot });
  if (!result.ok || !result.item) {
    return rejectCommand(
      "INVENTORY_ERROR",
      result.errorMessage ?? "Não foi possível buscar equipamento.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  const drawnEvt = result.events[0];
  return {
    ok: true,
    value: {
      nextMatch: {
        ...room.match,
        deck: result.deck,
        inventories: { ...room.match.inventories, [playerId]: result.inventory },
        revision: room.match.revision + 1,
      },
      event: {
        type: "ITEM_SEARCHED",
        playerId,
        instanceId: result.item.instanceId,
        definitionId: result.item.definitionId,
        reshuffled: drawnEvt?.type === "ITEM_DRAWN" ? drawnEvt.reshuffled : false,
      },
    },
  };
}

export function handleEquipCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  const inv = requireActiveTurnInventory(
    room,
    playerId,
    commandId,
    "Equipar só é permitido no turno dos jogadores.",
  );
  if (!inv.ok) return inv;

  const idCheck = requireInstanceId(
    payload,
    commandId,
    room.match.revision,
    'Campo "instanceId" obrigatório para equipar.',
  );
  if (!idCheck.ok) return idCheck;

  const targetSlot = payload.targetSlot === "armor" ? "armor" : "hands";
  const result = equipItem(inv.value, idCheck.value, targetSlot);
  if (!result.ok) {
    return rejectCommand("INVENTORY_ERROR", result.errorMessage ?? "Não foi possível equipar.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return {
    ok: true,
    value: {
      nextMatch: {
        ...room.match,
        inventories: { ...room.match.inventories, [playerId]: result.inventory },
        revision: room.match.revision + 1,
      },
      event: { type: "ITEM_EQUIPPED", playerId, instanceId: idCheck.value, slot: targetSlot },
    },
  };
}

export function handleUnequipCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  const inv = requireActiveTurnInventory(
    room,
    playerId,
    commandId,
    "Desequipar só é permitido no turno dos jogadores.",
  );
  if (!inv.ok) return inv;

  const idCheck = requireInstanceId(
    payload,
    commandId,
    room.match.revision,
    'Campo "instanceId" obrigatório para desequipar.',
  );
  if (!idCheck.ok) return idCheck;

  const result = unequipItem(inv.value, idCheck.value);
  if (!result.ok) {
    return rejectCommand("INVENTORY_ERROR", result.errorMessage ?? "Não foi possível desequipar.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return {
    ok: true,
    value: {
      nextMatch: {
        ...room.match,
        inventories: { ...room.match.inventories, [playerId]: result.inventory },
        revision: room.match.revision + 1,
      },
      event: { type: "ITEM_UNEQUIPPED", playerId, instanceId: idCheck.value },
    },
  };
}

export function handleDiscardCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  const inv = requireActiveTurnInventory(
    room,
    playerId,
    commandId,
    "Descartar só é permitido no turno dos jogadores.",
  );
  if (!inv.ok) return inv;

  const idCheck = requireInstanceId(
    payload,
    commandId,
    room.match.revision,
    'Campo "instanceId" obrigatório para descartar.',
  );
  if (!idCheck.ok) return idCheck;

  const result = discardItem(inv.value, room.match.deck, idCheck.value);
  if (!result.ok || !result.deck) {
    return rejectCommand(
      "INVENTORY_ERROR",
      result.errorMessage ?? "Não foi possível descartar o item.",
      { commandId, currentRevision: room.match.revision },
    );
  }
  return {
    ok: true,
    value: {
      nextMatch: {
        ...room.match,
        deck: result.deck,
        inventories: { ...room.match.inventories, [playerId]: result.inventory },
        revision: room.match.revision + 1,
      },
      event: { type: "ITEM_DISCARDED", playerId, instanceId: idCheck.value },
    },
  };
}
