export type DangerLevel = 'blue' | 'yellow' | 'orange' | 'red'

export type SkillTrigger =
  | 'before_move'
  | 'after_move'
  | 'before_attack'
  | 'after_attack'
  | 'before_damage'
  | 'after_damage'
  | 'on_interact'
  | 'on_equip'
  | 'on_turn_start'
  | 'on_turn_end'

export interface SkillEffect {
  readonly kind:
    | 'bonus_actions'
    | 'bonus_dice'
    | 'accuracy_modifier'
    | 'free_move'
    | 'damage_reduction'
  readonly value: number
}

export interface SkillDefinition {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly trigger: SkillTrigger
  readonly unlockAt: DangerLevel
  readonly effect: SkillEffect
  readonly priority?: number
}

export interface CharacterDefinition {
  readonly id: string
  readonly name: string
  readonly maxHealth: number
  readonly baseActionsPerTurn: number
  readonly startingItemIds: readonly string[]
  readonly skills: readonly SkillDefinition[]
}

export interface CharacterState {
  readonly characterId: string
  readonly controllerId: string
  readonly zoneId: string
  readonly health: number
  readonly maxHealth: number
  readonly xp: number
  readonly dangerLevel: DangerLevel
  readonly actionsRemaining: number
  readonly unlockedSkillIds: readonly string[]
  readonly conditions: readonly string[]
  readonly pressureLevel: number
}

export interface PressureState {
  readonly level: number
  readonly lightsLost: number
  readonly scenarioId: string
}
