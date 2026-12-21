import type { TurnMatchState } from "../turns/types.ts";

export const PERSISTENCE_SCHEMA_VERSION = 1;

export interface RngCheckpoint {
  readonly seed: number;
  readonly callsConsumed: number;
}

export interface PersistedMatchSnapshot {
  readonly schemaVersion: number;
  readonly savedAt: string;
  readonly match: TurnMatchState;
  readonly reservesByType: Readonly<Record<string, number>>;
  readonly rng: RngCheckpoint;
  readonly processedCommandIds: readonly string[];
}
