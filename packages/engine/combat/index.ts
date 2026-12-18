export { COMBAT_ERROR_CODES } from './errors.ts'
export type { CombatErrorCode } from './errors.ts'

export type {
  AttackCommand,
  AttackKind,
  AttackResult,
  CombatAttacker,
  CombatEnemy,
  CombatEvent,
  CombatState,
  WeaponProfile,
} from './types.ts'

export { resolveAttack, validateAttack } from './combat.ts'
