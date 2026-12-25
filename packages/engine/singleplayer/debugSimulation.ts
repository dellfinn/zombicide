export { createDebugScenarioPreset } from "./debug/fixtures.ts";
export { debugRunEndPhase, debugRunFullRoundEnd } from "./debug/roundRunner.ts";
export {
  debugClearEnemiesInZone,
  debugMoveEnemy,
  debugMoveSurvivor,
  debugRemoveEnemy,
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSetZoneNoise,
  debugSpawnEnemy,
  getDebugInvariants,
  stackZombieDeckTop,
} from "./debug/sandboxActions.ts";
export { debugDrawSpawnCard, debugRunSpawnStep } from "./debug/spawnStep.ts";
export {
  DEBUG_SCENARIO_PRESETS,
  formatZombieCardEffect,
  getEnemyTypeLabelPt,
  type CreateDebugPresetOptions,
  type DebugDrawnCardView,
  type DebugEnemyMoveRecord,
  type DebugEventCategory,
  type DebugInvariantsReport,
  type DebugScenarioPresetId,
  type DebugScenarioPresetMeta,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from "./debug/types.ts";
export {
  debugRunZombieActivationStep,
  debugRunZombieAttackStep,
  debugRunZombieMoveStep,
} from "./debug/zombieActivation.ts";
