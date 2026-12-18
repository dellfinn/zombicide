import type {
  Board,
  Connection,
  ConnectionEffectiveState,
  Obstacle,
} from '../board/board.types.ts'
import { findObstacleForConnection } from '../board/board.factory.ts'

export function isWallObstacle(obstacle: Obstacle | undefined): boolean {
  return obstacle?.kind === 'wall'
}

export function getConnectionEffectiveState(
  board: Board,
  connection: Connection,
): ConnectionEffectiveState {
  if (connection.kind === 'wall' || connection.kind === 'blocked') {
    return 'blocked'
  }

  const obstacle = findObstacleForConnection(board, connection)
  if (!obstacle) {
    return 'open'
  }

  if (obstacle.kind === 'wall' || obstacle.kind === 'blocked_passage') {
    return obstacle.state === 'destroyed' ? 'open' : 'blocked'
  }

  if (obstacle.kind === 'barricade') {
    return obstacle.state === 'destroyed' || obstacle.state === 'open'
      ? 'open'
      : 'blocked'
  }

  if (obstacle.state === 'open' || obstacle.state === 'destroyed') {
    return 'open'
  }
  if (obstacle.state === 'locked') {
    return 'locked'
  }
  return 'closed'
}

export function blocksMovement(board: Board, connection: Connection): boolean {
  if (connection.kind === 'wall' || connection.kind === 'blocked') {
    return true
  }

  const obstacle = findObstacleForConnection(board, connection)
  if (!obstacle) {
    return false
  }

  return obstacle.blocksMovement
}

export function blocksSight(board: Board, connection: Connection): boolean {
  if (connection.kind === 'wall') {
    return true
  }

  const obstacle = findObstacleForConnection(board, connection)
  if (!obstacle) {
    return false
  }

  return obstacle.blocksSight
}
