import { tradeItems } from "../../../packages/engine/inventory/index.ts";
import type { RoomRuntimeState } from "./commandDispatcher.ts";
import { requireActiveTurnInventory } from "./commandInventoryHandlers.ts";
import { rejectCommand, type CommandTransitionResult } from "./commandTurnHandlers.ts";
import type { OperationResult } from "./types.ts";

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function extractTradeParams(
  room: RoomRuntimeState,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<{
  readonly targetPlayerId: string;
  readonly offerIds: string[];
  readonly requestIds: string[];
}> {
  const targetPlayerId = payload.targetPlayerId;
  if (typeof targetPlayerId !== "string" || targetPlayerId.trim().length === 0) {
    return rejectCommand("INVALID_COMMAND", 'Campo "targetPlayerId" obrigatório para troca.', {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  const offerIds = isStringArray(payload.offerInstanceIds) ? payload.offerInstanceIds : [];
  const requestIds = isStringArray(payload.requestInstanceIds) ? payload.requestInstanceIds : [];
  if (offerIds.length === 0 && requestIds.length === 0) {
    return rejectCommand("INVALID_COMMAND", "Informe ao menos um item para troca.", {
      commandId,
      currentRevision: room.match.revision,
    });
  }
  return { ok: true, value: { targetPlayerId, offerIds, requestIds } };
}

function buildTradeResult(
  room: RoomRuntimeState,
  playerId: string,
  targetPlayerId: string,
  fromInventory: RoomRuntimeState["match"]["inventories"][string],
  toInventory: RoomRuntimeState["match"]["inventories"][string],
  offerIds: readonly string[],
  requestIds: readonly string[],
): OperationResult<CommandTransitionResult> {
  return {
    ok: true,
    value: {
      nextMatch: {
        ...room.match,
        inventories: {
          ...room.match.inventories,
          [playerId]: fromInventory,
          [targetPlayerId]: toInventory,
        },
        revision: room.match.revision + 1,
      },
      event: {
        type: "ITEM_TRADED",
        playerId,
        targetPlayerId,
        sentIds: [...offerIds],
        receivedIds: [...requestIds],
      },
    },
  };
}

export function handleTradeCommand(
  room: RoomRuntimeState,
  playerId: string,
  commandId: string,
  payload: Record<string, unknown>,
): OperationResult<CommandTransitionResult> {
  const rev = room.match.revision;
  const inv = requireActiveTurnInventory(
    room,
    playerId,
    commandId,
    "Troca só é permitida no turno dos jogadores.",
  );
  if (!inv.ok) return inv;

  const params = extractTradeParams(room, commandId, payload);
  if (!params.ok) return params;
  const { targetPlayerId, offerIds, requestIds } = params.value;

  const toInv = room.match.inventories[targetPlayerId];
  if (toInv === undefined) {
    return rejectCommand("INVENTORY_ERROR", "Inventário de origem ou destino não encontrado.", {
      commandId,
      currentRevision: rev,
    });
  }
  const result = tradeItems(inv.value, toInv, offerIds, requestIds);
  if (!result.ok) {
    return rejectCommand("INVENTORY_ERROR", result.errorMessage ?? "Troca recusada.", {
      commandId,
      currentRevision: rev,
    });
  }
  return buildTradeResult(
    room,
    playerId,
    targetPlayerId,
    result.fromInventory,
    result.toInventory,
    offerIds,
    requestIds,
  );
}
