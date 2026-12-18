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
} from './types.ts'

export {
  checkPoolConservation,
  createSpawnState,
  removeSpawnedEnemyPermanently,
  returnSpawnedEnemyToReserve,
} from './pool.ts'

export { resolveSpawn } from './spawning.ts'
