export type {
  CreatePlayableMatchInput,
  EquipmentCatalogCard,
  ExtendedEnemyDefinition,
  MatchBoardSnapshot,
  MatchConservationManifest,
  MatchParticipant,
  PlayableMatchState,
  PlayableParticipantInput,
  ScenarioBoardSpec,
  ScenarioId,
  ScenarioInitialEnemy,
  ScenarioKey,
  ScenarioNumber,
  ScenarioSpec,
  ScenarioSummary,
  SpawnScalingRule,
  StartingEquipmentCard,
  StartingEquipmentDistributionResult,
} from './types.ts'

export { TILE_DEFINITIONS } from './tiles.ts'

export {
  computeSpawnScalingRule,
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ENEMY_DEFINITIONS,
  DEFAULT_EQUIPMENT_ENTRIES,
  DEFAULT_ITEM_DEFINITIONS,
  distributeStartingEquipment,
  OFFICIAL_EQUIPMENT_CARDS,
  STARTING_EQUIPMENT_POOL,
  VAULT_EQUIPMENT_ENTRIES,
} from './defaults.ts'

export {
  getScenarioSpec,
  listScenarioSummaries,
  SCENARIO_CATALOG,
} from './catalog.ts'

export { createPlayableMatch } from './factory.ts'
