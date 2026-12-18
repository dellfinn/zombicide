import type { Board, ZoneId } from '../board/board.types.ts'
import { blocksMovement, blocksSight } from '../obstacles/walls.ts'
import type {
  AdjacencyEdge,
  AdjacencyList,
  GraphTraversalOptions,
} from './graph.types.ts'

function compareIds(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

function isConnectionBlockedForMode(
  board: Board,
  connection: Board['connections'][number],
  mode: NonNullable<GraphTraversalOptions['mode']>,
): boolean {
  if (mode === 'all') return false
  if (mode === 'sight') return blocksSight(board, connection)
  return blocksMovement(board, connection)
}

export function buildAdjacencyList(
  board: Board,
  options: GraphTraversalOptions = {},
): AdjacencyList {
  const mode = options.mode ?? 'movement'
  const includeBlocked = options.includeBlocked ?? false

  const adjacency: Record<ZoneId, AdjacencyEdge[]> = {}
  for (const zone of board.zones) {
    adjacency[zone.id] = []
  }

  for (const connection of board.connections) {
    const blocked = isConnectionBlockedForMode(board, connection, mode)
    if (blocked && !includeBlocked) continue

    if (adjacency[connection.from]) {
      adjacency[connection.from].push({
        from: connection.from,
        to: connection.to,
        connectionId: connection.id,
        blocked,
      })
    }

    if (connection.direction === 'bidirectional' && adjacency[connection.to]) {
      adjacency[connection.to].push({
        from: connection.to,
        to: connection.from,
        connectionId: connection.id,
        blocked,
      })
    }
  }

  for (const zoneId of Object.keys(adjacency)) {
    adjacency[zoneId].sort(
      (left, right) =>
        compareIds(left.to, right.to) ||
        compareIds(left.connectionId, right.connectionId),
    )
  }

  return adjacency
}

export function getAdjacentEdges(
  board: Board,
  zoneId: ZoneId,
  options: GraphTraversalOptions = {},
): readonly AdjacencyEdge[] {
  const adjacency = buildAdjacencyList(board, options)
  return adjacency[zoneId] ?? []
}

export function getAdjacentZoneIds(
  board: Board,
  zoneId: ZoneId,
  options: GraphTraversalOptions = {},
): readonly ZoneId[] {
  const seen = new Set<ZoneId>()
  const result: ZoneId[] = []

  for (const edge of getAdjacentEdges(board, zoneId, options)) {
    if (!seen.has(edge.to)) {
      seen.add(edge.to)
      result.push(edge.to)
    }
  }

  return result
}
