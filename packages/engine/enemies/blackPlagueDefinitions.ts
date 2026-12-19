import type { EnemyDefinition } from './types.ts'

/**
 * Definições oficiais dos 5 tipos de Zumbis de Zombicide: Black Plague (Manual p. 18, 23, 34).
 *
 * Atenção à regra oficial da Abominação (p. 18, 23):
 * - Causa exatamente 1 Ferimento (damage: 1) e ignora rolagens de Armadura (ignoresArmor: true).
 * - Exige dano mínimo 3 para ser destruída e concede 5 XP.
 * - Abominação e Necromante nunca sofrem Splitting (canSplit: false).
 */
export const BLACK_PLAGUE_ENEMY_DEFINITIONS: Readonly<Record<string, EnemyDefinition>> = {
  walker: {
    typeId: 'walker',
    name: 'Lerdo',
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    rewardXp: 1,
    ignoresArmor: false,
    canSplit: true,
  },
  fatty: {
    typeId: 'fatty',
    name: 'Balofo',
    actionsPerActivation: 1,
    damage: 1,
    armor: 2,
    maxHealth: 2,
    rewardXp: 1,
    ignoresArmor: false,
    canSplit: true,
  },
  runner: {
    typeId: 'runner',
    name: 'Corredor',
    actionsPerActivation: 2,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    rewardXp: 1,
    ignoresArmor: false,
    canSplit: true,
  },
  abomination: {
    typeId: 'abomination',
    name: 'Abominação',
    actionsPerActivation: 1,
    damage: 1,
    armor: 3,
    maxHealth: 3,
    rewardXp: 5,
    ignoresArmor: true,
    canSplit: false,
  },
  necromancer: {
    typeId: 'necromancer',
    name: 'Necromante',
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 1,
    rewardXp: 1,
    ignoresArmor: false,
    canSplit: false,
  },
}

/**
 * Em Black Plague (p. 18, 23), todo ataque de zumbi — inclusive Abominação — causa 1 Wound.
 * A Abominação se diferencia por ignorar rolagens de Armadura.
 */
export function getBlackPlagueZombieDamage(
  typeId: string,
  def?: EnemyDefinition,
): number {
  if (typeId === 'abomination') {
    return 1
  }
  return Math.max(1, def?.damage ?? 1)
}

export function doesZombieIgnoreArmor(
  typeId: string,
  def?: EnemyDefinition,
): boolean {
  if (typeId === 'abomination') {
    return true
  }
  return def?.ignoresArmor === true
}

export function canZombieTypeSplit(
  typeId: string,
  def?: EnemyDefinition,
): boolean {
  if (typeId === 'abomination' || typeId === 'necromancer') {
    return false
  }
  return def?.canSplit !== false
}
