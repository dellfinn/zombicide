import type { NavigationGraph, ZoneId } from '../navigation/types.ts'

export interface EnemyDefinition {
  readonly typeId: string
  readonly name: string
  readonly actionsPerActivation: number
  readonly damage: number
  readonly armor: number
  readonly maxHealth: number
  readonly rewardXp?: number
}

export interface EnemyState {
  readonly id: string
  readonly typeId: string
  readonly zoneId: ZoneId
  readonly health: number
}

export interface SurvivorTarget {
  readonly id: string
  readonly zoneId: ZoneId
  readonly health: number
}

export interface HordeState {
  readonly graph: NavigationGraph
  readonly definitions: Readonly<Record<string, EnemyDefinition>>
  readonly enemies: Readonly<Record<string, EnemyState>>
  readonly survivors: Readonly<Record<string, SurvivorTarget>>
  readonly litZones: readonly ZoneId[]
  readonly noiseByZone?: Readonly<Record<ZoneId, number>>
  readonly spawnZones?: readonly ZoneId[]
}

export type EnemyAction =
  | {
      readonly kind: 'attack_survivor'
      readonly enemyId: string
      readonly targetSurvivorId: string
      readonly zoneId: ZoneId
      readonly damage: number
    }
  | {
      readonly kind: 'extinguish_light'
      readonly enemyId: string
      readonly zoneId: ZoneId
    }
  | {
      readonly kind: 'move'
      readonly enemyId: string
      readonly fromZoneId: ZoneId
      readonly toZoneId: ZoneId
      readonly goalZoneId: ZoneId
    }
  | {
      readonly kind: 'stay'
      readonly enemyId: string
      readonly zoneId: ZoneId
      readonly reason: 'NO_TARGETS' | 'NO_OPEN_PATH'
    }

export interface EnemyDecision {
  readonly enemyId: string
  readonly step: number
  readonly action: EnemyAction
}

export interface HordeActivationResult {
  readonly state: HordeState
  readonly activatedEnemyIds: readonly string[]
  readonly decisions: readonly EnemyDecision[]
}
