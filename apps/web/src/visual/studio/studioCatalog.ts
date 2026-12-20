import type { CharacterClipName, VisualAnimationState } from '../animations/types.ts'
import { VISUAL_STATE_TO_CLIP } from '../animations/types.ts'
import {
  ENEMY_MANIFEST,
  EQUIPMENT_MANIFEST,
  HERO_MANIFEST,
  type AssetManifestEntry,
  type EquipmentAssetId,
} from '../assets/assetManifest.ts'

export type StudioModelKind = 'hero' | 'enemy'
export type StudioCategoryFilter = 'all' | StudioModelKind
export type StudioCameraPresetId = 'front' | 'isometric' | 'side' | 'back' | 'face'
export type StudioLightingPresetId = 'studio' | 'tabletop' | 'contrast'
export type StudioRightTab = 'inspector' | 'pipeline' | 'simulator'

export type StudioEquipmentCategoryId = 'melee' | 'ranged' | 'magic' | 'defense'

export type StudioEquipmentId =
  | 'adaga'
  | 'espada-curta'
  | 'espada'
  | 'espada-longa'
  | 'machado'
  | 'machado-duplo'
  | 'martelo'
  | 'arco-curto'
  | 'arco-longo'
  | 'besta'
  | 'besta-de-mao'
  | 'besta-de-repeticao'
  | 'besta-orc'
  | 'pergaminho-feitico'
  | 'pergaminho-encantamento'
  | 'pergaminho'
  | 'grimorio'
  | 'grimorio-azul'
  | 'escudo'
  | 'tocha'
  | 'bilis-de-dragao'
  | 'armadura-de-couro'
  | 'cota-de-malha'
  | 'armadura-de-placas'

export type StudioEquipmentStance =
  | 'unarmed'
  | 'sword_1h'
  | 'heavy_2h'
  | 'sword_shield'
  | 'bow'
  | 'crossbow'
  | 'magic'

export interface StudioModelEntry {
  readonly id: string
  readonly label: string
  readonly subtitle: string
  readonly kind: StudioModelKind
  readonly manifest: AssetManifestEntry
  readonly defaultEquipmentIds: readonly string[]
  readonly expectedClips: readonly CharacterClipName[]
}

export interface StudioVisualStateOption {
  readonly state: VisualAnimationState
  readonly label: string
  readonly clipName: CharacterClipName
}

export interface StudioEquipmentCategory {
  readonly id: StudioEquipmentCategoryId
  readonly label: string
}

export interface StudioEquipmentOption {
  readonly id: StudioEquipmentId
  readonly label: string
  readonly category: StudioEquipmentCategoryId
  readonly categoryLabel: string
  readonly fallbackAssetId: EquipmentAssetId
  readonly engineItemId: string
  readonly slotKind: 'hand' | 'armor'
}

export interface StudioEquipmentGroup {
  readonly id: StudioEquipmentCategoryId
  readonly label: string
  readonly options: readonly StudioEquipmentOption[]
}

export interface StudioLoadoutPreset {
  readonly id: string
  readonly label: string
  readonly rightHandItem: StudioEquipmentId | ''
  readonly leftHandItem: StudioEquipmentId | ''
  readonly expectedStance: StudioEquipmentStance
}

export interface WeaponTestAnimationResolution {
  readonly baseClip: CharacterClipName
  readonly resolvedClip: string
  readonly stance: StudioEquipmentStance
}

export interface StudioCameraPreset {
  readonly id: StudioCameraPresetId
  readonly label: string
  readonly position: readonly [number, number, number]
  readonly target: readonly [number, number, number]
}

export interface StudioLightingPreset {
  readonly id: StudioLightingPresetId
  readonly label: string
}

export interface StudioClipInfo {
  readonly name: string
  readonly duration: number
  readonly tracks: number
}

export interface StudioModelTelemetry {
  readonly status: 'loading' | 'loaded' | 'error'
  readonly errorMessage?: string
  readonly clips: readonly StudioClipInfo[]
  readonly meshCount: number
  readonly triangleCount: number
  readonly boneCount: number
  readonly foundBones: readonly string[]
  readonly boundingBox: {
    readonly width: number
    readonly height: number
    readonly depth: number
    readonly minY: number
  } | null
  readonly modelUrl: string
  readonly animationUrl?: string
}

