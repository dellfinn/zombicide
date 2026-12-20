import type {
  CharacterDefinition,
  SkillId,
  SkillTierWithChoice,
  SpecialSkillActionRequest,
} from '../characters/types.ts'
import type {
  ArmorSaveChoiceMode,
  AttackKind,
  DragonBileToken,
  EnchantmentId,
  ResolveArmorSaveResult,
} from '../combat/types.ts'
import type { ItemInstance } from '../equipment/types.ts'
import type { ReorganizeOperation } from '../inventory/types.ts'
import type { DoorId, ZoneId } from '../navigation/types.ts'
import type { PlayableMatchState, ScenarioKey } from '../scenarios/types.ts'
import type { BoardSpawnToken, ZombieDeckState } from '../spawning/index.ts'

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
  /** Distribuição cooperativa opcional das 6 cartas iniciais (p. 6). */
  readonly startingEquipmentAssignment?: Readonly<Record<string, readonly string[]>>
  /** Catálogo customizado opcional de personagens. */
  readonly characterCatalog?: readonly CharacterDefinition[]
  /** Se true, inicia sem onda inicial de zumbis fora do cenário (útil para setups canônicos/testes). */
  readonly skipDifficultyInitialWave?: boolean
}

export interface SoloCombatSummary {
  readonly attackId: string
  readonly attackerId: string
  readonly attackerName: string
  readonly weaponId: string
  readonly weaponName: string
  readonly attackKind?: AttackKind
  readonly targetZoneId?: ZoneId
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
  readonly ammoRerollUsed?: boolean
  readonly isDualAttack?: boolean
  readonly unloadedWeaponIds?: readonly string[]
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
  readonly skippedVaultZones?: readonly ZoneId[]
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[]
  readonly drawnSpawnCardIds?: readonly string[]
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
  readonly armorIgnored?: boolean
  readonly armorSave?: ResolveArmorSaveResult
}

export interface SoloSpawnedEnemySummary {
  readonly id: string
  readonly typeId: string
  readonly zoneId: ZoneId
}

export interface SoloDrawnSpawnCardRecord {
  readonly cardId: string
  readonly zoneId: ZoneId
  readonly wrapAroundPass: boolean
  readonly reshuffledBeforeDraw: boolean
  readonly spawnedEnemyIds: readonly string[]
}

export interface SoloEnemyMoveRecord {
  readonly enemyId: string
  readonly typeId: string
  readonly fromZoneId: ZoneId
  readonly toZoneId: ZoneId
  readonly step: 'first_action' | 'runner_second_action' | 'split'
}

