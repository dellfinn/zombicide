import type { ZoneId } from "../navigation/types.ts";

export type EnemyTypeId = string;

export type ExhaustionPolicy = "partial_and_extra_activation" | "cap_to_available" | "reject";

export interface MiniaturePoolEntry {
  readonly typeId: EnemyTypeId;
  readonly initialTotal: number;
  readonly available: number;
  readonly onBoard: number;
  readonly specialReserve: number;
  readonly permanentlyRemoved: number;
}

export interface SpawnedEnemyRecord {
  readonly id: string;
  readonly typeId: EnemyTypeId;
  readonly zoneId: ZoneId;
}

export interface SpawnState {
  readonly pools: Readonly<Record<EnemyTypeId, MiniaturePoolEntry>>;
  readonly enemies: readonly SpawnedEnemyRecord[];
  readonly nextSequenceByType: Readonly<Record<EnemyTypeId, number>>;
}

export interface SpawnRequest {
  readonly typeId: EnemyTypeId;
  readonly zoneId: ZoneId;
  readonly count: number;
  readonly exhaustionPolicy?: ExhaustionPolicy;
}

export type SpawnEvent =
  | {
      readonly type: "ENEMY_CREATED";
      readonly enemyId: string;
      readonly typeId: EnemyTypeId;
      readonly zoneId: ZoneId;
    }
  | {
      readonly type: "SPAWN_SHORTAGE";
      readonly typeId: EnemyTypeId;
      readonly zoneId: ZoneId;
      readonly requested: number;
      readonly spawned: number;
      readonly missing: number;
      readonly policy: ExhaustionPolicy;
    }
  | {
      readonly type: "EXTRA_ACTIVATION_TRIGGERED";
      readonly typeId: EnemyTypeId;
      readonly reason: "STOCK_EXHAUSTED";
    };

export interface SpawnResult {
  readonly ok: boolean;
  readonly state: SpawnState;
  readonly requested: number;
  readonly spawnedCount: number;
  readonly shortage: number;
  readonly extraActivationTriggered: boolean;
  readonly spawnedEnemies: readonly SpawnedEnemyRecord[];
  readonly errorCode?: "UNKNOWN_ENEMY_TYPE" | "INVALID_COUNT" | "INSUFFICIENT_STOCK";
  readonly errorMessage?: string;
  readonly events: readonly SpawnEvent[];
}

export interface PoolConservationResult {
  readonly valid: boolean;
  readonly violations: readonly string[];
}
