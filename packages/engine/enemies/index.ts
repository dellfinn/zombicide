export type {
  EnemyAction,
  EnemyDecision,
  EnemyDefinition,
  EnemyState,
  EscapedNecromancerRecord,
  HordeActivationResult,
  HordeState,
  NecromancerEscapeReason,
  PhaseSpawnToken,
  SurvivorTarget,
  ZombieAttackRecord,
  ZombieMoveRecord,
  ZombiePhaseStep,
  ZombieReservePool,
  ZombieSplitRecord,
  ZombiesPhaseEvent,
  ZombiesPhaseInput,
  ZombiesPhaseResult,
} from "./types.ts";

export { activateHorde } from "./ai.ts";

export {
  BLACK_PLAGUE_ENEMY_DEFINITIONS,
  canZombieTypeSplit,
  doesZombieIgnoreArmor,
  getBlackPlagueZombieDamage,
} from "./blackPlagueDefinitions.ts";

export { resolveZombiesPhase } from "./phase.ts";
