import {
  deserializeSoloMatch,
  serializeSoloMatch,
  type SoloMatchState,
} from '../../../../../packages/engine/singleplayer/index.ts'

export const SOLO_STORAGE_KEY = 'vigilia:solo-match:v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SavedSoloMatchSummary {
  readonly state: SoloMatchState
  readonly savedAt: string
}

export interface SoloPartyPreset {
  readonly id: string
  readonly label: string
  readonly count: number
  readonly characterIds: readonly string[]
}

export const SOLO_PARTY_PRESETS: readonly SoloPartyPreset[] = [
  { id: 'solo-1', label: 'Solo (1)', count: 1, characterIds: ['clovis'] },
  { id: 'duo-2', label: 'Dupla (2)', count: 2, characterIds: ['clovis', 'nelly'] },
  { id: 'trio-3', label: 'Trio (3)', count: 3, characterIds: ['clovis', 'nelly', 'baldric'] },
  {
    id: 'squad-4',
    label: 'Esquadrão (4)',
    count: 4,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann'],
  },
  {
    id: 'full-6',
    label: 'Companhia (6)',
    count: 6,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann', 'samson', 'silas'],
  },
]

function resolveStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) return explicit
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage
  }
  return null
}

export function saveSoloMatch(
  state: SoloMatchState,
  storage?: StorageLike | null,
  savedAt = new Date().toISOString(),
): boolean {
  const store = resolveStorage(storage)
  if (!store) return false
  try {
    const serialized = serializeSoloMatch(state, savedAt)
    store.setItem(SOLO_STORAGE_KEY, serialized)
    return true
  } catch {
    return false
  }
}

export function loadSoloMatch(storage?: StorageLike | null): SavedSoloMatchSummary | null {
  const store = resolveStorage(storage)
  if (!store) return null
  try {
    const raw = store.getItem(SOLO_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { savedAt?: unknown }
    const state = deserializeSoloMatch(raw)
    return {
      state,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    }
  } catch {
    return null
  }
}

export function clearSoloMatch(storage?: StorageLike | null): void {
  const store = resolveStorage(storage)
  if (!store) return
  try {
    store.removeItem(SOLO_STORAGE_KEY)
  } catch {
    // ignora erros de storage indisponível
  }
}

export function toggleSoloCharacterSelection(
  currentIds: readonly string[],
  characterId: string,
  maxCharacters = 6,
): readonly string[] {
  const exists = currentIds.includes(characterId)
  if (exists) {
    if (currentIds.length <= 1) {
      return currentIds
    }
    return currentIds.filter(id => id !== characterId)
  }
  if (currentIds.length >= maxCharacters) {
    return currentIds
  }
  return [...currentIds, characterId]
}
