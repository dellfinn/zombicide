import type { NavigationGraph, ZoneId } from "../navigation/types.ts";

export interface EnemyDefinition {
  readonly typeId: string;
  readonly name: string;
  readonly actionsPerActivation: number;
  readonly damage: number;
  readonly armor: number;
  readonly maxHealth: number;
  readonly rewardXp?: number;
  /** Abominação ignora rolagens de Armadura (Black Plague p. 18, 23). */
  readonly ignoresArmor?: boolean;
  /** Abominação e Necromante nunca sofrem Splitting (Black Plague p. 24). */
  readonly canSplit?: boolean;
}

export interface EnemyState {
  readonly id: string;
  readonly typeId: string;
  readonly zoneId: ZoneId;
  readonly health: number;
  /** Zona de entrada do Necromante (não pode ser usada como zona de fuga). */
  readonly entrySpawnZoneId?: ZoneId;
  /** ID do Necromancer Spawn Token associado a este Necromante. */
  readonly necromancerSpawnTokenId?: string;
  /** Miniatura adicionada por Splitting no turno atual (não ganha ativação extra). */
  readonly newlyAddedBySplit?: boolean;
}

export interface SurvivorTarget {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly health: number;
  /** Encantamento Invisibility: ignorado para Linha de Visão e ataques dos zumbis. */
  readonly invisible?: boolean;
}

export interface HordeState {
  readonly graph: NavigationGraph;
  readonly definitions: Readonly<Record<string, EnemyDefinition>>;
  readonly enemies: Readonly<Record<string, EnemyState>>;
  readonly survivors: Readonly<Record<string, SurvivorTarget>>;
  readonly litZones: readonly ZoneId[];
  readonly noiseByZone?: Readonly<Record<ZoneId, number>>;
  readonly spawnZones?: readonly ZoneId[];
}

export type EnemyAction =
  | {
      readonly kind: "attack_survivor";
      readonly enemyId: string;
      readonly targetSurvivorId: string;
      readonly zoneId: ZoneId;
      readonly damage: number;
      readonly ignoresArmor?: boolean;
    }
  | {
      readonly kind: "extinguish_light";
      readonly enemyId: string;
      readonly zoneId: ZoneId;
    }
  | {
      readonly kind: "move";
      readonly enemyId: string;
      readonly fromZoneId: ZoneId;
      readonly toZoneId: ZoneId;
      readonly goalZoneId: ZoneId;
    }
  | {
      readonly kind: "stay";
      readonly enemyId: string;
      readonly zoneId: ZoneId;
      readonly reason: "NO_TARGETS" | "NO_OPEN_PATH";
    };

export interface EnemyDecision {
  readonly enemyId: string;
  readonly step: number;
  readonly action: EnemyAction;
}

export interface HordeActivationResult {
  readonly state: HordeState;
  readonly activatedEnemyIds: readonly string[];
  readonly decisions: readonly EnemyDecision[];
}

// ============================================================================
// Black Plague — Fase Global dos Zumbis, Splitting e Necromancer Cabals
// ============================================================================

export type ZombiePhaseStep = "attack" | "move" | "runner_second_action" | "cabal_dark_ritual";

export type ZombieReservePool = Readonly<Record<string, number>>;

export interface PhaseSpawnToken {
  readonly id: string;
  readonly zoneId: ZoneId;
  readonly kind: "standard" | "colored" | "necromancer";
  readonly color?: string;
  readonly active?: boolean;
  readonly ownerNecromancerId?: string;
}

export interface ZombiesPhaseInput {
  readonly graph: NavigationGraph;
  readonly definitions: Readonly<Record<string, EnemyDefinition>>;
  readonly enemies: Readonly<Record<string, EnemyState>>;
  readonly survivors: Readonly<Record<string, SurvivorTarget>>;
  readonly litZones?: readonly ZoneId[];
  readonly noiseByZone?: Readonly<Record<ZoneId, number>>;
  readonly spawnZones?: readonly ZoneId[];
  readonly spawnTokens?: readonly PhaseSpawnToken[];
  /** Reserva disponível de miniaturas por tipo para Splitting. */
  readonly reserveByType?: ZombieReservePool;
  /** Sequência determinística para gerar IDs de miniaturas adicionadas por Splitting. */
  readonly nextSequenceByType?: Readonly<Record<string, number>>;
  /**
   * Ordem escolhida pelo jogador para distribuir ferimentos por zona.
   * Ex.: `{ z1: ['clovis', 'clovis', 'baldric'] }` ou `{ z1: ['clovis'] }`.
   */
  readonly woundAllocation?: Readonly<Record<ZoneId, readonly string[]>>;
  /**
   * Direção escolhida pelo jogador em empates de caminho para inimigos que não dividem
   * (Abominação e Necromante) ou para priorizar distribuição em splits desiguais.
   * Chave pode ser `enemyId` ou `zoneId`.
   */
  readonly tieBreakDirection?: Readonly<Record<string, ZoneId>>;
  /**
   * Se `true` (padrão), esgotar a reserva de um tipo durante Splitting sinaliza
   * `EXTRA_ACTIVATION_TRIGGERED` para aquele tipo.
   */
  readonly signalExtraActivationOnSplitExhaustion?: boolean;
  /** Número total de sobreviventes na partida (usado para o limite de derrota de 6+ tokens em 7+ sobreviventes). */
  readonly survivorCount?: number;
  /** Quando definido, ativa apenas zumbis deste tipo (para cartas/efeitos de Extra Activation). */
  readonly filterTypeId?: string;
  /** Quando `true`, pula o Step 4 (Necromancer Cabals Dark Ritual) — útil em Extra Activations intermediárias. */
  readonly skipCabals?: boolean;
  /** Permite executar isoladamente apenas ataques (`attacks_only`) ou apenas movimentos (`moves_only`) no modo debug. */
  readonly mode?: "full" | "attacks_only" | "moves_only";
}