export interface ClipCoverageReport {
  readonly present: readonly CharacterClipName[]
  readonly missing: readonly CharacterClipName[]
  readonly extra: readonly string[]
  readonly coverageRatio: number
}

const HERO_EXPECTED_CLIPS: readonly CharacterClipName[] = [
  'repouso',
  'andar',
  'correr',
  'atacar',
  'dano',
  'morrer',
  'abrir',
  'magia',
]

const ENEMY_EXPECTED_CLIPS: readonly CharacterClipName[] = [
  'repouso',
  'andar',
  'atacar',
  'dano',
  'morrer',
]

const HERO_LABELS: Readonly<Record<string, { label: string; subtitle: string; defaultEquipmentIds: readonly string[] }>> = {
  ann: {
    label: 'Ann',
    subtitle: 'Herói · Sede de Sangue: Corpo a Corpo',
    defaultEquipmentIds: ['espada'],
  },
  baldric: {
    label: 'Baldric',
    subtitle: 'Herói · Conjurador (Explosão de Mana)',
    defaultEquipmentIds: ['grimorio-azul'],
  },
  clovis: {
    label: 'Clovis',
    subtitle: 'Herói · +1 Ação Gratuita de Combate',
    defaultEquipmentIds: ['espada'],
  },
  nelly: {
    label: 'Nelly',
    subtitle: 'Herói · +1 Ação Gratuita de Movimento',
    defaultEquipmentIds: ['adaga'],
  },
  samson: {
    label: 'Samson',
    subtitle: 'Herói · Pele de Ferro',
    defaultEquipmentIds: ['martelo'],
  },
  silas: {
    label: 'Silas',
    subtitle: 'Herói · +1 Ação Gratuita à Distância',
    defaultEquipmentIds: ['arco-curto'],
  },
}

const ENEMY_LABELS: Readonly<Record<string, { label: string; subtitle: string }>> = {
  lerdo: { label: 'Lerdo', subtitle: 'Inimigo Base · Walker' },
  'lerdo-guarda': { label: 'Lerdo (Guarda)', subtitle: 'Variante · Walker' },
  'lerda-touca': { label: 'Lerda (Touca)', subtitle: 'Variante · Walker' },
  'lerda-vestido': { label: 'Lerda (Vestido)', subtitle: 'Variante · Walker' },
  'lerdo-tunica': { label: 'Lerdo (Túnica)', subtitle: 'Variante · Walker' },
  corredor: { label: 'Corredor', subtitle: 'Inimigo Base · Runner' },
  'corredor-esguio': { label: 'Corredor (Esguio)', subtitle: 'Variante · Runner' },
  balofo: { label: 'Balofo', subtitle: 'Inimigo Base · Fatty' },
  'balofo-monge': { label: 'Balofo (Monge)', subtitle: 'Variante · Fatty' },
  abominacao: { label: 'Abominação', subtitle: 'Inimigo Chefe · Abomination' },
  aberracao: { label: 'Aberração', subtitle: 'Variante Chefe · Abomination' },
  necromante: { label: 'Necromante', subtitle: 'Inimigo Especial · Necromancer' },
}

export const STUDIO_EQUIPMENT_CATEGORIES: readonly StudioEquipmentCategory[] = [
  { id: 'melee', label: 'Corpo a corpo' },
  { id: 'ranged', label: 'Arcos & Bestas' },
  { id: 'magic', label: 'Magia & Pergaminhos' },
  { id: 'defense', label: 'Escudo & Itens' },
]

const CATEGORY_LABEL_BY_ID: Readonly<Record<StudioEquipmentCategoryId, string>> = {
  melee: 'Corpo a corpo',
  ranged: 'Arcos & Bestas',
  magic: 'Magia & Pergaminhos',
  defense: 'Escudo & Itens',
}

interface RawEquipmentSpec {
  readonly id: StudioEquipmentId
  readonly label: string
  readonly category: StudioEquipmentCategoryId
  readonly fallbackAssetId: EquipmentAssetId
  readonly engineItemId: string
  readonly slotKind?: 'hand' | 'armor'
}

