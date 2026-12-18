import type {
  Board,
  Connection,
  ConnectionId,
  EntityId,
  Obstacle,
  ObstacleId,
  Tile,
  TileId,
  Zone,
  ZoneId,
} from './board.types.ts'
import { assertValidBoard } from './board.validation.ts'

export interface CreateBoardInput {
  readonly id: string
  readonly tiles: readonly Tile[]
  readonly zones: readonly Zone[]
  readonly connections: readonly Connection[]
  readonly obstacles?: readonly Obstacle[]
}

export function createBoard(input: CreateBoardInput): Board {
  const board: Board = structuredClone({
    id: input.id,
    tiles: input.tiles,
    zones: input.zones,
    connections: input.connections,
    obstacles: input.obstacles ?? [],
  })
  assertValidBoard(board)
  return board
}

export function findTile(board: Board, tileId: TileId): Tile | undefined {
  return board.tiles.find(tile => tile.id === tileId)
}

export function findZone(board: Board, zoneId: ZoneId): Zone | undefined {
  return board.zones.find(zone => zone.id === zoneId)
}

export function findConnection(
  board: Board,
  connectionId: ConnectionId,
): Connection | undefined {
  return board.connections.find(connection => connection.id === connectionId)
}

export function findObstacle(
  board: Board,
  obstacleId: ObstacleId,
): Obstacle | undefined {
  return board.obstacles.find(obstacle => obstacle.id === obstacleId)
}

export function findObstacleForConnection(
  board: Board,
  connection: Connection,
): Obstacle | undefined {
  if (!connection.obstacleId) return undefined
  return findObstacle(board, connection.obstacleId)
}

export function getConnectionsForZone(
  board: Board,
  zoneId: ZoneId,
): readonly Connection[] {
  return board.connections.filter(
    connection =>
      connection.from === zoneId ||
      (connection.direction === 'bidirectional' && connection.to === zoneId),
  )
}

export function findConnectionBetween(
  board: Board,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
): Connection | undefined {
  return board.connections.find(
    connection =>
      (connection.from === fromZoneId && connection.to === toZoneId) ||
      (connection.direction === 'bidirectional' &&
        connection.from === toZoneId &&
        connection.to === fromZoneId),
  )
}

export function getEntityZone(
  board: Board,
  entityId: EntityId,
): Zone | undefined {
  return board.zones.find(zone => zone.occupants.includes(entityId))
}

export function placeEntityInZone(
  board: Board,
  entityId: EntityId,
  targetZoneId: ZoneId,
): Board {
  if (!findZone(board, targetZoneId)) {
    throw new Error(`Zona inexistente: ${targetZoneId}`)
  }

  return {
    ...board,
    zones: board.zones.map(zone => {
      const withoutEntity = zone.occupants.filter(id => id !== entityId)
      if (zone.id === targetZoneId) {
        return { ...zone, occupants: [...withoutEntity, entityId] }
      }
      return withoutEntity.length === zone.occupants.length
        ? zone
        : { ...zone, occupants: withoutEntity }
    }),
  }
}

export function removeEntityFromBoard(
  board: Board,
  entityId: EntityId,
): Board {
  return {
    ...board,
    zones: board.zones.map(zone => {
      if (!zone.occupants.includes(entityId)) return zone
      return {
        ...zone,
        occupants: zone.occupants.filter(id => id !== entityId),
      }
    }),
  }
}