export interface ZombieAttackRecord {
  readonly enemyId: string;
  readonly enemyTypeId: string;
  readonly targetSurvivorId: string;
  readonly zoneId: ZoneId;
  readonly damage: number;
  readonly ignoresArmor: boolean;
  readonly step: "attack" | "runner_second_action";
}

export interface ZombieMoveRecord {
  readonly enemyId: string;
  readonly enemyTypeId: string;
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly goalZoneId: ZoneId;
  readonly step: "move" | "runner_second_action";
}

export interface ZombieSplitRecord {
  readonly fromZoneId: ZoneId;
  readonly typeId: string;
  readonly originalEnemyIds: readonly string[];
  readonly addedEnemyIds: readonly string[];
  readonly targetZones: readonly ZoneId[];
  readonly shortage: number;
  readonly extraActivationTriggered: boolean;
  readonly step: "move" | "runner_second_action";
}

export type NecromancerEscapeReason =
  | "escape_spawn_zone"
  | "all_spawns_same_zone"
  | "cabal_dark_ritual";

export interface EscapedNecromancerRecord {
  readonly enemyId: string;
  readonly escapeZoneId: ZoneId;
  readonly entrySpawnZoneId?: ZoneId;
  readonly convertedTokenId?: string;
  readonly reason: NecromancerEscapeReason;
}

export type ZombiesPhaseEvent =
  | {
      readonly type: "ZOMBIE_ATTACK";
      readonly step: "attack" | "runner_second_action";
      readonly enemyId: string;
      readonly enemyTypeId: string;
      readonly targetSurvivorId: string;
      readonly zoneId: ZoneId;
      readonly damage: number;
      readonly ignoresArmor: boolean;
    }
  | {
      readonly type: "ZOMBIE_MOVE";
      readonly step: "move" | "runner_second_action";
      readonly enemyId: string;
      readonly enemyTypeId: string;
      readonly fromZoneId: ZoneId;
      readonly toZoneId: ZoneId;
      readonly goalZoneId: ZoneId;
    }
  | {
      readonly type: "ZOMBIE_SPLIT";
      readonly step: "move" | "runner_second_action";
      readonly fromZoneId: ZoneId;
      readonly typeId: string;
      readonly originalEnemyIds: readonly string[];
      readonly addedEnemyIds: readonly string[];
      readonly targetZones: readonly ZoneId[];
      readonly shortage: number;
    }
  | {
      readonly type: "ZOMBIE_STAY";
      readonly step: "move" | "runner_second_action";
      readonly enemyId: string;
      readonly zoneId: ZoneId;
      readonly reason: "NO_TARGETS" | "NO_OPEN_PATH";
    }
  | {
      readonly type: "LIGHT_EXTINGUISHED";
      readonly step: "move" | "runner_second_action";
      readonly enemyId: string;
      readonly zoneId: ZoneId;
    }
  | {
      readonly type: "EXTRA_ACTIVATION_TRIGGERED";
      readonly typeId: string;
      readonly reason: "SPLIT_RESERVE_EXHAUSTED";
    }
  | {
      readonly type: "NECROMANCER_ESCAPED";
      readonly enemyId: string;
      readonly escapeZoneId: ZoneId;
      readonly convertedTokenId?: string;
      readonly reason: NecromancerEscapeReason;
    }
  | {
      readonly type: "CABAL_DARK_RITUAL";
      readonly necromancerIds: readonly string[];
      readonly convertedTokenIds: readonly string[];
    }
  | {
      readonly type: "DEFEAT_TRIGGERED";
      readonly reason: "NECROMANCER_SPAWN_LIMIT_REACHED";
      readonly totalSpawnTokens: number;
      readonly spawnTokenLimit: number;
    };

export interface ZombiesPhaseResult {
  readonly state: HordeState;
  readonly reserveByType: ZombieReservePool;
  readonly nextSequenceByType: Readonly<Record<string, number>>;
  readonly spawnTokens: readonly PhaseSpawnToken[];
  readonly activatedEnemyIds: readonly string[];
  readonly attacks: readonly ZombieAttackRecord[];
  readonly moves: readonly ZombieMoveRecord[];
  readonly splits: readonly ZombieSplitRecord[];
  readonly escapedNecromancers: readonly EscapedNecromancerRecord[];
  readonly extraActivationTypes: readonly string[];
  readonly defeatTriggered: boolean;
  readonly decisions: readonly EnemyDecision[];
  readonly events: readonly ZombiesPhaseEvent[];
}
