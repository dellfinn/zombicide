import type { DoorId, ZoneId } from '../navigation/types.ts'
import type { PlayableMatchState, ScenarioKey } from '../scenarios/types.ts'

export type SoloDifficulty = 'normal' | 'veteran' | 'nightmare'

export interface SoloDifficultyMeta {
  readonly id: SoloDifficulty
  readonly label: string
  readonly summary: string
  readonly initialWalkersPerZone: number
  readonly initialRunners: number
  readonly extraSpawnsPerWave: number
}

export interface SoloMatchConfig {
  readonly scenarioId: ScenarioKey
  readonly characterIds: readonly string[]
  readonly difficulty?: SoloDifficulty
  readonly seed?: number
  readonly matchId?: string
}

export interface SoloCombatSummary {
  readonly attackId: string
  readonly attackerId: string
  readonly attackerName: string
  readonly weaponId: string
  readonly weaponName: string
  readonly targetEnemyId: string
  readonly targetName: string
  readonly rolls: readonly number[]
  readonly accuracy: number
  readonly hits: number
  readonly totalDamage: number
  readonly enemyDefeated: boolean
  readonly xpGained: number
  readonly eliminatedEnemies?: readonly { readonly id: string; readonly name: string }[]
  readonly armorBlocked?: boolean
  readonly friendlyFireHits?: number
  readonly noisy?: boolean
  readonly noiseZoneId?: ZoneId | null
}

export interface SoloDoorAttemptSummary {
  readonly attemptId: string
  readonly actorId: string
  readonly actorName: string
  readonly doorId: DoorId
  readonly itemId: string
  readonly itemName: string
  readonly mode: 'auto' | 'roll'
  readonly rolls: readonly number[]
  readonly accuracy: number | null
  readonly opened: boolean
  readonly noisy: boolean
  readonly noiseZoneId: ZoneId | null
  readonly revealedZones: readonly ZoneId[]
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[]
}

export interface SoloEnemyAttackRecord {
  readonly enemyId: string
  readonly targetSurvivorId: string
  readonly zoneId: ZoneId
  readonly damageApplied: number
  readonly remainingHealth: number
  readonly armorRolls?: readonly number[]
  readonly armorThreshold?: number | null
  readonly blockedByArmor?: boolean
}

export interface SoloSpawnedEnemySummary {
  readonly id: string
  readonly typeId: string
  readonly zoneId: ZoneId
}

export interface SoloRoundResolution {
  readonly roundCompleted: number
  readonly nextRound: number
  readonly activatedEnemyCount: number
  readonly enemyAttacks: readonly SoloEnemyAttackRecord[]
  readonly extinguishedLights: readonly ZoneId[]
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[]
  readonly extraActivations?: readonly string[]
  readonly pressureLevel: number
  readonly missionStatus: 'in_progress' | 'victory' | 'defeat'
}

export interface SoloStats {
  readonly enemiesEliminated: number
  readonly totalXpEarned: number
  readonly searchesPerformed: number
  readonly doorsOpened: number
  readonly roundsCompleted: number
}

export interface SoloMatchState {
  readonly mode: 'singleplayer'
  readonly difficulty: SoloDifficulty
  readonly match: PlayableMatchState
  readonly rngCallsConsumed: number
  readonly stats: SoloStats
  readonly lastCombat: SoloCombatSummary | null
  readonly lastDoorAttempt?: SoloDoorAttemptSummary | null
  readonly lastRoundResolution: SoloRoundResolution | null
}

export type SoloCommand =
  | { readonly type: 'move'; readonly targetZoneId: ZoneId }
  | { readonly type: 'open_door'; readonly doorId: DoorId }
  | { readonly type: 'search'; readonly preferSlot?: 'hands' | 'backpack' }
  | { readonly type: 'equip'; readonly instanceId: string; readonly targetSlot?: 'hands' | 'armor' }
  | { readonly type: 'unequip'; readonly instanceId: string }
  | { readonly type: 'discard'; readonly instanceId: string }
  | { readonly type: 'attack'; readonly targetEnemyId?: string; readonly weaponId?: string }
  | { readonly type: 'interact' }
  | { readonly type: 'end_turn' }

export interface SoloCommandResult {
  readonly ok: boolean
  readonly state: SoloMatchState
  readonly message: string
  readonly errorCode?: string
  readonly combat?: SoloCombatSummary
  readonly doorAttempt?: SoloDoorAttemptSummary
  readonly roundResolution?: SoloRoundResolution
}

export interface SerializedSoloMatch {
  readonly schemaVersion: 1
  readonly savedAt: string
  readonly state: SoloMatchState
}
