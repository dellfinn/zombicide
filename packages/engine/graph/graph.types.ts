import type { ConnectionId, ZoneId } from '../board/board.types.ts'

export type TraversalMode = 'movement' | 'sight' | 'all'

export interface GraphTraversalOptions {
  readonly mode?: TraversalMode
  readonly includeBlocked?: boolean
}

export interface AdjacencyEdge {
  readonly from: ZoneId
  readonly to: ZoneId
  readonly connectionId: ConnectionId
  readonly blocked: boolean
}

export type AdjacencyList = Readonly<Record<ZoneId, readonly AdjacencyEdge[]>>

export interface PathResult {
  readonly reachable: boolean
  readonly path: readonly ZoneId[]
  readonly distance: number
}

export interface ReachableZone {
  readonly zoneId: ZoneId
  readonly distance: number
  readonly path: readonly ZoneId[]
}
