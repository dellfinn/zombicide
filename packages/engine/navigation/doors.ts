/* oxlint-disable max-lines-per-function -- Avaliação e abertura atômica de portas com validação de política e eventos */
import { NAVIGATION_ERROR_CODES } from "./errors.ts";
import { compareIds, getDoor } from "./graph.ts";
import type {
  Connection,
  ConnectionId,
  Door,
  DoorId,
  DoorOpenOptions,
  NavigationEvent,
  NavigationGraph,
  NavigationState,
  OpenDoorCommand,
  OpenDoorResult,
  ValidationResult,
  VisibilityState,
} from "./types.ts";
import { validateCommandContext } from "./validation.ts";

export function getDoorConnections(graph: NavigationGraph, doorId: DoorId): readonly Connection[] {
  const result = Object.values(graph.connections).filter((conn) => conn.doorId === doorId);
  Array.prototype.sort.call(result, (a: Connection, b: Connection) => compareIds(a.id, b.id));
  return result;
}

interface ResolvedDoorOpen {
  readonly valid: true;
  readonly cost: number;
  readonly visibilityOnOpen: VisibilityState;
  readonly door: Door;
  readonly connections: readonly Connection[];
}

function evaluateDoorOpen(
  state: NavigationState,
  command: OpenDoorCommand,
  options: DoorOpenOptions = {},
): ResolvedDoorOpen | (ValidationResult & { readonly valid: false }) {
  const contextCheck = validateCommandContext(state, command);
  if (!contextCheck.valid) {
    return contextCheck;
  }
  const { entity } = contextCheck;

  const door = getDoor(state.graph, command.doorId);
  if (!door) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_DOOR,
      reason: `Porta "${command.doorId}" não encontrada.`,
    };
  }

  if (door.state === "open") {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.DOOR_ALREADY_OPEN,
      reason: `Porta "${door.id}" já está aberta.`,
    };
  }

  const isAdjacentToDoor = door.zones[0] === entity.zoneId || door.zones[1] === entity.zoneId;
  if (!isAdjacentToDoor) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.NOT_ADJACENT,
      reason: `Entidade "${entity.id}" na zona "${entity.zoneId}" não está adjacente à porta "${door.id}".`,
    };
  }

  const connections = getDoorConnections(state.graph, door.id);
  if (connections.length === 0) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_CONNECTION,
      reason: `Porta "${door.id}" não possui conexões associadas no grafo.`,
    };
  }

  let cost = options.defaultCost ?? 1;
  let visibilityOnOpen: VisibilityState = options.visibilityOnOpen ?? "clear";

  if (options.policy) {
    const decision = options.policy({
      state,
      entity,
      door,
      connections,
    });
    if (!decision.allowed) {
      return {
        valid: false,
        code: decision.code ?? NAVIGATION_ERROR_CODES.DOOR_LOCKED,
        reason: decision.reason ?? `Abertura da porta "${door.id}" bloqueada pela política.`,
      };
    }
    if (decision.cost !== undefined) {
      cost = decision.cost;
    }
    if (decision.visibilityOnOpen !== undefined) {
      visibilityOnOpen = decision.visibilityOnOpen;
    }
  } else if (door.state === "locked") {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.DOOR_LOCKED,
      reason: `Porta "${door.id}" está trancada.`,
    };
  }

  const normalizedCost = Number.isFinite(cost) && cost >= 0 ? cost : 1;
  if (entity.actionsRemaining < normalizedCost) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS,
      reason: `Saldo de ações insuficiente para abrir a porta "${door.id}" (${entity.actionsRemaining} disponível, ${normalizedCost} necessário).`,
      cost: normalizedCost,
    };
  }

  return {
    valid: true,
    cost: normalizedCost,
    visibilityOnOpen,
    door,
    connections,
  };
}

export function canOpenDoor(
  state: NavigationState,
  command: OpenDoorCommand,
  options: DoorOpenOptions = {},
): ValidationResult {
  const result = evaluateDoorOpen(state, command, options);
  if (!result.valid) {
    return result;
  }
  return {
    valid: true,
    cost: result.cost,
  };
}

export function openDoor(
  state: NavigationState,
  command: OpenDoorCommand,
  options: DoorOpenOptions = {},
): OpenDoorResult {
  const evaluation = evaluateDoorOpen(state, command, options);

  if (!evaluation.valid) {
    const code = evaluation.code ?? NAVIGATION_ERROR_CODES.DOOR_CLOSED;
    const reason = evaluation.reason ?? "Abertura de porta rejeitada.";
    return {
      ok: false,
      state,
      errorCode: code,
      errorMessage: reason,
      costApplied: 0,
      events: [
        {
          type: "DOOR_OPEN_REJECTED",
          doorId: command.doorId,
          entityId: command.entityId,
          playerId: command.playerId,
          code,
          reason,
        },
      ],
    };
  }

  const { door, connections, cost, visibilityOnOpen } = evaluation;
  const entity = state.entities[command.entityId];

  const updatedDoor: Door = {
    ...door,
    state: "open",
  };

  const updatedConnections: Record<ConnectionId, Connection> = {
    ...state.graph.connections,
  };
  const events: NavigationEvent[] = [
    {
      type: "DOOR_OPENED",
      doorId: door.id,
      entityId: entity.id,
      playerId: command.playerId,
      zones: [door.zones[0], door.zones[1]],
      cost,
    },
  ];

  for (const conn of connections) {
    const nextConn: Connection = {
      ...conn,
      passage: "open",
      visibility: visibilityOnOpen,
    };
    updatedConnections[conn.id] = nextConn;
    events.push({
      type: "CONNECTION_CHANGED",
      connectionId: conn.id,
      from: conn.from,
      to: conn.to,
      passage: nextConn.passage,
      visibility: nextConn.visibility,
      doorId: conn.doorId,
    });
  }

  const nextGraph: NavigationGraph = {
    ...state.graph,
    doors: {
      ...state.graph.doors,
      [door.id]: updatedDoor,
    },
    connections: updatedConnections,
  };

  const nextState: NavigationState = {
    ...state,
    graph: nextGraph,
    entities: {
      ...state.entities,
      [entity.id]: {
        ...entity,
        actionsRemaining: entity.actionsRemaining - cost,
      },
    },
    processedCommandIds:
      command.commandId !== undefined
        ? [...state.processedCommandIds, command.commandId]
        : state.processedCommandIds,
  };

  return {
    ok: true,
    state: nextState,
    costApplied: cost,
    events,
  };
}
