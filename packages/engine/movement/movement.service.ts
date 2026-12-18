import type {
  Board,
  ConnectionId,
  EntityId,
  ZoneId,
} from '../board/board.types.ts'
import { getEntityZone, placeEntityInZone } from '../board/board.factory.ts'
import { getAdjacentZoneIds } from '../graph/adjacency.ts'
import { openDoor } from '../obstacles/doors.ts'
import type { MoveResult, OpenDoorResult } from './movement.types.ts'
import { validateMove, validateOpenDoor } from './movement.validation.ts'

export function listAccessibleDestinations(
  board: Board,
  entityId: EntityId,
): readonly ZoneId[] {
  const originZone = getEntityZone(board, entityId)
  if (!originZone) return []

  return getAdjacentZoneIds(board, originZone.id, {
    mode: 'movement',
    includeBlocked: false,
  })
}

export function moveEntity(
  board: Board,
  entityId: EntityId,
  targetZoneId: ZoneId,
): MoveResult {
  const validation = validateMove(board, entityId, targetZoneId)
  if (!validation.allowed) {
    return {
      ok: false,
      board,
      entityId,
      fromZoneId: validation.fromZoneId,
      toZoneId: targetZoneId,
      connectionId: validation.connectionId,
      errorCode: validation.errorCode,
      reason: validation.reason,
    }
  }

  const nextBoard = placeEntityInZone(board, entityId, targetZoneId)

  return {
    ok: true,
    board: nextBoard,
    entityId,
    fromZoneId: validation.fromZoneId,
    toZoneId: targetZoneId,
    connectionId: validation.connectionId,
  }
}

export function openDoorForEntity(
  board: Board,
  entityId: EntityId,
  target: { readonly targetZoneId?: ZoneId; readonly connectionId?: ConnectionId },
): OpenDoorResult {
  const validation = validateOpenDoor(board, entityId, target)
  if (!validation.allowed || !validation.connectionId) {
    return {
      ok: false,
      board,
      entityId,
      connectionId: validation.connectionId,
      obstacleId: validation.obstacleId,
      errorCode: validation.errorCode,
      reason: validation.reason,
    }
  }

  const transition = openDoor(board, validation.connectionId)
  if (!transition.ok) {
    return {
      ok: false,
      board,
      entityId,
      connectionId: validation.connectionId,
      obstacleId: validation.obstacleId,
      reason: transition.reason,
    }
  }

  return {
    ok: true,
    board: transition.board,
    entityId,
    connectionId: transition.connectionId,
    obstacleId: transition.obstacleId,
  }
}
