import { compareIds } from "./graph.ts";
import type {
  AccessibleZonesOptions,
  Connection,
  Direction,
  NavigationGraph,
  NeighborInfo,
  ZoneId,
} from "./types.ts";

export function invertDirection(direction: Direction | undefined): Direction {
  switch (direction) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "east":
      return "west";
    case "west":
      return "east";
    case "up":
      return "down";
    case "down":
      return "up";
    case "none":
    case undefined:
      return "none";
  }
  return "none";
}

export function getConnection(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  toZoneId: ZoneId,
): Connection | undefined {
  for (const conn of Object.values(graph.connections)) {
    if (conn.from === fromZoneId && conn.to === toZoneId) {
      return conn;
    }
    if (conn.bidirectional && conn.from === toZoneId && conn.to === fromZoneId) {
      return conn;
    }
  }
  return undefined;
}

export function getConnectionsForZone(
  graph: NavigationGraph,
  zoneId: ZoneId,
): readonly Connection[] {
  if (!Object.hasOwn(graph.zones, zoneId)) return [];
  const result = Object.values(graph.connections).filter(
    (conn) => conn.from === zoneId || (conn.bidirectional && conn.to === zoneId),
  );
  Array.prototype.sort.call(result, (a: Connection, b: Connection) => compareIds(a.id, b.id));
  return result;
}

export function getNeighbors(graph: NavigationGraph, zoneId: ZoneId): readonly NeighborInfo[] {
  if (!Object.hasOwn(graph.zones, zoneId)) return [];

  const neighbors: NeighborInfo[] = [];
  for (const conn of Object.values(graph.connections)) {
    if (conn.from === zoneId && Object.hasOwn(graph.zones, conn.to)) {
      neighbors.push({
        zone: graph.zones[conn.to],
        connection: conn,
        direction: conn.direction ?? "none",
      });
    } else if (conn.bidirectional && conn.to === zoneId && Object.hasOwn(graph.zones, conn.from)) {
      neighbors.push({
        zone: graph.zones[conn.from],
        connection: conn,
        direction: invertDirection(conn.direction),
      });
    }
  }

  Array.prototype.sort.call(neighbors, (a: NeighborInfo, b: NeighborInfo) =>
    compareIds(a.zone.id, b.zone.id),
  );
  return neighbors;
}

export function getAccessibleZones(
  graph: NavigationGraph,
  zoneId: ZoneId,
  options: AccessibleZonesOptions = {},
): readonly ZoneId[] {
  const neighbors = getNeighbors(graph, zoneId);
  const accessible: ZoneId[] = [];

  for (const neighbor of neighbors) {
    const { connection, zone } = neighbor;
    if (options.predicate && !options.predicate(connection, zone)) {
      continue;
    }

    if (connection.passage === "open") {
      accessible.push(zone.id);
      continue;
    }

    if (
      options.includeClosedDoors === true &&
      connection.doorId !== undefined &&
      Object.hasOwn(graph.doors, connection.doorId) &&
      graph.doors[connection.doorId].state === "closed"
    ) {
      accessible.push(zone.id);
    }
  }

  Array.prototype.sort.call(accessible, compareIds);
  return accessible;
}
