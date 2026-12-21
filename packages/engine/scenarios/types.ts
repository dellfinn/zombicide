import type {
  AssembledZoneLayout,
  EdgeMismatch,
  PlacedTile,
  TileDefinition,
} from "../board/types.ts";
import type { CharacterDefinition, CharacterState, PressureState } from "../characters/types.ts";
import type { EnemyDefinition, EnemyState } from "../enemies/types.ts";
import type { CreateDeckEntry, EquipmentDeck, ItemInstance } from "../equipment/types.ts";
import type { InventoryState } from "../inventory/types.ts";
import type {
  ColoredDoorDefinition,
  ColoredSpawnZoneDefinition,
  MissionDefinition,
  MissionObjective,
  MissionState,
  ObjectiveTokenDefinition,
  OfficialQuestObjective,
  VaultDefinition,
} from "../missions/types.ts";
import type { DoorId, NavigationState, ZoneId } from "../navigation/types.ts";
import type { RandomSource } from "../random/dice.ts";
import type { SpawnState } from "../spawning/types.ts";

export type ScenarioNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type ScenarioId =
  | "scenario-0-tutorial"
  | "scenario-1-beacon-exit"
  | "scenario-2-cart-escort"
  | "scenario-3-hold-beacons"
  | "scenario-4-citadel-siege"
  | "scenario-5-commandry"
  | "scenario-6-in-caligine-abditus"
  | "scenario-7-dead-trail"
  | "scenario-8-evil-temple"
  | "scenario-9-hellhole"
  | "scenario-10-trial-by-fire";

export type ScenarioKey = ScenarioNumber | ScenarioId;

export interface ExtendedEnemyDefinition extends EnemyDefinition {
  readonly ignoresArmor?: boolean;
  readonly minDamageToKill?: number;
}

export interface StartingEquipmentCard {
  readonly cardId: string;
  readonly cardCode: string;
  readonly definitionId: string;
}

export interface StartingEquipmentDistributionResult {
  readonly assignments: Readonly<Record<string, readonly ItemInstance[]>>;
  readonly unassignedPool: readonly ItemInstance[];
  readonly extraStartingCardsAdded: number;
}

export interface SpawnScalingRule {
  readonly survivorCount: number;
  readonly additionalSpawnTokens: number;
  readonly necromancerEscapeSpawnLimit: number;
  readonly extraStartingEquipmentCards: number;
}

export interface EquipmentCatalogCard {
  readonly cardCode: string;
  readonly definitionId: string;
  readonly pool: "standard" | "starting" | "vault";
  readonly namePt: string;
  readonly nameEn: string;
}

export interface ScenarioBoardSpec {
  readonly cols: number;
  readonly rows: number;
  readonly placements: readonly PlacedTile[];
}

export interface ScenarioInitialEnemy {
  readonly typeId: "walker" | "runner" | "fatty" | "abomination" | "necromancer";
  readonly zoneId: ZoneId;
}

export interface ScenarioSpec {
  readonly number: ScenarioNumber;
  readonly id: ScenarioId;
  readonly level: 1 | 2 | 3;
  readonly name: string;
  readonly description: string;
  readonly experimental: boolean;
  readonly recommendedPlayers: readonly [number, number];
  readonly tileFaces: readonly string[];
  readonly board: ScenarioBoardSpec;
  readonly startZoneId: ZoneId;
  readonly initialLitZones: readonly ZoneId[];
  readonly beaconZones: readonly ZoneId[];
  readonly exitZoneId: ZoneId | null;
  readonly spawnZones: readonly ZoneId[];
  readonly initialResources: Readonly<Record<string, number>>;
  readonly objective: MissionObjective;
  readonly officialQuest: OfficialQuestObjective;
  readonly objectiveTokens?: readonly ObjectiveTokenDefinition[];
  readonly coloredDoors?: readonly ColoredDoorDefinition[];
  readonly vaults?: readonly VaultDefinition[];
  readonly coloredSpawnZones?: readonly ColoredSpawnZoneDefinition[];
  readonly excludeDeckCardIds?: readonly string[];
  readonly initialEnemies?: readonly ScenarioInitialEnemy[];
}

