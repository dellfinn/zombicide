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
  'short_bow',
  'longbow',
  'long_bow',
  'bow',
])

const HAND_CROSSBOW_IDS: ReadonlySet<string> = new Set([
  'besta-de-mao',
  'hand_crossbow',
])

const CROSSBOW_IDS: ReadonlySet<string> = new Set([
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
  'crossbow',
  'hand_crossbow',
  'repeating_crossbow',
  'orcish_crossbow',
])

const SHIELD_IDS: ReadonlySet<string> = new Set([
  'escudo',
  'shield',
  'buckler',
])

const GREAT_SWORD_IDS: ReadonlySet<string> = new Set([
  'espada-longa',
  'great_sword',
])

const HAMMER_IDS: ReadonlySet<string> = new Set([
  'martelo',
  'hammer',
  'warhammer',
])

const HEAVY_2H_IDS: ReadonlySet<string> = new Set([
  'martelo',
  'machado-duplo',
  'espada-longa',
  'hammer',
  'warhammer',
  'double_axe',
  'great_axe',
  'great_sword',
])

const DAGGER_IDS: ReadonlySet<string> = new Set([
  'adaga',
  'dagger',
])

const AXE_IDS: ReadonlySet<string> = new Set([
  'machado',
  'axe',
  'battle_axe',
])

const SWORD_1H_IDS: ReadonlySet<string> = new Set([
  'espada',
  'espada-curta',
  'adaga',
  'machado',
  'sword',
  'short_sword',
  'dagger',
  'axe',
  'battle_axe',
])

const TORCH_IDS: ReadonlySet<string> = new Set([
  'tocha',
  'torch',
  'bilis-de-dragao',
  'dragon_bile',
])

const SCROLL_IDS: ReadonlySet<string> = new Set([
  'pergaminho-feitico',
  'pergaminho-encantamento',
  'pergaminho',
  'scroll',
  'fireball',
  'fire_bolt',
  'death_strike',
  'inferno',
  'lightning_bolt',
  'mana_blast',
  'healing',
  'invisibility',
  'repulse',
  'speed',
])

const MAGIC_IDS: ReadonlySet<string> = new Set([
  ...SCROLL_IDS,
  'grimorio',
  'grimorio-azul',
  ...TORCH_IDS,
])

function normalizeEquippedIds(
  equippedItemIds?: readonly string[] | null,
): string[] {
  if (!equippedItemIds || equippedItemIds.length === 0) {
    return []
  }
  const normalized: string[] = []
  for (const rawId of equippedItemIds) {
    if (typeof rawId !== 'string') continue
    const id = rawId.trim().toLowerCase()
    if (id) normalized.push(id)
  }
  return normalized
}

/**
 * Resolve a postura de animação (`EquipmentStance`) a partir dos IDs de
 * equipamentos atualmente empunhados. Função pura, determinística e case-insensitive.
 */
export function resolveEquipmentStance(
  equippedItemIds?: readonly string[] | null,
): EquipmentStance {
  const ids = normalizeEquippedIds(equippedItemIds)
  if (ids.length === 0) {
    return 'unarmed'
  }

  let hasBow = false
  let hasCrossbow = false
  let hasShield = false
  let hasHeavy2h = false
  let hasSword1h = false
  let hasMagic = false

  for (const id of ids) {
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

/**
 * Lista os clipes específicos de sub-armamento candidatos em ordem de prioridade
 * para o par `(state, equippedItemIds)` antes do fallback para `<baseClip>_<stance>`.
 */
function getWeaponSpecificCandidates(
  state: VisualAnimationState,
  ids: readonly string[],
): string[] {
  if (ids.length === 0) return []

  if (state === 'CASTING') {
    const hasScroll = ids.some((id) => SCROLL_IDS.has(id))
    const hasMagic = ids.some((id) => MAGIC_IDS.has(id))
    if (hasScroll) return ['magia_scroll', 'magia_magic']
    if (hasMagic) return ['magia_magic']
    return []
  }

  if (state !== 'ATTACKING') {
    return []
  }

  const hasBow = ids.some((id) => BOW_IDS.has(id))
  if (hasBow) return ['atacar_bow']

  const hasHandCrossbow = ids.some((id) => HAND_CROSSBOW_IDS.has(id))
  const hasCrossbow = ids.some((id) => CROSSBOW_IDS.has(id))
  if (hasHandCrossbow) return ['atacar_hand_crossbow', 'atacar_crossbow']
  if (hasCrossbow) return ['atacar_crossbow']

  const hasShield = ids.some((id) => SHIELD_IDS.has(id))
  if (hasShield) return ['atacar_sword_shield']

  const hasGreatSword = ids.some((id) => GREAT_SWORD_IDS.has(id))
  if (hasGreatSword) return ['atacar_great_sword', 'atacar_heavy_2h']

  const hasHammer = ids.some((id) => HAMMER_IDS.has(id))
  if (hasHammer) return ['atacar_hammer', 'atacar_heavy_2h']

  const hasHeavy2h = ids.some((id) => HEAVY_2H_IDS.has(id))
  if (hasHeavy2h) return ['atacar_heavy_2h']

  const daggerCount = ids.filter((id) => DAGGER_IDS.has(id)).length
  if (daggerCount >= 2) return ['atacar_dual_dagger', 'atacar_dagger']
  if (daggerCount === 1) return ['atacar_dagger']

  const hasAxe = ids.some((id) => AXE_IDS.has(id))
  if (hasAxe) return ['atacar_axe']

  const hasTorch = ids.some((id) => TORCH_IDS.has(id))
  if (hasTorch) return ['atacar_torch', 'atacar_magic']

  return []
}

/**
 * Resolve o clipe de animação priorizando clipes específicos de sub-armamento
 * quando disponíveis (ex.: `atacar_dual_dagger`, `atacar_great_sword`,
 * `atacar_hand_crossbow`, `atacar_axe`, `atacar_hammer`, `atacar_torch`,
 * `magia_scroll`) antes de cair para `<baseClip>_<stance>` e `<baseClip>`,
 * preservando 100% de fallback para zumbis e GLBs legados.
 */
export function resolveWeaponClipName(
  state: VisualAnimationState,
  equippedItemIds: readonly string[] | null | undefined,
  availableClipNames: Iterable<string>,
): string | null {
  const available = new Set<string>()
  for (const rawName of availableClipNames) {
    available.add(rawName.toLowerCase())
  }
  if (available.size === 0) {
    return null
  }

  const ids = normalizeEquippedIds(equippedItemIds)
  const candidates = getWeaponSpecificCandidates(state, ids)
  for (const candidate of candidates) {
    if (available.has(candidate)) {
      return candidate
    }
  }

  const stance = resolveEquipmentStance(ids)
  return resolveClipNameForStance(state, stance, available)
}
