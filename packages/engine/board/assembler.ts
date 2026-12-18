import { createGraph } from '../navigation/index.ts'
import type { ConnectionInput, Door, Zone } from '../navigation/types.ts'
import {
  matchingOppositeSlot,
  oppositeCardinal,
  rotateCardinal,
  rotateDirection,
  rotateLocalCoord,
} from './rotation.ts'
import type {
  AssembledBoardResult,
  AssembledZoneLayout,
  CardinalEdge,
  EdgeMismatch,
  PlacedTile,
  TileDefinition,
  TileEdgeConnector,
} from './types.ts'

interface ResolvedConnector {
  readonly tileInstanceId: string
  readonly zoneId: string
  readonly edge: CardinalEdge
  readonly slot: number
  readonly gridSize: number
  readonly connector: TileEdgeConnector
}

function makeZoneId(tileInstanceId: string, localZoneId: string): string {
  return `${tileInstanceId}:${localZoneId}`
}

function makeDoorId(tileInstanceId: string, doorLocalId: string): string {
  return `${tileInstanceId}:door:${doorLocalId}`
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
  if (placements.length === 0) {
    throw new Error('É necessário informar ao menos uma peça para montar o tabuleiro.')
  }

  const seenInstanceIds = new Set<string>()
  const byGridPos = new Map<string, PlacedTile>()

  for (const placed of placements) {
    if (seenInstanceIds.has(placed.tileInstanceId)) {
      throw new Error(`Instância de peça duplicada: "${placed.tileInstanceId}".`)
    }
    seenInstanceIds.add(placed.tileInstanceId)

    const def = definitions[placed.tileDefId]
    if (!def) {
      throw new Error(`Definição de peça não encontrada: "${placed.tileDefId}".`)
    }
    if (!Number.isInteger(def.gridSize) || def.gridSize < 1) {
      throw new Error(`gridSize inválido na peça "${def.id}": ${def.gridSize}.`)
    }

    const posKey = `${placed.col},${placed.row}`
    if (byGridPos.has(posKey)) {
      throw new Error(`Colisão de posição no tabuleiro em (${placed.col}, ${placed.row}).`)
    }
    byGridPos.set(posKey, placed)
  }

  const zones: Zone[] = []
  const connections: ConnectionInput[] = []
  const doors: Door[] = []
  const zonesLayout: Record<string, AssembledZoneLayout> = {}
  const connectorsByTile = new Map<string, ResolvedConnector[]>()

  const maxGridSize = Math.max(
    ...placements.map(p => definitions[p.tileDefId].gridSize),
  )

  for (const placed of placements) {
    const def = definitions[placed.tileDefId]

    // 1. Zonas internas transformadas pela rotação
    for (const z of def.zones) {
      const zoneId = makeZoneId(placed.tileInstanceId, z.localId)
      const rotated = rotateLocalCoord(z.x, z.y, def.gridSize, placed.rotation)
      zones.push({
        id: zoneId,
        tileId: placed.tileInstanceId,
        category: z.category,
        metadata: {
          face: def.face,
          localId: z.localId,
          rotation: placed.rotation,
        },
      })
      zonesLayout[zoneId] = {
        zoneId,
        tileInstanceId: placed.tileInstanceId,
        tileDefId: def.id,
        face: def.face,
        localId: z.localId,
        globalX: placed.col * maxGridSize + rotated.x,
        globalY: placed.row * maxGridSize + rotated.y,
      }
    }

    // 2. Conexões e portas internas rotacionadas
    const seenDoors = new Set<string>()
    for (const c of def.connections) {
      const from = makeZoneId(placed.tileInstanceId, c.fromLocalZoneId)
      const to = makeZoneId(placed.tileInstanceId, c.toLocalZoneId)
      const doorId = c.doorLocalId
        ? makeDoorId(placed.tileInstanceId, c.doorLocalId)
        : undefined

      if (doorId && !seenDoors.has(doorId)) {
        seenDoors.add(doorId)
        doors.push({
          id: doorId,
          state: c.doorInitialState ?? (c.passage === 'open' ? 'open' : 'closed'),
          zones: [from, to],
        })
      }

      connections.push({
        id: `${placed.tileInstanceId}:conn:${c.localId}`,
        from,
        to,
        kind: c.kind,
        passage: c.passage,
        visibility: c.visibility,
        bidirectional: true,
        ...(doorId ? { doorId } : {}),
        ...(c.cost !== undefined ? { cost: c.cost } : {}),
        ...(c.direction
          ? { direction: rotateDirection(c.direction, placed.rotation) }
          : {}),
      })
    }

    // 3. Conectores de borda rotacionados
    const resolved: ResolvedConnector[] = def.edgeConnectors.map(ec => ({
      tileInstanceId: placed.tileInstanceId,
      zoneId: makeZoneId(placed.tileInstanceId, ec.localZoneId),
      edge: rotateCardinal(ec.edge, placed.rotation),
      slot: ec.slot,
      gridSize: def.gridSize,
      connector: ec,
    }))
    connectorsByTile.set(placed.tileInstanceId, resolved)
  }

  // 4. Ligar conectores opostos coincidentes entre peças vizinhas (somente east e south para evitar duplicidade)
  const mismatches: EdgeMismatch[] = []
  let crossTileConnectionsCount = 0

  const neighborOffsets: readonly {
    readonly edge: CardinalEdge
    readonly dCol: number
    readonly dRow: number
  }[] = [
    { edge: 'east', dCol: 1, dRow: 0 },
    { edge: 'south', dCol: 0, dRow: 1 },
  ]

  for (const placed of placements) {
    const mine = connectorsByTile.get(placed.tileInstanceId) ?? []
    for (const { edge, dCol, dRow } of neighborOffsets) {
      const neighbor = byGridPos.get(`${placed.col + dCol},${placed.row + dRow}`)
      if (!neighbor) continue

      const neighborEdge = oppositeCardinal(edge)
      const myEdgeConnectors = mine.filter(c => c.edge === edge)
      const neighborConnectors = (
        connectorsByTile.get(neighbor.tileInstanceId) ?? []
      ).filter(c => c.edge === neighborEdge)

      const matchedNeighborKeys = new Set<string>()

      for (const a of myEdgeConnectors) {
        const expectedSlot = matchingOppositeSlot(a.slot, a.gridSize)
        const match = neighborConnectors.find(
          b => b.slot === expectedSlot && b.gridSize === a.gridSize,
        )

        if (!match) {
          if (a.connector.passage === 'open') {
            mismatches.push({
              tileA: placed.tileInstanceId,
              tileB: neighbor.tileInstanceId,
              edgeA: edge,
              slotA: a.slot,
              reason: `Conector aberto na borda ${edge} (slot ${a.slot}) não encontrou par oposto em "${neighbor.tileInstanceId}".`,
            })
          }
          continue
        }

        matchedNeighborKeys.add(`${match.edge}:${match.slot}`)
        const passage: 'open' | 'blocked' =
          a.connector.passage === 'open' && match.connector.passage === 'open'
            ? 'open'
            : 'blocked'
        const visibility: 'clear' | 'blocked' =
          a.connector.visibility === 'clear' && match.connector.visibility === 'clear'
            ? 'clear'
            : 'blocked'
        const kind =
          passage === 'blocked' && a.connector.kind !== match.connector.kind
            ? 'wall'
            : a.connector.kind

        connections.push({
          id: `cross:${placed.tileInstanceId}:${neighbor.tileInstanceId}:${edge}:${a.slot}`,
          from: a.zoneId,
          to: match.zoneId,
          kind,
          passage,
          visibility,
          bidirectional: true,
          cost: Math.max(a.connector.cost ?? 1, match.connector.cost ?? 1),
          direction: edge,
        })
        crossTileConnectionsCount++
      }

      // Verifica se sobrou conector aberto no vizinho sem par em `placed`
      for (const b of neighborConnectors) {
        if (
          !matchedNeighborKeys.has(`${b.edge}:${b.slot}`) &&
          b.connector.passage === 'open'
        ) {
          mismatches.push({
            tileA: neighbor.tileInstanceId,
            tileB: placed.tileInstanceId,
            edgeA: neighborEdge,
            slotA: b.slot,
            reason: `Conector aberto na borda ${neighborEdge} (slot ${b.slot}) não encontrou par oposto em "${placed.tileInstanceId}".`,
          })
        }
      }
    }
  }

  const graph = createGraph({ zones, connections, doors })

  return {
    graph,
    zonesLayout,
    crossTileConnectionsCount,
    mismatches,
  }
}
