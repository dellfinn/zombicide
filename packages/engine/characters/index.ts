export type {
  CharacterDefinition,
  CharacterState,
  DangerLevel,
  PressureState,
  SkillDefinition,
  SkillEffect,
  SkillTrigger,
} from './types.ts'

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
} from './characters.ts'
