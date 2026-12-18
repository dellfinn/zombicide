import type { NavigationGraph, ZoneId } from '../navigation/types.ts'
import type { DiceRollResult } from '../random/dice.ts'
import type { CombatErrorCode } from './errors.ts'

export type AttackKind = 'melee' | 'ranged' | 'magic'

export interface WeaponProfile {
  readonly id: string
  readonly name: string
  readonly kind: AttackKind
  readonly minRange: number
  readonly maxRange: number
  readonly dice: number
  readonly accuracy: number
  readonly damage: number
  readonly actionCost?: number
  readonly requiresLineOfSight?: boolean
  readonly rerollOnes?: boolean
}

export interface CombatAttacker {
  readonly id: string
  readonly controllerId: string
  readonly zoneId: ZoneId
  readonly actionsRemaining: number
  readonly equippedWeaponIds: readonly string[]
  readonly diceBonus?: number
  readonly accuracyModifier?: number
}

export interface CombatEnemy {
  readonly id: string
  readonly typeId: string
  readonly zoneId: ZoneId
  readonly health: number
  readonly armor: number
  readonly rewardXp?: number
}

export interface CombatState {
  readonly graph: NavigationGraph
  readonly activePlayerId?: string
  readonly attackers: Readonly<Record<string, CombatAttacker>>
  readonly weapons: Readonly<Record<string, WeaponProfile>>
  readonly enemies: Readonly<Record<string, CombatEnemy>>
  readonly reservesByType: Readonly<Record<string, number>>
  readonly defeatedEnemyIds: readonly string[]
}

export interface AttackCommand {
  readonly attackerId: string
  readonly playerId: string
  readonly weaponId: string
  readonly targetEnemyId: string
}

export type CombatEvent =
  | {
      readonly type: 'ATTACK_RESOLVED'
      readonly attackerId: string
      readonly targetEnemyId: string
      readonly weaponId: string
      readonly distance: number
      readonly roll: DiceRollResult
      readonly totalDamage: number
      readonly armorBlocked: boolean
    }
  | {
      readonly type: 'DAMAGE_APPLIED'
      readonly targetEnemyId: string
      readonly amount: number
      readonly remainingHealth: number
    }
  | {
      readonly type: 'ENEMY_REMOVED'
      readonly enemyId: string
      readonly typeId: string
      readonly returnedToReserve: true
      readonly rewardXp: number
    }
  | {
      readonly type: 'ATTACK_REJECTED'
      readonly attackerId: string
      readonly targetEnemyId: string
      readonly code: CombatErrorCode
      readonly reason: string
    }

export interface AttackResult {
  readonly ok: boolean
  readonly state: CombatState
  readonly costApplied: number
  readonly roll?: DiceRollResult
  readonly totalDamage: number
  readonly enemyDefeated: boolean
  readonly errorCode?: CombatErrorCode
  readonly errorMessage?: string
  readonly events: readonly CombatEvent[]
}