const RAW_STUDIO_EQUIPMENT_SPECS: readonly RawEquipmentSpec[] = [
  // Corpo a corpo
  { id: 'adaga', label: 'Adaga', category: 'melee', fallbackAssetId: 'adaga', engineItemId: 'dagger' },
  { id: 'espada-curta', label: 'Espada Curta', category: 'melee', fallbackAssetId: 'espada-curta', engineItemId: 'short_sword' },
  { id: 'espada', label: 'Espada', category: 'melee', fallbackAssetId: 'espada', engineItemId: 'sword' },
  { id: 'espada-longa', label: 'Espada Longa', category: 'melee', fallbackAssetId: 'espada', engineItemId: 'great_sword' },
  { id: 'machado', label: 'Machado', category: 'melee', fallbackAssetId: 'machado', engineItemId: 'axe' },
  { id: 'machado-duplo', label: 'Machado Duplo', category: 'melee', fallbackAssetId: 'machado-duplo', engineItemId: 'great_axe' },
  { id: 'martelo', label: 'Martelo', category: 'melee', fallbackAssetId: 'martelo', engineItemId: 'hammer' },
  // Arcos & Bestas
  { id: 'arco-curto', label: 'Arco Curto', category: 'ranged', fallbackAssetId: 'arco-curto', engineItemId: 'short_bow' },
  { id: 'arco-longo', label: 'Arco Longo', category: 'ranged', fallbackAssetId: 'arco-longo', engineItemId: 'longbow' },
  { id: 'besta', label: 'Besta', category: 'ranged', fallbackAssetId: 'besta', engineItemId: 'crossbow' },
  { id: 'besta-de-mao', label: 'Besta de Mão', category: 'ranged', fallbackAssetId: 'besta-de-mao', engineItemId: 'hand_crossbow' },
  { id: 'besta-de-repeticao', label: 'Besta de Repetição', category: 'ranged', fallbackAssetId: 'besta-de-repeticao', engineItemId: 'repeating_crossbow' },
  { id: 'besta-orc', label: 'Besta Orc', category: 'ranged', fallbackAssetId: 'besta-orc', engineItemId: 'orcish_crossbow' },
  // Magia & Pergaminhos
  { id: 'pergaminho-feitico', label: 'Pergaminho de Feitiço', category: 'magic', fallbackAssetId: 'pergaminho', engineItemId: 'fireball' },
  { id: 'pergaminho-encantamento', label: 'Pergaminho de Encantamento', category: 'magic', fallbackAssetId: 'pergaminho', engineItemId: 'healing' },
  { id: 'pergaminho', label: 'Pergaminho', category: 'magic', fallbackAssetId: 'pergaminho', engineItemId: 'healing' },
  { id: 'grimorio', label: 'Grimório', category: 'magic', fallbackAssetId: 'grimorio', engineItemId: 'fireball' },
  { id: 'grimorio-azul', label: 'Grimório Azul', category: 'magic', fallbackAssetId: 'grimorio-azul', engineItemId: 'mana_blast' },
  // Escudo & Itens
  { id: 'escudo', label: 'Escudo', category: 'defense', fallbackAssetId: 'escudo', engineItemId: 'shield' },
  { id: 'tocha', label: 'Tocha', category: 'defense', fallbackAssetId: 'tocha', engineItemId: 'torch' },
  { id: 'bilis-de-dragao', label: 'Bilis de Dragão', category: 'defense', fallbackAssetId: 'bilis-de-dragao', engineItemId: 'dragon_bile' },
  { id: 'armadura-de-couro', label: 'Armadura de Couro', category: 'defense', fallbackAssetId: 'armadura-de-couro', engineItemId: 'leather_armor', slotKind: 'armor' },
  { id: 'cota-de-malha', label: 'Cota de Malha', category: 'defense', fallbackAssetId: 'cota-de-malha', engineItemId: 'chainmail', slotKind: 'armor' },
  { id: 'armadura-de-placas', label: 'Armadura de Placas', category: 'defense', fallbackAssetId: 'armadura-de-placas', engineItemId: 'plate_armor', slotKind: 'armor' },
]