export interface SoloRoundResolution {
  readonly roundCompleted: number
  readonly nextRound: number
  readonly activatedEnemyCount: number
  readonly enemyAttacks: readonly SoloEnemyAttackRecord[]
  readonly enemyMoves?: readonly SoloEnemyMoveRecord[]
  readonly extinguishedLights: readonly ZoneId[]
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[]
  readonly drawnSpawnCardIds?: readonly string[]
  readonly drawnSpawnCards?: readonly SoloDrawnSpawnCardRecord[]
  readonly extraActivations?: readonly string[]
  readonly escapedNecromancerIds?: readonly string[]
  readonly splitCount?: number
  readonly reloadedWeaponIds?: readonly string[]
  readonly nextFirstPlayerId?: string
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

export interface PendingSearchLoot {
  readonly survivorId: string
  readonly drawnCard: ItemInstance
  readonly remainingDraws: number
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
  /** Índice do portador do First Player Token (rotaciona em sentido horário na End Phase). */
  readonly firstPlayerIndex: number
  /** Baralho oficial de 54 cartas de Spawn (Z01–Z54). */
  readonly zombieDeck: ZombieDeckState
  /** Tokens de Spawn no tabuleiro (padrão, coloridos e de Necromante). */
  readonly spawnTokens: readonly BoardSpawnToken[]
  /** Fichas de Bile de Dragão ativas no tabuleiro (máximo 2). */
  readonly dragonBileTokens: readonly DragonBileToken[]
  /** IDs de instâncias de armas descarregadas aguardando Reload ou End Phase. */
  readonly unloadedWeaponIds: readonly string[]
  /** IDs de instâncias de encantamentos já conjurados neste turno (1x/turno/cópia). */
  readonly castEnchantmentCopyIdsThisTurn: readonly string[]
  /** IDs de sobreviventes atualmente sob efeito de Invisibilidade até a próxima Players' Phase. */
  readonly invisibleSurvivorIds: readonly string[]
  /** Movimentos gratuitos extras concedidos pelo encantamento Speed no turno atual. */
  readonly speedBonusMovesByChar: Readonly<Record<string, number>>
  /** IDs de Necromantes eliminados aguardando escolha do jogador de qual Spawn Token remover. */
  readonly pendingNecromancerKillRewards: readonly string[]
  /** Carta comprada em Search com inventário cheio (8/8) aguardando escolha de descarte. */
  readonly pendingSearchLoot?: PendingSearchLoot | null
  /** Sobrevivente com reorganização gratuita pendente (pós-Search ou pós-Trade). */
  readonly freeReorganizeAllowedForCharId?: string | null
  /** Jogadores que já concluíram sua ativação na rodada atual. */
  readonly activatedPlayerIdsThisRound: readonly string[]
}

export type SoloCommand =
  | { readonly type: 'select_active_survivor'; readonly playerId?: string; readonly characterId?: string }
  | { readonly type: 'move'; readonly targetZoneId: ZoneId; readonly pathZoneIds?: readonly ZoneId[] }
  | { readonly type: 'open_door'; readonly doorId: DoorId; readonly roomOrder?: readonly ZoneId[] }
  | { readonly type: 'search'; readonly preferSlot?: 'hands' | 'backpack'; readonly discardCardId?: string }
  | { readonly type: 'resolve_search_loot'; readonly discardCardId?: string; readonly preferSlot?: 'hands' | 'backpack' | 'body' | 'armor' }
  | { readonly type: 'equip'; readonly instanceId: string; readonly targetSlot?: 'hands' | 'armor' | 'body' }
  | { readonly type: 'unequip'; readonly instanceId: string }
  | { readonly type: 'discard'; readonly instanceId: string }
  | { readonly type: 'discard_item'; readonly instanceId: string }
  | { readonly type: 'reorganize'; readonly operations: readonly ReorganizeOperation[]; readonly free?: boolean }
  | {
      readonly type: 'trade'
      readonly targetCharacterId: string
      readonly giveToTarget?: readonly string[]
      readonly giveToActor?: readonly string[]
      readonly reorganizeActor?: readonly ReorganizeOperation[]
      readonly reorganizeTarget?: readonly ReorganizeOperation[]
    }
  | { readonly type: 'consume_food'; readonly instanceId: string }
  | { readonly type: 'make_noise' }
  | {
      readonly type: 'cast_enchantment'
      readonly enchantmentId: EnchantmentId
      readonly copyInstanceId?: string
      readonly targetSurvivorId?: string
      readonly targetZoneId?: ZoneId
      readonly repulseDestinationZoneId?: ZoneId
    }
  | { readonly type: 'pickup_objective'; readonly objectiveId?: string }
  | { readonly type: 'pickup_vault_artifact'; readonly vaultId?: string; readonly artifactId?: string }
  | {
      readonly type: 'attack'
      readonly targetEnemyId?: string
      readonly targetZoneId?: ZoneId
      readonly weaponId?: string
      readonly secondaryWeaponId?: string
      readonly attackMode?: AttackKind
      readonly preferredTargetIds?: readonly string[]
      readonly fattyAbominationTieBreak?: 'fatty' | 'abomination'
      readonly friendlyFireTargetOrder?: readonly string[]
      readonly armorSaveModeBySurvivor?: Readonly<Record<string, ArmorSaveChoiceMode>>
    }
  | { readonly type: 'reload_weapon'; readonly weaponInstanceId?: string }
  | { readonly type: 'throw_dragon_bile'; readonly targetZoneId: ZoneId; readonly replaceTokenId?: string }
  | { readonly type: 'ignite_dragon_fire'; readonly targetZoneId: ZoneId }
  | { readonly type: 'choose_necromancer_spawn_removal'; readonly tokenId: string; readonly necromancerId?: string }
  | { readonly type: 'choose_skill'; readonly tier: SkillTierWithChoice; readonly skillId: SkillId; readonly characterId?: string }
  | { readonly type: 'use_skill_action'; readonly request: SpecialSkillActionRequest }
  | { readonly type: 'escape_exit' }
  | { readonly type: 'interact' }
  | {
      readonly type: 'end_turn'
      readonly woundAllocation?: Readonly<Record<ZoneId, readonly string[]>>
      readonly tieBreakDirection?: Readonly<Record<string, ZoneId>>
      readonly armorSaveModeBySurvivor?: Readonly<Record<string, ArmorSaveChoiceMode>>
    }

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
