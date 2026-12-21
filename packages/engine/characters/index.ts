export type {
  AfterAttackHookInput,
  AfterAttackHookResult,
  AwardXpResult,
  CharacterDefinition,
  CharacterState,
  CombatActionType,
  CombatModifierContext,
  ConcreteActionType,
  ConsumeFreeActionResult,
  CoreSurvivorId,
  DangerLevel,
  DefenseModifierContext,
  GlossarySkillDefinition,
  MovementModifierContext,
  PendingSkillChoice,
  PressureState,
  SelectTierSkillResult,
  SkillCategory,
  SkillDefinition,
  SkillEffect,
  SkillId,
  SkillSelectionErrorCode,
  SkillTierWithChoice,
  SkillTrigger,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
  SurvivorCombatModifiers,
  SurvivorDefenseModifiers,
  SurvivorFreeActionPool,
  SurvivorMovementModifiers,
  SurvivorSearchModifiers,
  SurvivorSkillTree,
  TypedFreeActionKind,
  TypedFreeActionSlot,
} from "./types.ts";

export {
  awardCharacterXp,
  computeDangerLevel,
  createCharacterState,
  createPressureState,
  DANGER_THRESHOLDS,
  getSkillsForTrigger,
  getUnlockedSkills,
  isDangerAtLeast,
  recordLightLost,
} from "./characters.ts";

export {
  ALL_SKILL_IDS,
  getSkillMetadata,
  isKnownSkillId,
  SKILL_REGISTRY,
} from "./skills-registry.ts";

export {
  CORE_SURVIVOR_DEFINITIONS,
  CORE_SURVIVOR_IDS,
  CORE_SURVIVOR_SKILL_TREES,
  getCoreSurvivorSkillTree,
  getTierSkillOptions,
  isCoreSurvivorId,
} from "./core-survivors.ts";

export {
  awardSurvivorXp,
  computeTypedFreeActionsFromSkills,
  createSurvivorState,
  getDangerLevelForXp,
  selectTierSkill,
  startSurvivorTurn,
} from "./progression.ts";

export {
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
  resolveAfterAttackHook,
  resolveSpecialSkillAction,
} from "./resolvers.ts";
