export type BoardId = string
export type TileId = string
export type ZoneId = string
export type ConnectionId = string
export type ObstacleId = string
export type EntityId = string

export type TileRotation = 0 | 90 | 180 | 270
export type TileEdge = 'north' | 'east' | 'south' | 'west'

export interface Coordinates {
  readonly x: number
  readonly y: number
}

export interface TileConnector {
  readonly id: string
  readonly edge: TileEdge
  readonly zoneId: ZoneId
}

export interface Tile {
  readonly id: TileId
  readonly face: string
  readonly rotation: TileRotation
  readonly coordinates: Coordinates
  readonly zoneIds: readonly ZoneId[]
  readonly connectors: readonly TileConnector[]
}

export type ZoneType = 'street' | 'building' | 'vault' | 'spawn' | 'exit'

export interface ZoneMetadata {
  readonly label?: string
  readonly lit?: boolean
  readonly tags?: readonly string[]
}

export interface Zone {
  readonly id: ZoneId
  readonly type: ZoneType
  readonly tileId: TileId
  readonly occupants: readonly EntityId[]
  readonly metadata?: ZoneMetadata
}

export type ConnectionKind = 'open' | 'door' | 'wall' | 'blocked'
export type ConnectionDirection = 'bidirectional' | 'one_way'
export type ConnectionEffectiveState = 'open' | 'closed' | 'locked' | 'blocked'

export interface Connection {
  readonly id: ConnectionId
  readonly from: ZoneId
  readonly to: ZoneId
  readonly kind: ConnectionKind
  readonly direction: ConnectionDirection
  readonly obstacleId?: ObstacleId
}

export type ObstacleKind = 'door' | 'wall' | 'blocked_passage' | 'barricade'
export type ObstacleState = 'open' | 'closed' | 'locked' | 'intact' | 'destroyed'

export interface Obstacle {
  readonly id: ObstacleId
  readonly kind: ObstacleKind
  readonly connectionId: ConnectionId
  readonly state: ObstacleState
  readonly blocksMovement: boolean
  readonly blocksSight: boolean
  readonly metadata?: Readonly<Record<string, string | number | boolean>>
}

export interface Board {
  readonly id: BoardId
  readonly tiles: readonly Tile[]
  readonly zones: readonly Zone[]
  readonly connections: readonly Connection[]
  readonly obstacles: readonly Obstacle[]
}
