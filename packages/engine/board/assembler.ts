/* oxlint-disable max-lines -- Montagem modular de grafo de tabuleiro com conectores e rotação */
import { createGraph } from "../navigation/index.ts";
import type { ConnectionInput, Door, Zone } from "../navigation/types.ts";
import {
  matchingOppositeSlot,
  oppositeCardinal,
  rotateCardinal,
  rotateDirection,
  rotateLocalCoord,
} from "./rotation.ts";
import type {
  AssembledBoardResult,
  AssembledZoneLayout,
  CardinalEdge,
  EdgeMismatch,
  PlacedTile,
  TileDefinition,
  TileEdgeConnector,
} from "./types.ts";

interface ResolvedConnector {
  readonly tileInstanceId: string;
  readonly zoneId: string;
  readonly edge: CardinalEdge;
  readonly slot: number;
  readonly gridSize: number;
  readonly connector: TileEdgeConnector;
}

const makeZoneId = (tileInstanceId: string, localZoneId: string): string =>
  `${tileInstanceId}:${localZoneId}`;
const makeDoorId = (tileInstanceId: string, doorLocalId: string): string =>
  `${tileInstanceId}:door:${doorLocalId}`;

const NEIGHBOR_OFFSETS: readonly {
  readonly edge: CardinalEdge;
  readonly dCol: number;
  readonly dRow: number;
}[] = [
  { edge: "east", dCol: 1, dRow: 0 },
  { edge: "south", dCol: 0, dRow: 1 },
];

function validateAndIndexPlacements(
  definitions: Readonly<Record<string, TileDefinition>>,
  placements: readonly PlacedTile[],
): Map<string, PlacedTile> {
  if (placements.length === 0) {
    throw new Error("É necessário informar ao menos uma peça para montar o tabuleiro.");
  }

  const seenInstanceIds = new Set<string>();
  const byGridPos = new Map<string, PlacedTile>();

  for (const placed of placements) {
    if (seenInstanceIds.has(placed.tileInstanceId)) {
      throw new Error(`Instância de peça duplicada: "${placed.tileInstanceId}".`);
    }
    seenInstanceIds.add(placed.tileInstanceId);

    if (!Object.hasOwn(definitions, placed.tileDefId)) {
      throw new Error(`Definição de peça não encontrada: "${placed.tileDefId}".`);
    }
    const def = definitions[placed.tileDefId];
    if (!Number.isInteger(def.gridSize) || def.gridSize < 1) {
      throw new Error(`gridSize inválido na peça "${def.id}": ${def.gridSize}.`);
    }

    const posKey = `${placed.col},${placed.row}`;
    if (byGridPos.has(posKey)) {
      throw new Error(`Colisão de posição no tabuleiro em (${placed.col}, ${placed.row}).`);
    }
    byGridPos.set(posKey, placed);
  }

  return byGridPos;
}

function appendTileZones(
  placed: PlacedTile,
  def: TileDefinition,
  maxGridSize: number,
  zones: Zone[],
  zonesLayout: Record<string, AssembledZoneLayout>,
): void {
  for (const z of def.zones) {
    const zoneId = makeZoneId(placed.tileInstanceId, z.localId);
    const rotated = rotateLocalCoord(z.x, z.y, def.gridSize, placed.rotation);
    zones.push({
      id: zoneId,
      tileId: placed.tileInstanceId,
      category: z.category,
      metadata: { face: def.face, localId: z.localId, rotation: placed.rotation },
    });
    zonesLayout[zoneId] = {
      zoneId,
      tileInstanceId: placed.tileInstanceId,
      tileDefId: def.id,
      face: def.face,
      localId: z.localId,
      globalX: placed.col * maxGridSize + rotated.x,
      globalY: placed.row * maxGridSize + rotated.y,
    };
  }
}

function appendTileConnections(
  placed: PlacedTile,
  def: TileDefinition,
  connections: ConnectionInput[],
  doors: Door[],
): ResolvedConnector[] {
  const seenDoors = new Set<string>();
  for (const c of def.connections) {
    const from = makeZoneId(placed.tileInstanceId, c.fromLocalZoneId);
    const to = makeZoneId(placed.tileInstanceId, c.toLocalZoneId);
    const hasDoor = c.doorLocalId !== undefined && c.doorLocalId !== "";
    const doorId = hasDoor ? makeDoorId(placed.tileInstanceId, c.doorLocalId) : undefined;

    if (doorId !== undefined && !seenDoors.has(doorId)) {
      seenDoors.add(doorId);
      doors.push({
        id: doorId,
        state: c.doorInitialState ?? (c.passage === "open" ? "open" : "closed"),
        zones: [from, to],
      });
    }

    connections.push({
      id: `${placed.tileInstanceId}:conn:${c.localId}`,
      from,
      to,
      kind: c.kind,
      passage: c.passage,
      visibility: c.visibility,
      bidirectional: true,
      ...(doorId !== undefined ? { doorId } : {}),
      ...(c.cost !== undefined ? { cost: c.cost } : {}),
      ...(c.direction !== undefined
        ? { direction: rotateDirection(c.direction, placed.rotation) }
        : {}),
    });
  }

  return def.edgeConnectors.map((ec) => ({
    tileInstanceId: placed.tileInstanceId,
    zoneId: makeZoneId(placed.tileInstanceId, ec.localZoneId),
    edge: rotateCardinal(ec.edge, placed.rotation),
    slot: ec.slot,
    gridSize: def.gridSize,
    connector: ec,
  }));
}

