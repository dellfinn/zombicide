/* oxlint-disable max-lines, max-lines-per-function -- Validação, construção e desserialização de grafos de navegação */
import { NAVIGATION_ERROR_CODES, NavigationError } from "./errors.ts";
import type { NavigationIssue } from "./errors.ts";
import type {
  Connection,
  ConnectionId,
  ConnectionInput,
  Door,
  DoorId,
  GraphInput,
  GraphValidationResult,
  NavigationGraph,
  TileId,
  Zone,
  ZoneId,
} from "./types.ts";

export function compareIds(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isGraphInput(value: GraphInput | NavigationGraph): value is GraphInput {
  return Array.isArray(value.zones);
}

function normalizeToArrays(input: GraphInput | NavigationGraph): {
  zones: readonly Zone[];
  connections: readonly ConnectionInput[];
  doors: readonly Door[];
} {
  if (isGraphInput(input)) {
    return {
      zones: input.zones,
      connections: input.connections,
      doors: input.doors ?? [],
    };
  }
  return {
    zones: Object.values(input.zones),
    connections: Object.values(input.connections),
    doors: Object.values(input.doors),
  };
}

function cloneJson<T>(value: T): T {
  return structuredClone(value);
}

function normalizeConnection(conn: ConnectionInput): Connection {
  const normalized: Connection = {
    id: conn.id,
    from: conn.from,
    to: conn.to,
    kind: conn.kind,
    passage: conn.passage,
    visibility: conn.visibility,
    bidirectional: conn.bidirectional ?? true,
    cost: conn.cost ?? 1,
    ...(conn.doorId !== undefined ? { doorId: conn.doorId } : {}),
    ...(conn.direction !== undefined ? { direction: conn.direction } : {}),
    ...(conn.metadata !== undefined ? { metadata: cloneJson(conn.metadata) } : {}),
  };
  return normalized;
}

export function validateGraph(input: GraphInput | NavigationGraph): GraphValidationResult {
  const { zones, connections, doors } = normalizeToArrays(input);
  const issues: NavigationIssue[] = [];

  const zoneMap = new Map<ZoneId, Zone>();
  for (const zone of zones) {
    if (!zone.id || zone.id.trim().length === 0) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
        message: "Zona possui identificador vazio.",
      });
      continue;
    }
    if (zoneMap.has(zone.id)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.DUPLICATE_ID,
        message: `Identificador de zona duplicado: "${zone.id}".`,
        path: `zones.${zone.id}`,
      });
      continue;
    }
    zoneMap.set(zone.id, zone);
  }

  const doorMap = new Map<DoorId, Door>();
  for (const door of doors) {
    if (!door.id || door.id.trim().length === 0) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_DOOR,
        message: "Porta possui identificador vazio.",
      });
      continue;
    }
    if (doorMap.has(door.id)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.DUPLICATE_ID,
        message: `Identificador de porta duplicado: "${door.id}".`,
        path: `doors.${door.id}`,
      });
      continue;
    }
    doorMap.set(door.id, door);

    const [z1, z2] = door.zones;
    if (!zoneMap.has(z1)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
        message: `Porta "${door.id}" referencia zona inexistente "${z1}".`,
        path: `doors.${door.id}.zones[0]`,
      });
    }
    if (!zoneMap.has(z2)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
        message: `Porta "${door.id}" referencia zona inexistente "${z2}".`,
        path: `doors.${door.id}.zones[1]`,
      });
    }
    if (z1 === z2) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_DOOR,
        message: `Porta "${door.id}" não pode conectar a mesma zona "${z1}" a si mesma.`,
        path: `doors.${door.id}.zones`,
      });
    }
  }

  const connectionIds = new Set<ConnectionId>();
  const directedEdges = new Set<string>();
  const referencedDoorIds = new Set<DoorId>();

  for (const rawConn of connections) {
    const conn = normalizeConnection(rawConn);
    if (!conn.id || conn.id.trim().length === 0) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_CONNECTION,
        message: "Conexão possui identificador vazio.",
      });
      continue;
    }
    if (connectionIds.has(conn.id)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.DUPLICATE_ID,
        message: `Identificador de conexão duplicado: "${conn.id}".`,
        path: `connections.${conn.id}`,
      });
      continue;
    }
    connectionIds.add(conn.id);

    if (!zoneMap.has(conn.from)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
        message: `Conexão "${conn.id}" referencia zona de origem inexistente "${conn.from}".`,
        path: `connections.${conn.id}.from`,
      });
    }
    if (!zoneMap.has(conn.to)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_ZONE,
        message: `Conexão "${conn.id}" referencia zona de destino inexistente "${conn.to}".`,
        path: `connections.${conn.id}.to`,
      });
    }
    if (conn.from === conn.to) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_CONNECTION,
        message: `Conexão "${conn.id}" não pode ligar a zona "${conn.from}" a ela mesma.`,
        path: `connections.${conn.id}`,
      });
    }
    if (!Number.isFinite(conn.cost) || conn.cost < 0) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INVALID_CONNECTION,
        message: `Conexão "${conn.id}" possui custo inválido: ${String(conn.cost)}.`,
        path: `connections.${conn.id}.cost`,
      });
    }

    const forwardKey = `${conn.from}->${conn.to}`;
    const reverseKey = `${conn.to}->${conn.from}`;
    if (directedEdges.has(forwardKey) || (conn.bidirectional && directedEdges.has(reverseKey))) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
        message: `Conexão duplicada ou conflitante entre "${conn.from}" e "${conn.to}" (${conn.id}).`,
        path: `connections.${conn.id}`,
      });
    } else {
      directedEdges.add(forwardKey);
      if (conn.bidirectional) {
        directedEdges.add(reverseKey);
      }
    }

    if (conn.kind === "wall" && conn.passage !== "blocked") {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
        message: `Conexão de parede "${conn.id}" deve possuir passagem bloqueada.`,
        path: `connections.${conn.id}.passage`,
      });
    }

    if (conn.doorId !== undefined) {
      referencedDoorIds.add(conn.doorId);
      const door = doorMap.get(conn.doorId);
      if (!door) {
        issues.push({
          code: NAVIGATION_ERROR_CODES.INVALID_DOOR,
          message: `Conexão "${conn.id}" referencia porta inexistente "${conn.doorId}".`,
          path: `connections.${conn.id}.doorId`,
        });
      } else {
        const matchesZones =
          (door.zones[0] === conn.from && door.zones[1] === conn.to) ||
          (door.zones[0] === conn.to && door.zones[1] === conn.from);
        if (!matchesZones) {
          issues.push({
            code: NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
            message: `Porta "${door.id}" não corresponde às zonas da conexão "${conn.id}".`,
            path: `connections.${conn.id}.doorId`,
          });
        }

        const expectedPassage = door.state === "open" ? "open" : "blocked";
        if (conn.passage !== expectedPassage) {
          issues.push({
            code: NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
            message: `Estado de passagem da conexão "${conn.id}" (${conn.passage}) diverge do estado da porta "${door.id}" (${door.state}).`,
            path: `connections.${conn.id}.passage`,
          });
        }
      }
    }
  }

  for (const doorId of doorMap.keys()) {
    if (!referencedDoorIds.has(doorId)) {
      issues.push({
        code: NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
        message: `Porta "${doorId}" não está associada a nenhuma conexão do grafo.`,
        path: `doors.${doorId}`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

export function createGraph(input: GraphInput): NavigationGraph {
  const validation = validateGraph(input);
  if (!validation.valid) {
    const first = validation.issues[0];
    throw new NavigationError(
      first?.code ?? NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
      first?.message ?? "Grafo de navegação inválido.",
      validation.issues,
    );
  }

  const zones: Record<ZoneId, Zone> = {};
  const sortedZones = [...input.zones];
  Array.prototype.sort.call(sortedZones, (a: Zone, b: Zone) => compareIds(a.id, b.id));
  for (const zone of sortedZones) {
    zones[zone.id] = cloneJson(zone);
  }

  const connections: Record<ConnectionId, Connection> = {};
  const sortedConnections = [...input.connections];
  Array.prototype.sort.call(sortedConnections, (a: ConnectionInput, b: ConnectionInput) =>
    compareIds(a.id, b.id),
  );
  for (const rawConn of sortedConnections) {
    connections[rawConn.id] = normalizeConnection(rawConn);
  }

  const doors: Record<DoorId, Door> = {};
  const sortedDoors = [...(input.doors ?? [])];
  Array.prototype.sort.call(sortedDoors, (a: Door, b: Door) => compareIds(a.id, b.id));
  for (const door of sortedDoors) {
    doors[door.id] = cloneJson(door);
  }

  return { zones, connections, doors };
}

export function getZone(graph: NavigationGraph, zoneId: ZoneId): Zone | undefined {
  return graph.zones[zoneId];
}

export function getZonesByTile(graph: NavigationGraph, tileId: TileId): readonly Zone[] {
  const result = Object.values(graph.zones).filter((zone) => zone.tileId === tileId);
  Array.prototype.sort.call(result, (a: Zone, b: Zone) => compareIds(a.id, b.id));
  return result;
}

export function getDoor(graph: NavigationGraph, doorId: DoorId): Door | undefined {
  return graph.doors[doorId];
}

export function serializeGraph(graph: NavigationGraph): string {
  return JSON.stringify(graph);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertGraphInput(value: unknown): asserts value is GraphInput {
  if (!isRecord(value) || !Array.isArray(value.zones) || !Array.isArray(value.connections)) {
    throw new NavigationError(
      NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
      "Estrutura JSON de grafo inválida: esperado zones e connections.",
    );
  }
}

export function deserializeGraph(json: string): NavigationGraph {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    const message = error instanceof Error ? error.message : "JSON inválido.";
    throw new NavigationError(
      NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
      `Falha ao desserializar grafo: ${message}`,
    );
  }

  if (!isRecord(parsed) || !isRecord(parsed.zones) || !isRecord(parsed.connections)) {
    throw new NavigationError(
      NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH,
      "Estrutura JSON de grafo inválida: esperado zones e connections.",
    );
  }

  const doorsRecord = isRecord(parsed.doors) ? parsed.doors : {};
  const candidate: unknown = {
    zones: Object.values(parsed.zones),
    connections: Object.values(parsed.connections),
    doors: Object.values(doorsRecord),
  };
  assertGraphInput(candidate);

  return createGraph(candidate);
}