export interface ScenarioSummary {
  readonly number: ScenarioNumber;
  readonly id: ScenarioId;
  readonly level: 1 | 2 | 3;
  readonly name: string;
  readonly description: string;
  readonly experimental: boolean;
  readonly tileFaces: readonly string[];
  readonly tileCount: number;
  readonly cols: number;
  readonly rows: number;
  readonly recommendedPlayers: readonly [number, number];
  readonly objectiveKind: MissionObjective["kind"];
}

export interface PlayableParticipantInput {
  readonly playerId: string;
  readonly characterId?: string;
  readonly displayName?: string;
}

export interface CreatePlayableMatchInput {
  readonly scenarioId: ScenarioKey;
  readonly seed: number;
  readonly participants: readonly PlayableParticipantInput[];
  readonly matchId?: string;
  readonly random?: RandomSource;
  readonly characterCatalog?: readonly CharacterDefinition[];
  readonly equipmentEntries?: readonly CreateDeckEntry[];
  readonly tileDefinitions?: Readonly<Record<string, TileDefinition>>;
  /** Distribuição cooperativa de equipamentos iniciais (survivorId/characterId -> cardIds ou definitionIds). */
  readonly startingEquipmentAssignment?: Readonly<Record<string, readonly string[]>>;
}

export interface MatchParticipant {
  readonly playerId: string;
  readonly characterId: string;
  readonly displayName: string;
}

export interface MatchBoardSnapshot {
  readonly cols: number;
  readonly rows: number;
  readonly tileFaces: readonly string[];
  readonly placements: readonly PlacedTile[];
  readonly zonesLayout: Readonly<Record<ZoneId, AssembledZoneLayout>>;
  readonly crossTileConnectionsCount: number;
  readonly mismatches: readonly EdgeMismatch[];
}

export interface MatchConservationManifest {
  readonly expectedEquipmentCards: number;
  readonly expectedMiniaturesByType: Readonly<Record<string, number>>;
}

export interface PlayableMatchState {
  readonly matchId: string;
  readonly scenarioNumber: ScenarioNumber;
  readonly scenarioId: ScenarioId;
  readonly seed: number;
  readonly revision: number;
  readonly phase: "player_turn";
  readonly round: number;
  readonly activePlayerId: string;
  readonly turnOrder: readonly string[];
  readonly board: MatchBoardSnapshot;
  readonly navigation: NavigationState;
  readonly missionDefinition: MissionDefinition;
  readonly mission: MissionState;
  readonly pressure: PressureState;
  readonly participants: readonly MatchParticipant[];
  readonly characterDefinitions: Readonly<Record<string, CharacterDefinition>>;
  readonly characters: Readonly<Record<string, CharacterState>>;
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly equipmentDeck: EquipmentDeck;
  readonly spawnZones: readonly ZoneId[];
  /** Regra oficial de escala de spawn e limite de fuga de Necromante para 1..9+ sobreviventes (p. 37). */
  readonly spawnScalingRule: SpawnScalingRule;
  /** Active Necromancer spawn tokens; independent of creature positions. */
  readonly necromancerSpawnZones?: readonly ZoneId[];
  readonly beaconZones: readonly ZoneId[];
  readonly exitZoneId: ZoneId | null;
  readonly doorIds: readonly DoorId[];
  readonly enemyDefinitions: Readonly<Record<string, ExtendedEnemyDefinition>>;
  readonly spawning: SpawnState;
  readonly enemies: readonly EnemyState[];
  readonly conservation: MatchConservationManifest;
  /** Fichas de barulho acumuladas por zona nesta rodada (limpas ao fim da fase dos zumbis). */
  readonly noiseByZone?: Readonly<Record<ZoneId, number>>;
  /** Zonas já reveladas (ruas, zonas iniciais e prédios cujas portas foram abertas). */
  readonly revealedZones?: readonly ZoneId[];
  /** Jogadores que já concluíram sua ativação na rodada atual. */
  readonly completedTurnPlayerIds?: readonly string[];
  /** Sobreviventes que já realizaram a ação de busca neste turno. */
  readonly searchedThisTurnByChar?: Readonly<Record<string, boolean>>;
  /** Sobreviventes que já utilizaram movimento gratuito (habilidade) neste turno. */
  readonly freeMoveUsedByChar?: Readonly<Record<string, boolean>>;
}
