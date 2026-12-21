export type {
  EnemyTypeId,
  ExhaustionPolicy,
  MiniaturePoolEntry,
  PoolConservationResult,
  SpawnedEnemyRecord,
  SpawnEvent,
  SpawnRequest,
  SpawnResult,
  SpawnState,
} from "./types.ts";

export {
  checkPoolConservation,
  createSpawnState,
  removeSpawnedEnemyPermanently,
  returnSpawnedEnemyToReserve,
} from "./pool.ts";

export { resolveSpawn } from "./spawning.ts";

export type {
  CreateZombieDeckOptions,
  DangerLevel,
  DrawZombieCardResult,
  ZombieCardCategory,
  ZombieCardLevelEffect,
  ZombieDeckConservationResult,
  ZombieDeckState,
  ZombieSpawnCard,
} from "./deck.ts";

export {
  BLACK_PLAGUE_CORE_MINIATURES,
  BLACK_PLAGUE_ZOMBIE_DECK,
  checkZombieDeckConservation,
  createZombieDeckState,
  drawZombieCard,
} from "./deck.ts";

export type {
  BoardSpawnToken,
  ResolveNecromancerEscapeParams,
  ResolveNecromancerEscapeResult,
  ResolveNecromancerKillRewardResult,
  SpawnNecromancerParams,
  SpawnNecromancerResult,
  SpawnTokenColor,
  SpawnTokenKind,
} from "./necromancer.ts";

export {
  applySevenPlusSurvivorsScaling,
  getAdditionalSpawnTokensForSurvivors,
  getSpawnTokenDefeatLimit,
  resolveNecromancerEscape,
  resolveNecromancerKillReward,
  spawnNecromancer,
} from "./necromancer.ts";

export type {
  BuildingRoomSpec,
  BuildingSpawnOptions,
  BuildingSpawnResult,
  BuildingSpawnState,
  DrawnSpawnCardRecord,
  ExtraActivationNotice,
  SpawnStepEvent,
  SpawnStepOptions,
  SpawnStepResult,
  SpawnStepState,
} from "./spawnStep.ts";

export { resolveBuildingSpawn, resolveSpawnStep } from "./spawnStep.ts";