export const STUDIO_EQUIPMENT_OPTIONS: readonly StudioEquipmentOption[] =
  RAW_STUDIO_EQUIPMENT_SPECS.map((spec) => ({
    id: spec.id,
    label: spec.label,
    category: spec.category,
    categoryLabel: CATEGORY_LABEL_BY_ID[spec.category],
    fallbackAssetId: spec.fallbackAssetId,
    engineItemId: spec.engineItemId,
    slotKind: spec.slotKind ?? 'hand',
  }))

export const STUDIO_EQUIPMENT_GROUPS: readonly StudioEquipmentGroup[] =
  STUDIO_EQUIPMENT_CATEGORIES.map((category) => ({
    id: category.id,
    label: category.label,
    options: STUDIO_EQUIPMENT_OPTIONS.filter((opt) => opt.category === category.id),
  }))

const EQUIPMENT_OPTION_BY_ID: Readonly<Record<string, StudioEquipmentOption>> = Object.fromEntries(
  STUDIO_EQUIPMENT_OPTIONS.map((opt) => [opt.id, opt]),
)

export function getStudioEquipmentOption(id: string | null | undefined): StudioEquipmentOption | undefined {
  if (!id) return undefined
  return EQUIPMENT_OPTION_BY_ID[id.trim().toLowerCase()]
}

/**
 * Resolve o ID de asset GLB seguro para o equipamento escolhido no Debug Studio.
 * Usa o ID direto se ele existir no EQUIPMENT_MANIFEST (ex.: quando Task 04 for mesclada),
 * ou recorre ao fallbackAssetId para garantir build e renderização limpos em branches isoladas.
 */
export function resolveStudioEquipmentAssetId(itemId: string): EquipmentAssetId | null {
  const normalized = itemId.trim().toLowerCase()
  if (!normalized) return null
  if (normalized in EQUIPMENT_MANIFEST) {
    return normalized as EquipmentAssetId
  }
  const opt = EQUIPMENT_OPTION_BY_ID[normalized]
  if (opt && opt.fallbackAssetId in EQUIPMENT_MANIFEST) {
    return opt.fallbackAssetId
  }
  return null
}

const SWORD_1H_STUDIO_ITEMS = new Set(['espada', 'espada-curta', 'adaga', 'machado'])
const HEAVY_2H_STUDIO_ITEMS = new Set(['espada-longa', 'martelo', 'machado-duplo'])
const BOW_STUDIO_ITEMS = new Set(['arco-curto', 'arco-longo'])
const CROSSBOW_STUDIO_ITEMS = new Set([
  'besta',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
])
const MAGIC_CAST_STUDIO_ITEMS = new Set([
  'grimorio',
  'grimorio-azul',
  'pergaminho',
  'pergaminho-feitico',
  'pergaminho-encantamento',
])
const MAGIC_STANCE_STUDIO_ITEMS = new Set([
  ...MAGIC_CAST_STUDIO_ITEMS,
  'tocha',
  'bilis-de-dragao',
])

/**
 * Deriva a postura (`EquipmentStance`) para qualquer equipamento do catálogo completo da caixa base,
 * incluindo novos IDs (`espada-longa`, `pergaminho-feitico`, `pergaminho-encantamento`).
 */
export function resolveStudioEquipmentStance(
  equippedItemIds: readonly string[] | undefined,
): StudioEquipmentStance {
  const items = (equippedItemIds ?? [])
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean)

  if (items.length === 0) return 'unarmed'
  if (items.some((id) => CROSSBOW_STUDIO_ITEMS.has(id))) return 'crossbow'
  if (items.some((id) => BOW_STUDIO_ITEMS.has(id))) return 'bow'
  if (items.some((id) => HEAVY_2H_STUDIO_ITEMS.has(id))) return 'heavy_2h'
  if (items.includes('escudo')) return 'sword_shield'
  if (items.some((id) => MAGIC_STANCE_STUDIO_ITEMS.has(id))) return 'magic'
  if (items.some((id) => SWORD_1H_STUDIO_ITEMS.has(id))) return 'sword_1h'
  return 'unarmed'
}

