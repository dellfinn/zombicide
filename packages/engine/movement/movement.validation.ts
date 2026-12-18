import type {
  Board,
  ConnectionId,
  EntityId,
  ZoneId,
} from '../board/board.types.ts'
import {
  findConnection,
  findConnectionBetween,
  findObstacleForConnection,
  findZone,
  getEntityZone,
} from '../board/board.factory.ts'
import { blocksMovement, isWallObstacle } from '../obstacles/walls.ts'
import { isDoorObstacle } from '../obstacles/doors.ts'
import type {
  MoveValidationResult,
  OpenDoorValidationResult,
} from './movement.types.ts'

export function validateMove(
  board: Board,
  entityId: EntityId,
  targetZoneId: ZoneId,
): MoveValidationResult {
  const originZone = getEntityZone(board, entityId)
  if (!originZone) {
    return {
      allowed: false,
      toZoneId: targetZoneId,
      errorCode: 'ENTITY_NOT_FOUND',
      reason: `Entidade não posicionada no tabuleiro: ${entityId}`,
    }
  }

  const targetZone = findZone(board, targetZoneId)
  if (!targetZone) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      toZoneId: targetZoneId,
      errorCode: 'TARGET_ZONE_NOT_FOUND',
      reason: `Zona de destino inexistente: ${targetZoneId}`,
    }
  }

  if (originZone.id === targetZoneId) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      toZoneId: targetZoneId,
      errorCode: 'SAME_ZONE',
      reason: 'A entidade já está na zona de destino.',
    }
  }

  const connection = findConnectionBetween(board, originZone.id, targetZoneId)
  if (!connection) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      toZoneId: targetZoneId,
      errorCode: 'NOT_ADJACENT',
      reason: `Zona ${targetZoneId} não é adjacente à zona ${originZone.id}.`,
    }
  }

  if (blocksMovement(board, connection)) {
    const obstacle = findObstacleForConnection(board, connection)

    if (connection.kind === 'wall' || isWallObstacle(obstacle)) {
      return {
        allowed: false,
        fromZoneId: originZone.id,
        toZoneId: targetZoneId,
        connectionId: connection.id,
        errorCode: 'WALL_BLOCKING',
        reason: `Uma parede bloqueia a passagem entre ${originZone.id} e ${targetZoneId}.`,
      }
    }

    if (isDoorObstacle(obstacle)) {
      if (obstacle.state === 'locked') {
        return {
          allowed: false,
          fromZoneId: originZone.id,
          toZoneId: targetZoneId,
          connectionId: connection.id,
          errorCode: 'DOOR_LOCKED',
          reason: `O portão entre ${originZone.id} e ${targetZoneId} está trancado.`,
        }
      }
      return {
        allowed: false,
        fromZoneId: originZone.id,
        toZoneId: targetZoneId,
        connectionId: connection.id,
        errorCode: 'DOOR_CLOSED',
        reason: `O portão entre ${originZone.id} e ${targetZoneId} está fechado.`,
      }
    }

    return {
      allowed: false,
      fromZoneId: originZone.id,
      toZoneId: targetZoneId,
      connectionId: connection.id,
      errorCode: 'PASSAGE_BLOCKED',
      reason: `A passagem entre ${originZone.id} e ${targetZoneId} está bloqueada.`,
    }
  }

  return {
    allowed: true,
    fromZoneId: originZone.id,
    toZoneId: targetZoneId,
    connectionId: connection.id,
  }
}

export function validateOpenDoor(
  board: Board,
  entityId: EntityId,
  target: { readonly targetZoneId?: ZoneId; readonly connectionId?: ConnectionId },
): OpenDoorValidationResult {
  const originZone = getEntityZone(board, entityId)
  if (!originZone) {
    return {
      allowed: false,
      errorCode: 'ENTITY_NOT_FOUND',
      reason: `Entidade não posicionada no tabuleiro: ${entityId}`,
    }
  }

  let connection =
    target.connectionId !== undefined
      ? findConnection(board, target.connectionId)
      : undefined

  if (!connection && target.targetZoneId !== undefined) {
    if (!findZone(board, target.targetZoneId)) {
      return {
        allowed: false,
        fromZoneId: originZone.id,
        targetZoneId: target.targetZoneId,
        errorCode: 'TARGET_ZONE_NOT_FOUND',
        reason: `Zona de destino inexistente: ${target.targetZoneId}`,
      }
    }
    connection = findConnectionBetween(board, originZone.id, target.targetZoneId)
  }

  if (!connection) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      targetZoneId: target.targetZoneId,
      errorCode: 'NOT_ADJACENT',
      reason: 'Nenhuma passagem adjacente encontrada para abrir portão.',
    }
  }

  const touchesOrigin =
    connection.from === originZone.id ||
    (connection.direction === 'bidirectional' && connection.to === originZone.id)

  if (!touchesOrigin) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      connectionId: connection.id,
      errorCode: 'NOT_ADJACENT',
      reason: 'A entidade precisa estar adjacente ao portão para abri-lo.',
    }
  }

  const resolvedTargetZoneId =
    connection.from === originZone.id ? connection.to : connection.from

  const obstacle = findObstacleForConnection(board, connection)
  if (!isDoorObstacle(obstacle)) {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      targetZoneId: resolvedTargetZoneId,
      connectionId: connection.id,
      errorCode: 'NO_DOOR_FOUND',
      reason: 'Não existe portão nesta passagem.',
    }
  }

  if (obstacle.state === 'open') {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      targetZoneId: resolvedTargetZoneId,
      connectionId: connection.id,
      obstacleId: obstacle.id,
      errorCode: 'DOOR_ALREADY_OPEN',
      reason: 'O portão já está aberto.',
    }
  }

  if (obstacle.state === 'locked') {
    return {
      allowed: false,
      fromZoneId: originZone.id,
      targetZoneId: resolvedTargetZoneId,
      connectionId: connection.id,
      obstacleId: obstacle.id,
      errorCode: 'DOOR_LOCKED',
      reason: 'O portão está trancado.',
    }
  }

  return {
    allowed: true,
    fromZoneId: originZone.id,
    targetZoneId: resolvedTargetZoneId,
    connectionId: connection.id,
    obstacleId: obstacle.id,
  }
}
