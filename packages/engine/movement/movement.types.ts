import type {
  Board,
  ConnectionId,
  EntityId,
  ObstacleId,
  ZoneId,
} from '../board/board.types.ts'

export type MovementErrorCode =
  | 'ENTITY_NOT_FOUND'
  | 'TARGET_ZONE_NOT_FOUND'
  | 'SAME_ZONE'
  | 'NOT_ADJACENT'
  | 'PASSAGE_BLOCKED'
  | 'DOOR_CLOSED'
  | 'DOOR_LOCKED'
  | 'WALL_BLOCKING'
  | 'NO_DOOR_FOUND'
  | 'DOOR_ALREADY_OPEN'

export interface MoveValidationResult {
  readonly allowed: boolean
  readonly fromZoneId?: ZoneId
  readonly toZoneId: ZoneId
  readonly connectionId?: ConnectionId
  readonly errorCode?: MovementErrorCode
  readonly reason?: string
}

export interface MoveResult {
  readonly ok: boolean
  readonly board: Board
  readonly entityId: EntityId
  readonly fromZoneId?: ZoneId
  readonly toZoneId: ZoneId
  readonly connectionId?: ConnectionId
  readonly errorCode?: MovementErrorCode
  readonly reason?: string
}

export interface OpenDoorValidationResult {
  readonly allowed: boolean
  readonly fromZoneId?: ZoneId
  readonly targetZoneId?: ZoneId
  readonly connectionId?: ConnectionId
  readonly obstacleId?: ObstacleId
  readonly errorCode?: MovementErrorCode
  readonly reason?: string
}

export interface OpenDoorResult {
  readonly ok: boolean
  readonly board: Board
  readonly entityId: EntityId
  readonly connectionId?: ConnectionId
  readonly obstacleId?: ObstacleId
  readonly errorCode?: MovementErrorCode
  readonly reason?: string
}
