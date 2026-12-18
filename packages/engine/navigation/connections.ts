import { compareIds } from './graph.ts'
import type {
  AccessibleZonesOptions,
  Connection,
  Direction,
  NavigationGraph,
  NeighborInfo,
  ZoneId,
} from './types.ts'

export function invertDirection(direction: Direction | undefined): Direction {
  switch (direction) {
    case 'north':
      return 'south'
    case 'south':
      return 'north'
    case 'east':
      return 'west'
    case 'west':
      return 'east'
    case 'up':
      return 'down'
    case 'down':
      return 'up'
    default:
      return 'none'
  }
}

export function getConnection(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
): Connection | undefined {
  for (const conn of Object.values(graph.connections)) {
    if (conn.from === fromZoneId && conn.to === toZoneId) {
      return conn
    }
    if (conn.bidirectional && conn.from === toZoneId && conn.to === fromZoneId) {
      return conn
    }
  }
  return undefined
}

export function getConnectionsForZone(
  graph: NavigationGraph,
  zoneId: ZoneId,
): readonly Connection[] {
  if (!graph.zones[zoneId]) return []
  return Object.values(graph.connections)
    .filter(
      conn =>
        conn.from === zoneId || (conn.bidirectional && conn.to === zoneId),
    )
    .sort((a, b) => compareIds(a.id, b.id))
}

export function getNeighbors(
  graph: NavigationGraph,
  zoneId: ZoneId,
): readonly NeighborInfo[] {
  if (!graph.zones[zoneId]) return []

  const neighbors: NeighborInfo[] = []
  for (const conn of Object.values(graph.connections)) {
    if (conn.from === zoneId) {
      const target = graph.zones[conn.to]
      if (target) {
        neighbors.push({
          zone: target,
          connection: conn,
          direction: conn.direction ?? 'none',
        })
      }
    } else if (conn.bidirectional && conn.to === zoneId) {
      const target = graph.zones[conn.from]
      if (target) {
        neighbors.push({
          zone: target,
          connection: conn,
          direction: invertDirection(conn.direction),
        })
      }
    }
  }

  return neighbors.sort((a, b) => compareIds(a.zone.id, b.zone.id))
}

export function getAccessibleZones(
  graph: NavigationGraph,
  zoneId: ZoneId,
  options: AccessibleZonesOptions = {},
): readonly ZoneId[] {
  const neighbors = getNeighbors(graph, zoneId)
  const accessible: ZoneId[] = []

  for (const neighbor of neighbors) {
    const { connection, zone } = neighbor
    if (options.predicate && !options.predicate(connection, zone)) {
      continue
    }

    if (connection.passage === 'open') {
      accessible.push(zone.id)
      continue
    }

    if (options.includeClosedDoors && connection.doorId !== undefined) {
      const door = graph.doors[connection.doorId]
      if (door && door.state === 'closed') {
        accessible.push(zone.id)
      }
    }
  }

  return accessible.sort(compareIds)
}