function createCrossConnection(
  placed: PlacedTile,
  neighbor: PlacedTile,
  edge: CardinalEdge,
  a: ResolvedConnector,
  match: ResolvedConnector,
): ConnectionInput {
  const passage: "open" | "blocked" =
    a.connector.passage === "open" && match.connector.passage === "open" ? "open" : "blocked";
  const visibility: "clear" | "blocked" =
    a.connector.visibility === "clear" && match.connector.visibility === "clear"
      ? "clear"
      : "blocked";
  const kind =
    passage === "blocked" && a.connector.kind !== match.connector.kind ? "wall" : a.connector.kind;

  return {
    id: `cross:${placed.tileInstanceId}:${neighbor.tileInstanceId}:${edge}:${a.slot}`,
    from: a.zoneId,
    to: match.zoneId,
    kind,
    passage,
    visibility,
    bidirectional: true,
    cost: Math.max(a.connector.cost ?? 1, match.connector.cost ?? 1),
    direction: edge,
  };
}

function createMismatch(
  tileA: string,
  tileB: string,
  edgeA: CardinalEdge,
  slotA: number,
): EdgeMismatch {
  return {
    tileA,
    tileB,
    edgeA,
    slotA,
    reason: `Conector aberto na borda ${edgeA} (slot ${slotA}) não encontrou par oposto em "${tileB}".`,
  };
}

function connectEdgePair(
  placed: PlacedTile,
  neighbor: PlacedTile,
  edge: CardinalEdge,
  myEdgeConnectors: readonly ResolvedConnector[],
  neighborConnectors: readonly ResolvedConnector[],
  connections: ConnectionInput[],
  mismatches: EdgeMismatch[],
): number {
  const neighborEdge = oppositeCardinal(edge);
  const matchedNeighborKeys = new Set<string>();
  let added = 0;

  for (const a of myEdgeConnectors) {
    const expectedSlot = matchingOppositeSlot(a.slot, a.gridSize);
    const match = neighborConnectors.find(
      (b) => b.slot === expectedSlot && b.gridSize === a.gridSize,
    );
    if (!match) {
      if (a.connector.passage === "open") {
        mismatches.push(
          createMismatch(placed.tileInstanceId, neighbor.tileInstanceId, edge, a.slot),
        );
      }
      continue;
    }
    matchedNeighborKeys.add(`${match.edge}:${match.slot}`);
    connections.push(createCrossConnection(placed, neighbor, edge, a, match));
    added++;
  }

  for (const b of neighborConnectors) {
    if (!matchedNeighborKeys.has(`${b.edge}:${b.slot}`) && b.connector.passage === "open") {
      mismatches.push(
        createMismatch(neighbor.tileInstanceId, placed.tileInstanceId, neighborEdge, b.slot),
      );
    }
  }
  return added;
}

function connectAllAdjacentTiles(
  placements: readonly PlacedTile[],
  byGridPos: ReadonlyMap<string, PlacedTile>,
  connectorsByTile: ReadonlyMap<string, ResolvedConnector[]>,
  connections: ConnectionInput[],
): { readonly crossTileConnectionsCount: number; readonly mismatches: EdgeMismatch[] } {
  const mismatches: EdgeMismatch[] = [];
  let crossTileConnectionsCount = 0;

  for (const placed of placements) {
    const mine = connectorsByTile.get(placed.tileInstanceId) ?? [];
    for (const { edge, dCol, dRow } of NEIGHBOR_OFFSETS) {
      const neighbor = byGridPos.get(`${placed.col + dCol},${placed.row + dRow}`);
      if (!neighbor) continue;

      const neighborEdge = oppositeCardinal(edge);
      const myEdgeConnectors = mine.filter((c) => c.edge === edge);
      const neighborConnectors = (connectorsByTile.get(neighbor.tileInstanceId) ?? []).filter(
        (c) => c.edge === neighborEdge,
      );
      crossTileConnectionsCount += connectEdgePair(
        placed,
        neighbor,
        edge,
        myEdgeConnectors,
        neighborConnectors,
        connections,
        mismatches,
      );
    }
  }

  return { crossTileConnectionsCount, mismatches };
}

/**
 * Monta um `NavigationGraph` completo a partir de peças modulares rotacionadas.
 * - Transforma zonas, direções, portas, paredes e conectores de borda pela rotação da peça.
 * - Liga apenas conectores opostos coincidentes entre peças adjacentes.
 * - Registra incompatibilidades em `mismatches` quando um conector aberto encontra parede/ausência de par.
 */
export function assembleBoardGraph(
  definitions: Readonly<Record<string, TileDefinition>>,
  placements: readonly PlacedTile[],
): AssembledBoardResult {
  const byGridPos = validateAndIndexPlacements(definitions, placements);

  const zones: Zone[] = [];
  const connections: ConnectionInput[] = [];
  const doors: Door[] = [];
  const zonesLayout: Record<string, AssembledZoneLayout> = {};
  const connectorsByTile = new Map<string, ResolvedConnector[]>();
  const maxGridSize = Math.max(...placements.map((p) => definitions[p.tileDefId].gridSize));

  for (const placed of placements) {
    const def = definitions[placed.tileDefId];
    appendTileZones(placed, def, maxGridSize, zones, zonesLayout);
    connectorsByTile.set(
      placed.tileInstanceId,
      appendTileConnections(placed, def, connections, doors),
    );
  }

  const { crossTileConnectionsCount, mismatches } = connectAllAdjacentTiles(
    placements,
    byGridPos,
    connectorsByTile,
    connections,
  );

  return {
    graph: createGraph({ zones, connections, doors }),
    zonesLayout,
    crossTileConnectionsCount,
    mismatches,
  };
}
