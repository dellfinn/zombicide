import type { NavigationGraph, ZoneId } from "../../navigation/types.ts";
import type { RandomSource } from "../../random/index.ts";
import type { DangerLevel, ZombieDeckState, ZombieSpawnCard } from "../deck.ts";
import type { BoardSpawnToken, SpawnTokenColor } from "../necromancer.ts";
import type { EnemyTypeId, SpawnedEnemyRecord, SpawnState } from "../types.ts";

export interface SpawnStepState {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
}

export interface SpawnStepOptions {
  readonly dangerLevel: DangerLevel;
  readonly random?: RandomSource;
  /** Cores de Colored Spawn Zones já desbloqueadas (ex.: ['blue', 'green']). */
  readonly unlockedColors?: readonly SpawnTokenColor[];
  /** Número de sobreviventes na partida (aplica regra de 7+ sobreviventes da p. 37/56 se >= 7). */
  readonly survivorCount?: number;
  /** Se true (padrão), empilha tokens extras automaticamente quando survivorCount >= 7 e ainda não escalado. */
  readonly applySevenPlusScaling?: boolean;
  /** Habilita modo Necromancer Cabals (múltiplos Necromantes se houver miniaturas na reserva). */
  readonly allowMultipleNecromancers?: boolean;
}

export interface DrawnSpawnCardRecord {
  readonly zoneId: ZoneId;
  readonly tokenId?: string;
  readonly cardId: string;
  readonly category: ZombieSpawnCard["category"];
  readonly wrapAroundPass: boolean;
  readonly reshuffledBeforeDraw: boolean;
}

export interface ExtraActivationNotice {
  readonly enemyTypeId: EnemyTypeId;
  readonly reason: "EXTRA_ACTIVATION_CARD" | "STOCK_EXHAUSTED" | "NECROMANCER_DUPLICATE_CARD";
  readonly cardId?: string;
  readonly zoneId: ZoneId;
}

export type SpawnStepEvent =
  | {
      readonly type: "CARD_DRAWN";
      readonly zoneId: ZoneId;
      readonly cardId: string;
      readonly category: ZombieSpawnCard["category"];
      readonly reshuffled: boolean;
      readonly wrapAroundPass: boolean;
    }
  | {
      readonly type: "ZOMBIES_SPAWNED";
      readonly zoneId: ZoneId;
      readonly cardId: string;
      readonly enemyTypeId: EnemyTypeId;
      readonly count: number;
      readonly enemyIds: readonly string[];
    }
  | {
      readonly type: "EXTRA_ACTIVATION_IGNORED_BLUE";
      readonly zoneId: ZoneId;
      readonly cardId: string;
    }
  | {
      readonly type: "EXTRA_ACTIVATION_TRIGGERED";
      readonly zoneId: ZoneId;
      readonly enemyTypeId: EnemyTypeId;
      readonly reason: "EXTRA_ACTIVATION_CARD" | "STOCK_EXHAUSTED" | "NECROMANCER_DUPLICATE_CARD";
      readonly cardId?: string;
    }
  | {
      readonly type: "DOUBLE_SPAWN_QUEUED";
      readonly fromZoneId: ZoneId;
      readonly nextZoneId: ZoneId;
      readonly multiplierCards: number;
      readonly wrappedAround: boolean;
    }
  | {
      readonly type: "NECROMANCER_SPAWNED";
      readonly zoneId: ZoneId;
      readonly enemyId: string;
      readonly tokenId: string;
      readonly immediateCardId: string | null;
    }
  | {
      readonly type: "VAULT_SKIPPED";
      readonly zoneId: ZoneId;
    };

export interface SpawnStepResult {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens: readonly BoardSpawnToken[];
  readonly resolvedZoneOrder: readonly ZoneId[];
  readonly drawnCards: readonly DrawnSpawnCardRecord[];
  readonly spawnedEnemies: readonly SpawnedEnemyRecord[];
  readonly spawnedNecromancers: readonly SpawnedEnemyRecord[];
  readonly extraActivations: readonly ExtraActivationNotice[];
  readonly wrappedAround: boolean;
  readonly events: readonly SpawnStepEvent[];
}

export type BuildingRoomSpec =
  | ZoneId
  | {
      readonly id: ZoneId;
      readonly kind?: string;
      readonly category?: string;
    };

export interface BuildingSpawnState {
  readonly spawnState: SpawnState;
  readonly deck: ZombieDeckState;
  readonly spawnTokens?: readonly BoardSpawnToken[];
}

export interface BuildingSpawnOptions {
  readonly dangerLevel?: DangerLevel;
  readonly random?: RandomSource;
  readonly graph?: NavigationGraph;
  readonly zoneKinds?: Readonly<Record<ZoneId, string>>;
  readonly allowMultipleNecromancers?: boolean;
}

export interface BuildingSpawnResult extends SpawnStepResult {
  readonly skippedVaultZoneIds: readonly ZoneId[];
}

export interface SpawnSlot {
  readonly zoneId: ZoneId;
  readonly tokenId?: string;
}
