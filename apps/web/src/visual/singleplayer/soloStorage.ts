import { getScenarioSpec } from "../../../../../packages/engine/scenarios/index.ts";
import {
  deserializeSoloMatch,
  serializeSoloMatch,
  type SoloMatchState,
} from "../../../../../packages/engine/singleplayer/index.ts";

export const SOLO_STORAGE_KEY = "vigilia:solo-match:v2";

export const LEGACY_SOLO_STORAGE_KEYS = ["vigilia:solo-match:v1"] as const;

const CANONICAL_3X3_LOCAL_ZONE_IDS = ["nw", "n", "ne", "w", "c", "e", "sw", "s", "se"] as const;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SavedSoloMatchSummary {
  readonly state: SoloMatchState;
  readonly savedAt: string;
}

export interface SoloPartyPreset {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly characterIds: readonly string[];
}

export const SOLO_PARTY_PRESETS: readonly SoloPartyPreset[] = [
  { id: "solo-1", label: "Solo (1)", count: 1, characterIds: ["clovis"] },
  { id: "duo-2", label: "Dupla (2)", count: 2, characterIds: ["clovis", "nelly"] },
  { id: "trio-3", label: "Trio (3)", count: 3, characterIds: ["clovis", "nelly", "baldric"] },
  {
    id: "squad-4",
    label: "Esquadrão (4)",
    count: 4,
    characterIds: ["clovis", "nelly", "baldric", "ann"],
  },
  {
    id: "full-6",
    label: "Companhia (6)",
    count: 6,
    characterIds: ["clovis", "nelly", "baldric", "ann", "samson", "silas"],
  },
];

function resolveStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) return explicit;
  if (typeof window !== "undefined") {
    return window.localStorage;
  }
  return null;
}

function clearLegacySoloStorageKeys(store: StorageLike): void {
  for (const legacyKey of LEGACY_SOLO_STORAGE_KEYS) {
    try {
      store.removeItem(legacyKey);
    } catch {
      // ignora erros de storage indisponível
    }
  }
}

function extractSavedAt(raw: string): string {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed === "object" && parsed !== null && "savedAt" in parsed) {
    const value = (parsed as { savedAt?: unknown }).savedAt;
    if (typeof value === "string") return value;
  }
  return "";
}

export function isSoloMatchCompatibleWith3x3Grid(state: SoloMatchState): boolean {
  const placements = state.match.board.placements;
  const zones = state.match.navigation.graph.zones;
  const zonesLayout = state.match.board.zonesLayout;
  if (placements.length === 0) {
    return false;
  }
  for (const placed of placements) {
    for (const localId of CANONICAL_3X3_LOCAL_ZONE_IDS) {
      const zoneId = `${placed.tileInstanceId}:${localId}`;
      if (!(zoneId in zones) || !(zoneId in zonesLayout)) {
        return false;
      }
    }
  }
  try {
    const spec = getScenarioSpec(state.match.scenarioNumber);
    if (placements.length !== spec.board.placements.length) {
      return false;
    }
    for (let i = 0; i < placements.length; i += 1) {
      const saved = placements[i];
      const expected = spec.board.placements[i];
      if (
        saved.tileInstanceId !== expected.tileInstanceId ||
        saved.tileDefId !== expected.tileDefId ||
        saved.col !== expected.col ||
        saved.row !== expected.row ||
        saved.rotation !== expected.rotation
      ) {
        return false;
      }
    }
  } catch {
    return false;
  }
  return true;
}

export function saveSoloMatch(
  state: SoloMatchState,
  storage?: StorageLike | null,
  savedAt = new Date().toISOString(),
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    const serialized = serializeSoloMatch(state, savedAt);
    store.setItem(SOLO_STORAGE_KEY, serialized);
    clearLegacySoloStorageKeys(store);
    return true;
  } catch {
    return false;
  }
}

export function loadSoloMatch(storage?: StorageLike | null): SavedSoloMatchSummary | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  clearLegacySoloStorageKeys(store);
  try {
    const raw = store.getItem(SOLO_STORAGE_KEY);
    if (raw === null || raw.length === 0) return null;
    const savedAt = extractSavedAt(raw);
    const state = deserializeSoloMatch(raw);
    if (!isSoloMatchCompatibleWith3x3Grid(state)) {
      store.removeItem(SOLO_STORAGE_KEY);
      return null;
    }
    return { state, savedAt };
  } catch {
    try {
      store.removeItem(SOLO_STORAGE_KEY);
    } catch {
      // ignora erros de storage indisponível
    }
    return null;
  }
}

export function clearSoloMatch(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(SOLO_STORAGE_KEY);
  } catch {
    // ignora erros de storage indisponível
  }
  clearLegacySoloStorageKeys(store);
}

export function toggleSoloCharacterSelection(
  currentIds: readonly string[],
  characterId: string,
  maxCharacters = 6,
): readonly string[] {
  const exists = currentIds.includes(characterId);
  if (exists) {
    if (currentIds.length <= 1) {
      return currentIds;
    }
    return currentIds.filter((id) => id !== characterId);
  }
  if (currentIds.length >= maxCharacters) {
    return currentIds;
  }
  return [...currentIds, characterId];
}
