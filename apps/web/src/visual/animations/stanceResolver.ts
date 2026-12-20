import {
  VISUAL_STATE_TO_CLIP,
  type EquipmentStance,
  type VisualAnimationState,
} from './types.ts'

export const EQUIPMENT_STANCES: readonly EquipmentStance[] = [
  'unarmed',
  'sword_1h',
  'heavy_2h',
  'sword_shield',
  'bow',
  'crossbow',
  'magic',
]

const BOW_IDS: ReadonlySet<string> = new Set([
  'arco-curto',
  'arco-longo',
])

const CROSSBOW_IDS: ReadonlySet<string> = new Set([
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
])

const SHIELD_IDS: ReadonlySet<string> = new Set([
  'escudo',
])

const HEAVY_2H_IDS: ReadonlySet<string> = new Set([
  'martelo',
  'machado-duplo',
])

const SWORD_1H_IDS: ReadonlySet<string> = new Set([
  'espada',
  'espada-curta',
  'adaga',
  'machado',
])

const MAGIC_IDS: ReadonlySet<string> = new Set([
  'grimorio',
  'grimorio-azul',
  'pergaminho',
  'tocha',
  'bilis-de-dragao',
])

/**
 * Resolve a postura de animação (`EquipmentStance`) a partir dos IDs de
 * equipamentos atualmente empunhados. Função pura, determinística e case-insensitive.
 */
export function resolveEquipmentStance(
  equippedItemIds?: readonly string[] | null,
): EquipmentStance {
  if (!equippedItemIds || equippedItemIds.length === 0) {
    return 'unarmed'
  }

  let hasBow = false
  let hasCrossbow = false
  let hasShield = false
  let hasHeavy2h = false
  let hasSword1h = false
  let hasMagic = false

  for (const rawId of equippedItemIds) {
    if (typeof rawId !== 'string') continue
    const id = rawId.trim().toLowerCase()
    if (!id) continue

    if (BOW_IDS.has(id)) hasBow = true
    else if (CROSSBOW_IDS.has(id)) hasCrossbow = true
    else if (SHIELD_IDS.has(id)) hasShield = true
    else if (HEAVY_2H_IDS.has(id)) hasHeavy2h = true
    else if (SWORD_1H_IDS.has(id)) hasSword1h = true
    else if (MAGIC_IDS.has(id)) hasMagic = true
  }

  if (hasBow) return 'bow'
  if (hasCrossbow) return 'crossbow'
  if (hasShield) return 'sword_shield'
  if (hasHeavy2h) return 'heavy_2h'
  if (hasSword1h) return 'sword_1h'
  if (hasMagic) return 'magic'

  return 'unarmed'
}

/**
 * Resolve o melhor nome de clipe disponível para um par `(state, stance)`,
 * seguindo a cadeia de fallback segura compatível com os GLBs antigos e zumbis:
 * 1. `<baseClip>_<stance>`
 * 2. Se `stance === 'sword_shield'`, `<baseClip>_sword_1h`
 * 3. `<baseClip>`
 * 4. Fallbacks existentes (`RUNNING -> andar`, `CASTING/OPENING -> atacar`, `repouso`, primeiro clipe)
 */
export function resolveClipNameForStance(
  state: VisualAnimationState,
  stance: EquipmentStance,
  availableClipNames: Iterable<string>,
): string | null {
  const available = new Set<string>()
  let firstClip: string | null = null

  for (const rawName of availableClipNames) {
    const normalized = rawName.toLowerCase()
    if (firstClip === null) {
      firstClip = normalized
    }
    available.add(normalized)
  }

  if (available.size === 0) {
    return null
  }

  const baseClip = VISUAL_STATE_TO_CLIP[state]
  const stanceClip = `${baseClip}_${stance}`
  if (available.has(stanceClip)) {
    return stanceClip
  }

  if (stance === 'sword_shield') {
    const sword1hClip = `${baseClip}_sword_1h`
    if (available.has(sword1hClip)) {
      return sword1hClip
    }
  }

  if (available.has(baseClip)) {
    return baseClip
  }

  if (state === 'RUNNING' && available.has('andar')) return 'andar'
  if (state === 'CASTING' && available.has('atacar')) return 'atacar'
  if (state === 'OPENING' && available.has('atacar')) return 'atacar'
  if (available.has('repouso')) return 'repouso'

  return firstClip
}