/**
 * Resolve qual clipe de ataque/conjuração deve ser reproduzido ao clicar em
 * "Testar Animação da Arma", priorizando variantes específicas de postura presentes no GLB
 * e fazendo fallback seguro para o clipe base (`magia` ou `atacar`).
 */
export function resolveWeaponTestClip(
  equippedItemIds: readonly string[] | undefined,
  availableClipNames: readonly string[] = [],
): WeaponTestAnimationResolution {
  const items = (equippedItemIds ?? [])
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean)
  const stance = resolveStudioEquipmentStance(items)
  const isSpellcasterLoadout =
    stance === 'magic' && items.some((id) => MAGIC_CAST_STUDIO_ITEMS.has(id))
  const baseClip: CharacterClipName = isSpellcasterLoadout ? 'magia' : 'atacar'

  if (availableClipNames.length === 0) {
    return { baseClip, resolvedClip: baseClip, stance }
  }

  const byLower = new Map(availableClipNames.map((name) => [name.trim().toLowerCase(), name]))
  const candidates: string[] = []

  if (stance !== 'unarmed') {
    candidates.push(`${baseClip}_${stance}`, `${baseClip}-${stance}`)
    if (baseClip === 'magia') {
      candidates.push(`atacar_${stance}`, `atacar-${stance}`)
    }
  }
  candidates.push(baseClip)
  if (baseClip === 'magia') {
    candidates.push('atacar')
  }

  for (const candidate of candidates) {
    const match = byLower.get(candidate)
    if (match) {
      return { baseClip, resolvedClip: match, stance }
    }
  }

  return { baseClip, resolvedClip: baseClip, stance }
}

export const STUDIO_MODELS: readonly StudioModelEntry[] = [
  ...Object.values(HERO_MANIFEST).map((manifest): StudioModelEntry => {
    const info = HERO_LABELS[manifest.id]
    return {
      id: manifest.id,
      label: info?.label ?? manifest.id,
      subtitle: info?.subtitle ?? 'Herói',
      kind: 'hero',
      manifest,
      defaultEquipmentIds: info?.defaultEquipmentIds ?? [],
      expectedClips: HERO_EXPECTED_CLIPS,
    }
  }),
  ...Object.values(ENEMY_MANIFEST).map((manifest): StudioModelEntry => {
    const info = ENEMY_LABELS[manifest.id]
    return {
      id: manifest.id,
      label: info?.label ?? manifest.id,
      subtitle: info?.subtitle ?? 'Inimigo',
      kind: 'enemy',
      manifest,
      defaultEquipmentIds: [],
      expectedClips: ENEMY_EXPECTED_CLIPS,
    }
  }),
]

export const STUDIO_VISUAL_STATES: readonly StudioVisualStateOption[] = [
  { state: 'IDLE', label: 'Repouso', clipName: VISUAL_STATE_TO_CLIP.IDLE },
  { state: 'WALKING', label: 'Andar', clipName: VISUAL_STATE_TO_CLIP.WALKING },
  { state: 'RUNNING', label: 'Correr', clipName: VISUAL_STATE_TO_CLIP.RUNNING },
  { state: 'ATTACKING', label: 'Atacar', clipName: VISUAL_STATE_TO_CLIP.ATTACKING },
  { state: 'CASTING', label: 'Magia', clipName: VISUAL_STATE_TO_CLIP.CASTING },
  { state: 'OPENING', label: 'Abrir', clipName: VISUAL_STATE_TO_CLIP.OPENING },
  { state: 'TAKING_DAMAGE', label: 'Dano', clipName: VISUAL_STATE_TO_CLIP.TAKING_DAMAGE },
  { state: 'DYING', label: 'Morrer', clipName: VISUAL_STATE_TO_CLIP.DYING },
  { state: 'DEAD', label: 'Morto (Final)', clipName: VISUAL_STATE_TO_CLIP.DEAD },
]

