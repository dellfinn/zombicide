import type { Board, ZoneId } from '../board/board.types.ts'
import { findZone } from '../board/board.factory.ts'
import { buildAdjacencyList } from './adjacency.ts'
import type {
  GraphTraversalOptions,
  PathResult,
  ReachableZone,
} from './graph.types.ts'

function compareIds(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

export function findShortestPath(
  board: Board,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: GraphTraversalOptions = {},
): PathResult {
  if (!findZone(board, fromZoneId) || !findZone(board, toZoneId)) {
    return { reachable: false, path: [], distance: -1 }
  }

  if (fromZoneId === toZoneId) {
    return { reachable: true, path: [fromZoneId], distance: 0 }
  }

  const adjacency = buildAdjacencyList(board, {
    ...options,
    includeBlocked: options.includeBlocked ?? false,
  })

  const visited = new Set<ZoneId>([fromZoneId])
  const parent = new Map<ZoneId, ZoneId>()
  const queue: ZoneId[] = [fromZoneId]

  while (queue.length > 0) {
    const current = queue.shift()!
    const edges = adjacency[current] ?? []

    for (const edge of edges) {
      if (visited.has(edge.to)) continue
      visited.add(edge.to)
      parent.set(edge.to, current)

      if (edge.to === toZoneId) {
        const path: ZoneId[] = [toZoneId]
        let cursor: ZoneId | undefined = current
        while (cursor !== undefined) {
          path.push(cursor)
          cursor = parent.get(cursor)
        }
        path.reverse()
        return {
          reachable: true,
          path,
          distance: path.length - 1,
        }
      }

      queue.push(edge.to)
    }
  }

  return { reachable: false, path: [], distance: -1 }
}

export function findReachableZones(
  board: Board,
  fromZoneId: ZoneId,
  maxSteps: number,
  options: GraphTraversalOptions = {},
): readonly ReachableZone[] {
  if (!findZone(board, fromZoneId) || maxSteps < 0) {
    return []
  }

  const adjacency = buildAdjacencyList(board, {
    ...options,
    includeBlocked: options.includeBlocked ?? false,
  })

  const visited = new Set<ZoneId>([fromZoneId])
  const results: ReachableZone[] = []
  const queue: Array<{ zoneId: ZoneId; distance: number; path: readonly ZoneId[] }> = [
    { zoneId: fromZoneId, distance: 0, path: [fromZoneId] },
  ]

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current.distance > 0) {
      results.push({
        zoneId: current.zoneId,
        distance: current.distance,
        path: current.path,
      })
    }

    if (current.distance >= maxSteps) continue

    for (const edge of adjacency[current.zoneId] ?? []) {
      if (visited.has(edge.to)) continue
      visited.add(edge.to)
      queue.push({
        zoneId: edge.to,
        distance: current.distance + 1,
        path: [...current.path, edge.to],
      })
    }
  }

  results.sort(
    (left, right) =>
      left.distance - right.distance || compareIds(left.zoneId, right.zoneId),
  )

  return results
}
