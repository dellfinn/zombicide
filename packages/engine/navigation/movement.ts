/* oxlint-disable max-lines, max-lines-per-function -- Regras de validação, execução e rastreio de movimento multi-zona */
import { getConnection } from "./connections.ts";
import { NAVIGATION_ERROR_CODES, NavigationError } from "./errors.ts";
import { compareIds, getZone } from "./graph.ts";
import type {
  Connection,
  EntityId,
  MovementCommand,
  MovementCostPolicy,
  MovementOptions,
  MovementResult,
  MovingEntity,
  MultiZoneMoveTraceResult,
  NavigationGraph,
  NavigationState,
  NavigationStateInput,
  ValidationResult,
  ZoneId,
} from "./types.ts";
import { validateCommandContext } from "./validation.ts";

export function createNavigationState(input: NavigationStateInput): NavigationState {
  const entities: Record<EntityId, MovingEntity> = {};
  const sortedEntities = [...input.entities];
  Array.prototype.sort.call(sortedEntities, (a: MovingEntity, b: MovingEntity) =>
    compareIds(a.id, b.id),
  );

  for (const entity of sortedEntities) {
    if (Object.hasOwn(entities, entity.id)) {
      throw new NavigationError(
        NAVIGATION_ERROR_CODES.DUPLICATE_ID,
        `Identificador de entidade duplicado: "${entity.id}".`,
      );
    }
    if (!getZone(input.graph, entity.zoneId)) {
      throw new NavigationError(
        NAVIGATION_ERROR_CODES.INVALID_ZONE,
        `Entidade "${entity.id}" referencia zona inicial inexistente "${entity.zoneId}".`,
      );
    }
    if (!Number.isFinite(entity.actionsRemaining) || entity.actionsRemaining < 0) {
      throw new NavigationError(
        NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS,
        `Saldo de ações inválido para entidade "${entity.id}".`,
      );
    }
    entities[entity.id] = structuredClone(entity);
  }

  return {
    graph: structuredClone(input.graph),
    entities,
    ...(input.activePlayerId !== undefined ? { activePlayerId: input.activePlayerId } : {}),
    processedCommandIds: [...(input.processedCommandIds ?? [])],
  };
}

export function getMovementCost(
  state: NavigationState,
  entity: MovingEntity,
  connection: Connection,
  policy?: MovementCostPolicy,
  defaultCost?: number,
): number {
  const fromZone = getZone(state.graph, entity.zoneId);
  const targetZoneId = connection.from === entity.zoneId ? connection.to : connection.from;
  const toZone = getZone(state.graph, targetZoneId);

  if (policy && fromZone && toZone) {
    const computed = policy({
      state,
      entity,
      fromZone,
      toZone,
      connection,
    });
    return Number.isFinite(computed) && computed >= 0 ? computed : 0;
  }

  const baseCost = defaultCost ?? connection.cost;
  return Number.isFinite(baseCost) && baseCost >= 0 ? baseCost : 1;
}

export function canMove(
  state: NavigationState,
  command: MovementCommand,
  options: MovementOptions = {},
): ValidationResult {
  const contextCheck = validateCommandContext(state, command);
  if (!contextCheck.valid) {
    return contextCheck;
  }
  const { entity } = contextCheck;

  const originZone = getZone(state.graph, entity.zoneId);
  if (!originZone) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
      reason: `Zona de origem "${entity.zoneId}" não existe no grafo.`,
    };
  }

  const targetZone = getZone(state.graph, command.targetZoneId);
  if (!targetZone) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
      reason: `Zona de destino "${command.targetZoneId}" não existe no grafo.`,
    };
  }

  if (entity.zoneId === command.targetZoneId) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.SAME_ZONE,
      reason: `Entidade "${entity.id}" já está na zona "${command.targetZoneId}".`,
    };
  }

  const connection = getConnection(state.graph, entity.zoneId, command.targetZoneId);
  if (!connection) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.NOT_ADJACENT,
      reason: `Zona "${command.targetZoneId}" não é adjacente a "${entity.zoneId}".`,
    };
  }

  if (connection.passage !== "open") {
    if (connection.doorId !== undefined) {
      const door = state.graph.doors[connection.doorId];
      if (door?.state === "locked") {
        return {
          valid: false,
          code: NAVIGATION_ERROR_CODES.DOOR_LOCKED,
          reason: `Porta "${door.id}" está trancada.`,
        };
      }
      return {
        valid: false,
        code: NAVIGATION_ERROR_CODES.DOOR_CLOSED,
        reason: `Porta "${connection.doorId}" está fechada.`,
      };
    }

    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.PATH_BLOCKED,
      reason: `Passagem entre "${entity.zoneId}" e "${command.targetZoneId}" está bloqueada.`,
    };
  }

  const cost = getMovementCost(state, entity, connection, options.costPolicy, options.defaultCost);

  if (entity.actionsRemaining < cost) {
    return {
      valid: false,
      code: NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS,
      reason: `Saldo de ações insuficiente (${entity.actionsRemaining} disponível, ${cost} necessário).`,
      cost,
    };
  }

  return {
    valid: true,
    cost,
  };
}

