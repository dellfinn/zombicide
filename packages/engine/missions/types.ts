import type { NavigationGraph, ZoneId } from '../navigation/types.ts'

export type MissionStatus = 'in_progress' | 'victory' | 'defeat'

export type MissionObjective =
  | {
      readonly kind: 'beacon_and_exit'
      readonly beaconZoneId: ZoneId
      readonly exitZoneId: ZoneId
    }
  | {
      readonly kind: 'escort_cart'
      readonly originZoneId: ZoneId
      readonly destinationZoneId: ZoneId
    }
  | {
      readonly kind: 'hold_beacons'
      readonly beaconZoneIds: readonly [ZoneId, ZoneId]
      readonly requiredRounds: number
    }

export interface MissionDefinition {
  readonly id: string
  readonly level: 1 | 2 | 3
  readonly name: string
  readonly description: string
  readonly experimental: boolean
  readonly graph: NavigationGraph
  readonly startZoneId: ZoneId
  readonly initialLitZones: readonly ZoneId[]
  readonly initialResources: Readonly<Record<string, number>>
  readonly objective: MissionObjective
}

export interface MissionSurvivor {
  readonly id: string
  readonly zoneId: ZoneId
  readonly alive: boolean
}

export interface MissionState {
  readonly missionId: string
  readonly status: MissionStatus
  readonly round: number
  readonly litZones: readonly ZoneId[]
  readonly activeBeaconZones: readonly ZoneId[]
  readonly beaconHoldRounds: number
  readonly cartZoneId?: ZoneId
  readonly survivors: Readonly<Record<string, MissionSurvivor>>
  readonly pressureLevel: number
  readonly outcomeReason?: string
}

export interface MissionValidationResult {
  readonly valid: boolean
  readonly issues: readonly string[]
}

export type MissionCommand =
  | { readonly type: 'LIGHT_BEACON'; readonly survivorId: string; readonly zoneId: ZoneId }
  | { readonly type: 'EXTINGUISH_LIGHT'; readonly zoneId: ZoneId }
  | { readonly type: 'MOVE_SURVIVOR'; readonly survivorId: string; readonly toZoneId: ZoneId }
  | { readonly type: 'MOVE_CART'; readonly survivorId: string; readonly toZoneId: ZoneId }
  | { readonly type: 'END_ROUND' }

export type MissionEvent =
  | { readonly type: 'BEACON_LIT'; readonly zoneId: ZoneId; readonly survivorId: string }
  | { readonly type: 'LIGHT_EXTINGUISHED'; readonly zoneId: ZoneId; readonly pressureLevel: number }
  | { readonly type: 'CART_MOVED'; readonly fromZoneId: ZoneId; readonly toZoneId: ZoneId; readonly survivorId: string }
  | { readonly type: 'ROUND_FINISHED'; readonly round: number; readonly beaconHoldRounds: number }
  | { readonly type: 'MISSION_COMPLETED'; readonly missionId: string; readonly reason: string }
  | { readonly type: 'GAME_OVER'; readonly missionId: string; readonly reason: string }

export interface MissionCommandResult {
  readonly ok: boolean
  readonly state: MissionState
  readonly errorCode?:
    | 'MISSION_ALREADY_ENDED'
    | 'INVALID_SURVIVOR'
    | 'INVALID_ZONE'
    | 'NOT_AT_TARGET_ZONE'
    | 'NO_OPEN_PATH'
    | 'CART_NOT_CONFIGURED'
  readonly errorMessage?: string
  readonly events: readonly MissionEvent[]
}
