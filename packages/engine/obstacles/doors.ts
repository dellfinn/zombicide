import type {
  Board,
  ConnectionId,
  Obstacle,
  ObstacleId,
} from '../board/board.types.ts'
import { findConnection, findObstacle, findObstacleForConnection } from '../board/board.factory.ts'

export type DoorActionErrorCode =
  | 'DOOR_NOT_FOUND'
  | 'NOT_A_DOOR'
  | 'DOOR_ALREADY_OPEN'
  | 'DOOR_ALREADY_CLOSED'
  | 'DOOR_LOCKED'

export interface DoorTransitionResult {
  readonly ok: boolean
  readonly board: Board
  readonly obstacleId?: ObstacleId
  readonly connectionId?: ConnectionId
  readonly errorCode?: DoorActionErrorCode
  readonly reason?: string
}

export function isDoorObstacle(
  obstacle: Obstacle | undefined,
): obstacle is Obstacle & { readonly kind: 'door' } {
  return obstacle?.kind === 'door'
}

export function isDoorOpen(obstacle: Obstacle): boolean {
  return obstacle.kind === 'door' && obstacle.state === 'open'
}

function resolveDoorObstacle(
  board: Board,
  connectionOrObstacleId: ConnectionId | ObstacleId,
): Obstacle | undefined {
  const directObstacle = findObstacle(board, connectionOrObstacleId)
  if (directObstacle) return directObstacle

  const connection = findConnection(board, connectionOrObstacleId)
  if (!connection) return undefined
  return findObstacleForConnection(board, connection)
}

export function openDoor(
  board: Board,
  connectionOrObstacleId: ConnectionId | ObstacleId,
): DoorTransitionResult {
  const obstacle = resolveDoorObstacle(board, connectionOrObstacleId)
  if (!obstacle) {
    return {
      ok: false,
      board,
      errorCode: 'DOOR_NOT_FOUND',
      reason: 'Portão não encontrado na passagem informada.',
    }
  }

  if (!isDoorObstacle(obstacle)) {
    return {
      ok: false,
      board,
      obstacleId: obstacle.id,
      connectionId: obstacle.connectionId,
      errorCode: 'NOT_A_DOOR',
      reason: 'O obstáculo informado não é um portão.',
    }
  }

  if (obstacle.state === 'open') {
    return {
      ok: false,
      board,
      obstacleId: obstacle.id,
      connectionId: obstacle.connectionId,
      errorCode: 'DOOR_ALREADY_OPEN',
      reason: 'O portão já está aberto.',
    }
  }

  if (obstacle.state === 'locked') {
    return {
      ok: false,
      board,
      obstacleId: obstacle.id,
      connectionId: obstacle.connectionId,
      errorCode: 'DOOR_LOCKED',
      reason: 'O portão está trancado.',
    }
  }

  const nextBoard: Board = {
    ...board,
    obstacles: board.obstacles.map(item =>
      item.id === obstacle.id
        ? {
            ...item,
            state: 'open',
            blocksMovement: false,
            blocksSight: false,
          }
        : item,
    ),
  }

  return {
    ok: true,
    board: nextBoard,
    obstacleId: obstacle.id,
    connectionId: obstacle.connectionId,
  }
}

export function closeDoor(
  board: Board,
  connectionOrObstacleId: ConnectionId | ObstacleId,
): DoorTransitionResult {
  const obstacle = resolveDoorObstacle(board, connectionOrObstacleId)
  if (!obstacle) {
    return {
      ok: false,
      board,
      errorCode: 'DOOR_NOT_FOUND',
      reason: 'Portão não encontrado na passagem informada.',
    }
  }

  if (!isDoorObstacle(obstacle)) {
    return {
      ok: false,
      board,
      obstacleId: obstacle.id,
      connectionId: obstacle.connectionId,
      errorCode: 'NOT_A_DOOR',
      reason: 'O obstáculo informado não é um portão.',
    }
  }

  if (obstacle.state === 'closed' || obstacle.state === 'locked') {
    return {
      ok: false,
      board,
      obstacleId: obstacle.id,
      connectionId: obstacle.connectionId,
      errorCode: 'DOOR_ALREADY_CLOSED',
      reason: 'O portão já está fechado.',
    }
  }

  const nextBoard: Board = {
    ...board,
    obstacles: board.obstacles.map(item =>
      item.id === obstacle.id
        ? {
            ...item,
            state: 'closed',
            blocksMovement: true,
            blocksSight: true,
          }
        : item,
    ),
  }

  return {
    ok: true,
    board: nextBoard,
    obstacleId: obstacle.id,
    connectionId: obstacle.connectionId,
  }
}
