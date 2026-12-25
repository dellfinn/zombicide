import type { DangerLevel } from "../../../../../packages/engine/characters/index.ts";
import type {
  DebugDrawnCardView,
  SoloEnemyAttackRecord,
  SoloEnemyMoveRecord,
} from "../../../../../packages/engine/singleplayer/index.ts";

export type SpawnSilhouetteKind = "walker" | "runner" | "fatty" | "abomination" | "necromancer";

export interface PresentationSpawnCardData {
  readonly cardCode: string;
  readonly title?: string;
  readonly rows: {
    readonly blue: string;
    readonly yellow: string;
    readonly orange: string;
    readonly red: string;
  };
  readonly rowEnemies?: {
    readonly blue: SpawnSilhouetteKind | null;
    readonly yellow: SpawnSilhouetteKind | null;
    readonly orange: SpawnSilhouetteKind | null;
    readonly red: SpawnSilhouetteKind | null;
  };
}

export interface PresentationZonePosition {
  readonly center: readonly [number, number, number];
}

export type ZombieMovementWave = "first_action" | "runner_second_action";

export type RoundPresentationItem =
  | {
      readonly id: string;
      readonly kind: "armor_roll";
      readonly zoneId?: string;
      readonly survivorName: string;
      readonly armorTarget: number;
      readonly rolls: readonly number[];
      readonly currentHealth?: number;
    }
  | {
      readonly id: string;
      readonly kind: "zombie_attack";
      readonly zoneId: string;
      readonly survivorName: string;
      readonly attackCount: number;
      readonly totalDamage: number;
      readonly remainingHealth: number;
      readonly armorIgnored: boolean;
      readonly killed: boolean;
    }
  | {
      readonly id: string;
      readonly kind: "zombie_movement";
      readonly wave: ZombieMovementWave;
      readonly waveIndex: number;
      readonly waveTotal: number;
      readonly clusterIndex?: number;
      readonly clusterTotal?: number;
      readonly zoneId: string;
      readonly involvedZoneIds: readonly string[];
      readonly moves: readonly SoloEnemyMoveRecord[];
    }
  | {
      readonly id: string;
      readonly kind: "spawn_card";
      readonly zoneId: string;
      readonly activeLevel: DangerLevel;
      readonly zoneLabel: string;
      readonly cards: readonly PresentationSpawnCardData[];
      readonly multiplier: 1 | 2 | 4;
      readonly doubleSpawnStage?: "origin" | "target" | "combined";
      readonly revealedEnemyIds: readonly string[];
      readonly spawnStepIndex?: number;
      readonly spawnStepTotal?: number;
    }
  | {
      readonly id: string;
      readonly kind: "necromancer";
      readonly zoneId: string;
      readonly zoneLabel: string;
      readonly bonusEscortText: string;
      readonly activeNecromancersCount: number;
      readonly revealedEnemyIds: readonly string[];
      readonly spawnStepIndex?: number;
      readonly spawnStepTotal?: number;
    }
  | {
      readonly id: string;
      readonly kind: "extra_activation";
      readonly zoneId?: string;
      readonly zombieTypeLabel: string;
      readonly reason: string;
    }
  | {
      readonly id: string;
      readonly kind: "danger_level_up";
      readonly zoneId?: string;
      readonly characterId: string;
      readonly characterName: string;
      readonly xp: number;
      readonly previousLevel: DangerLevel;
      readonly nextLevel: DangerLevel;
      readonly tableDangerChanged: boolean;
      readonly previousTableDanger: DangerLevel;
      readonly nextTableDanger: DangerLevel;
      readonly hasPendingSkillChoice: boolean;
      readonly unlockedYellowAction: boolean;
    }
  | {
      readonly id: string;
      readonly kind: "survivor_death";
      readonly characterId: string;
      readonly survivorName: string;
      readonly zoneId?: string;
      readonly causeLabel?: string;
      readonly remainingSurvivors: number;
      readonly previousTableDanger?: DangerLevel;
      readonly nextTableDanger?: DangerLevel;
    };

export interface BuildPresentationInput {
  readonly enemyAttacks?: readonly SoloEnemyAttackRecord[];
  readonly enemyMoves?: readonly SoloEnemyMoveRecord[];
  readonly survivorNamesById?: Readonly<Record<string, string>>;
  readonly drawnCards?: readonly DebugDrawnCardView[];
  readonly extraActivations?: readonly string[];
  readonly activeNecromancersCount?: number;
  readonly zonePositionsById?: Readonly<Record<string, PresentationZonePosition>>;
  readonly movementClusterRadius?: number;
  readonly movementClusterMaxSpan?: number;
}

export interface PresentationEnemyState {
  readonly zoneOverrides: Readonly<Record<string, string>>;
  readonly activeMoveFromZones: Readonly<Record<string, string>>;
  readonly activeWaveKey: string | null;
}