export function moveEntity(
  state: NavigationState,
  command: MovementCommand,
  options: MovementOptions = {},
): MovementResult {
  const validation = canMove(state, command, options);

  if (!validation.valid) {
    const code = validation.code ?? NAVIGATION_ERROR_CODES.PATH_BLOCKED;
    const reason = validation.reason ?? "Movimento rejeitado.";
    return {
      ok: false,
      state,
      errorCode: code,
      errorMessage: reason,
      costApplied: 0,
      events: [
        {
          type: "MOVEMENT_REJECTED",
          entityId: command.entityId,
          playerId: command.playerId,
          targetZoneId: command.targetZoneId,
          code,
          reason,
        },
      ],
    };
  }

  const entity = state.entities[command.entityId];
  const cost = validation.cost ?? 1;

  const updatedEntity: MovingEntity = {
    ...entity,
    zoneId: command.targetZoneId,
    actionsRemaining: entity.actionsRemaining - cost,
  };

  const nextState: NavigationState = {
    ...state,
    entities: {
      ...state.entities,
      [entity.id]: updatedEntity,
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
    events: [
      {
        type: "ENTITY_MOVED",
        entityId: entity.id,
        playerId: command.playerId,
        fromZoneId: entity.zoneId,
        toZoneId: command.targetZoneId,
        cost,
      },
    ],
  };
}

/**
 * Traça um movimento multi-zona (ex.: Sprint / Speed / Movement multi-zone).
 * Regra oficial Black Plague (p. 19): entrar em qualquer zona contendo zumbis
 * encerra imediatamente o restante do movimento daquela ação.
 */
export function traceMultiZoneMove(
  board: NavigationGraph,
  fromZoneId: ZoneId,
  pathZoneIds: readonly ZoneId[],
  occupiedByZombieZoneIds: ReadonlySet<ZoneId> | readonly ZoneId[],
): MultiZoneMoveTraceResult {
  const zombieZones =
    occupiedByZombieZoneIds instanceof Set
      ? occupiedByZombieZoneIds
      : new Set<ZoneId>(occupiedByZombieZoneIds);

  let currentZoneId = fromZoneId;
  let stepsTaken = 0;
  const traversedZoneIds: ZoneId[] = [fromZoneId];

  if (!getZone(board, fromZoneId)) {
    return {
      stoppedZoneId: fromZoneId,
      stepsTaken: 0,
      stoppedByZombie: false,
      traversedZoneIds,
    };
  }

  for (const nextZoneId of pathZoneIds) {
    if (!getZone(board, nextZoneId)) {
      break;
    }
    const connection = getConnection(board, currentZoneId, nextZoneId);
    if (!connection || connection.passage !== "open") {
      break;
    }

    currentZoneId = nextZoneId;
    stepsTaken += 1;
    traversedZoneIds.push(nextZoneId);

    if (zombieZones.has(nextZoneId)) {
      return {
        stoppedZoneId: nextZoneId,
        stepsTaken,
        stoppedByZombie: true,
        enteredZombieZoneId: nextZoneId,
        traversedZoneIds,
      };
    }
  }

  return {
    stoppedZoneId: currentZoneId,
    stepsTaken,
    stoppedByZombie: false,
    traversedZoneIds,
  };
}
