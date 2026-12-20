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

export interface StudioEquipmentOption {
  readonly id: EquipmentAssetId
  readonly label: string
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

const EQUIPMENT_LABELS: Readonly<Record<EquipmentAssetId, string>> = {
  adaga: 'Adaga',
  agua: 'Água',
  'arco-curto': 'Arco Curto',
  'arco-longo': 'Arco Longo',
  'armadura-de-couro': 'Armadura de Couro',
  'armadura-de-placas': 'Armadura de Placas',
  besta: 'Besta',
  'besta-de-mao': 'Besta de Mão',
  'besta-de-repeticao': 'Besta de Repetição',
  'besta-orc': 'Besta Orc',
  'bilis-de-dragao': 'Bilis de Dragão',
  'carne-seca': 'Carne Seca',
  'cota-de-malha': 'Cota de Malha',
  escudo: 'Escudo',
  espada: 'Espada',
  'espada-curta': 'Espada Curta',
  'espada-longa': 'Espada Longa',
  flecha: 'Flecha',
  grimorio: 'Grimório',
  'grimorio-azul': 'Grimório Azul',
  macas: 'Maçãs',
  machado: 'Machado',
  'machado-duplo': 'Machado Duplo',
  martelo: 'Martelo',
  pao: 'Pão',
  pergaminho: 'Pergaminho',
  'pergaminho-encantamento': 'Pergaminho de Encantamento',
  'pergaminho-feitico': 'Pergaminho de Feitiço',
  suprimentos: 'Suprimentos',
  tocha: 'Tocha',
  virote: 'Virote',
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

export const STUDIO_EQUIPMENT_OPTIONS: readonly StudioEquipmentOption[] = (
  Object.keys(EQUIPMENT_MANIFEST) as EquipmentAssetId[]
)
  .map((id) => ({
    id,
    label: EQUIPMENT_LABELS[id] ?? id,
  }))
  .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))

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
