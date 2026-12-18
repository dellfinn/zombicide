import { getNeighbors } from './connections.ts'
import { getZone } from './graph.ts'
import type {
  Connection,
  Direction,
  LineOfSightOptions,
  LineOfSightResult,
  NavigationGraph,
  ZoneId,
} from './types.ts'

function isSightClear(
  connection: Connection,
  graph: NavigationGraph,
  options: LineOfSightOptions,
): boolean {
  if (options.canSeeThroughConnection) {
    return options.canSeeThroughConnection(connection, graph)
  }
  return connection.visibility === 'clear'
}

export function evaluateLineOfSight(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: LineOfSightOptions = {},
): LineOfSightResult {
  if (!getZone(graph, fromZoneId)) {
    return {
      visible: false,
      path: [],
      distance: -1,
      blockedBy: { zoneId: fromZoneId, reason: `Zona de origem "${fromZoneId}" inexistente.` },
    }
  }

  if (!getZone(graph, toZoneId)) {
    return {
      visible: false,
      path: [],
      distance: -1,
      blockedBy: { zoneId: toZoneId, reason: `Zona de destino "${toZoneId}" inexistente.` },
    }
  }

  if (fromZoneId === toZoneId) {
    return {
      visible: true,
      path: [fromZoneId],
      distance: 0,
    }
  }

  const maxRange = options.maxRange ?? Number.POSITIVE_INFINITY
  const requireStraight = options.requireStraightDirection ?? false
  const blockedZones = new Set<ZoneId>(options.blockedZoneIds ?? [])

  interface QueueEntry {
    readonly zoneId: ZoneId
    readonly path: readonly ZoneId[]
    readonly lockedDirection: Direction | null
  }

  const visited = new Set<string>([`${fromZoneId}:*`])
  const queue: QueueEntry[] = [
    { zoneId: fromZoneId, path: [fromZoneId], lockedDirection: null },
  ]

  let lastBlockedConnectionId: string | undefined

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break

    const currentDistance = current.path.length - 1
    if (currentDistance >= maxRange) continue

    const neighbors = getNeighbors(graph, current.zoneId)
    for (const neighbor of neighbors) {
      const nextZoneId = neighbor.zone.id

      if (!isSightClear(neighbor.connection, graph, options)) {
        if (nextZoneId === toZoneId) {
          lastBlockedConnectionId = neighbor.connection.id
        }
        continue
      }

      if (requireStraight) {
        if (neighbor.direction === 'none') continue
        if (
          current.lockedDirection !== null &&
          neighbor.direction !== current.lockedDirection
        ) {
          continue
        }
      }

      const nextPath = [...current.path, nextZoneId]
      if (nextZoneId === toZoneId) {
        return {
          visible: true,
          path: nextPath,
          distance: nextPath.length - 1,
        }
      }

      // Zona intermediária bloqueada impede propagação da visão através dela
      if (blockedZones.has(nextZoneId)) {
        continue
      }

      const nextLockedDirection = requireStraight ? neighbor.direction : null
      const visitKey = `${nextZoneId}:${nextLockedDirection ?? '*'}`
      if (visited.has(visitKey)) continue
      visited.add(visitKey)

      queue.push({
        zoneId: nextZoneId,
        path: nextPath,
        lockedDirection: nextLockedDirection,
      })
    }
  }

  return {
    visible: false,
    path: [],
    distance: -1,
    blockedBy:
      lastBlockedConnectionId !== undefined
        ? {
            connectionId: lastBlockedConnectionId,
            reason: `Linha de visão bloqueada pela conexão "${lastBlockedConnectionId}".`,
          }
        : {
            reason: `Sem linha de visão livre entre "${fromZoneId}" e "${toZoneId}".`,
          },
  }
}

export function hasLineOfSight(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
  options: LineOfSightOptions = {},
): boolean {
  return evaluateLineOfSight(graph, fromZoneId, toZoneId, options).visible
}