export const STUDIO_CAMERA_PRESETS: readonly StudioCameraPreset[] = [
  { id: 'front', label: 'Frontal', position: [0, 1.4, 3.65], target: [0, 0.95, 0] },
  { id: 'isometric', label: 'Mesa 3/4', position: [2.6, 2.35, 2.85], target: [0, 0.85, 0] },
  { id: 'side', label: 'Perfil', position: [3.65, 1.35, 0], target: [0, 0.95, 0] },
  { id: 'back', label: 'Costas', position: [0, 1.4, -3.65], target: [0, 0.95, 0] },
  { id: 'face', label: 'Close-up', position: [0.35, 1.55, 1.35], target: [0, 1.4, 0] },
]

export const STUDIO_LIGHTING_PRESETS: readonly StudioLightingPreset[] = [
  { id: 'studio', label: 'Estúdio' },
  { id: 'tabletop', label: 'Tabuleiro' },
  { id: 'contrast', label: 'Contraste' },
]

export const STUDIO_SPEED_PRESETS = [0.1, 0.25, 0.5, 1, 1.5, 2] as const

export function getStudioModelById(id: string | null | undefined): StudioModelEntry {
  if (id) {
    const normalized = id.trim().toLowerCase()
    const found = STUDIO_MODELS.find((m) => m.id === normalized)
    if (found) return found
  }
  return STUDIO_MODELS[0]
}

export function filterStudioModels(
  models: readonly StudioModelEntry[],
  category: StudioCategoryFilter,
  query: string,
): readonly StudioModelEntry[] {
  const normalizedQuery = query.trim().toLowerCase()
  return models.filter((entry) => {
    if (category !== 'all' && entry.kind !== category) return false
    if (!normalizedQuery) return true
    return (
      entry.id.toLowerCase().includes(normalizedQuery) ||
      entry.label.toLowerCase().includes(normalizedQuery) ||
      entry.subtitle.toLowerCase().includes(normalizedQuery)
    )
  })
}

export function evaluateClipCoverage(
  expectedClips: readonly CharacterClipName[],
  availableClipNames: readonly string[],
): ClipCoverageReport {
  const availableLower = new Set(availableClipNames.map((name) => name.trim().toLowerCase()))
  const expectedLower = new Set<string>(expectedClips)

  const present: CharacterClipName[] = []
  const missing: CharacterClipName[] = []

  for (const clip of expectedClips) {
    if (availableLower.has(clip)) {
      present.push(clip)
    } else {
      missing.push(clip)
    }
  }

  const extra = availableClipNames.filter(
    (name) => !expectedLower.has(name.trim().toLowerCase()),
  )

  const coverageRatio = expectedClips.length > 0 ? present.length / expectedClips.length : 1

  return {
    present,
    missing,
    extra,
    coverageRatio,
  }
}

export function formatTimeSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0.00s'
  return `${seconds.toFixed(2)}s`
}

export function isDebugStudioPath(pathname: string, search = ''): boolean {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase()
  if (normalized === '/studio' || normalized === '/debug/studio' || normalized === '/debug') {
    return true
  }
  if (search) {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
    const studioParam = params.get('studio')
    if (studioParam === '1' || studioParam === 'true') {
      return true
    }
  }
  return false
}

export function parseStudioModelIdFromSearch(search: string): string | null {
  if (!search) return null
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const raw = params.get('modelo') ?? params.get('model')
  if (!raw) return null
  const normalized = raw.trim().toLowerCase()
  return STUDIO_MODELS.some((m) => m.id === normalized) ? normalized : null
}

export function parseStudioTabFromSearch(search: string): StudioRightTab {
  if (!search) return 'inspector'
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const raw = (params.get('aba') ?? params.get('tab') ?? '').trim().toLowerCase()
  if (raw === 'pipeline' || raw === 'qa') return 'pipeline'
  if (raw === 'simulator' || raw === 'simulador' || raw === 'loop' || raw === 'gameplay') {
    return 'simulator'
  }
  return 'inspector'
}

export function buildStudioUrl(modelId?: string, tab: StudioRightTab = 'inspector'): string {
  const params = new URLSearchParams()
  if (modelId) params.set('modelo', modelId)
  if (tab === 'pipeline' || tab === 'simulator') params.set('aba', tab)
  const qs = params.toString()
  return qs ? `/debug/studio?${qs}` : '/debug/studio'
}
