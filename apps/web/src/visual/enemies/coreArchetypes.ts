import type { EnemyArchetype, EnemyVisualSpec, QuarterTurn } from "./types";
import { DEFAULT_TILE_SIZE, DEFAULT_TILE_THICKNESS } from "../boardScale.ts";

export const CORE_DEFAULT_TILE_SIZE = DEFAULT_TILE_SIZE;
export const CORE_DEFAULT_TILE_THICKNESS = DEFAULT_TILE_THICKNESS;
export const CORE_MINIATURE_BASE_Y = 0;

export const DEFAULT_MAX_VISIBLE_MINIATURES = 8;
export const DEFAULT_CROWD_THRESHOLD = 6;
export const DEFAULT_ZONE_MARGIN = 0.24;
export const DEFAULT_SLOT_PADDING = 0.06;

export function quarterTurnToRadians(rotation: QuarterTurn): number {
  const rad = -(rotation * Math.PI) / 180;
  return Object.is(rad, -0) ? 0 : rad;
}

export const ENEMY_ARCHETYPE_SPECS: Readonly<Record<EnemyArchetype, EnemyVisualSpec>> = {
  walker: {
    archetype: "walker",
    label: "Caminhante",
    shortLabel: "Cam",
    scale: 1.0,
    baseRadius: 0.26,
    baseHeight: 0.08,
    bodyHeight: 0.74,
    shoulderWidth: 0.3,
    priority: 10,
    palette: {
      baseRing: "#9e2a2b",
      plinth: "#23262b",
      skin: "#8b9970",
      garment: "#5a242b",
      accent: "#4a3a2f",
      eyeGlow: "#ff4b2b",
      targetHighlight: "#ffb703",
    },
  },
  runner: {
    archetype: "runner",
    label: "Corredor",
    shortLabel: "Cor",
    scale: 0.92,
    baseRadius: 0.23,
    baseHeight: 0.07,
    bodyHeight: 0.65,
    shoulderWidth: 0.26,
    priority: 20,
    palette: {
      baseRing: "#d97706",
      plinth: "#252320",
      skin: "#9ca876",
      garment: "#4d3321",
      accent: "#8a5228",
      eyeGlow: "#ffbe0b",
      targetHighlight: "#ffe066",
    },
  },
  fatty: {
    archetype: "fatty",
    label: "Balofo",
    shortLabel: "Bal",
    scale: 1.24,
    baseRadius: 0.32,
    baseHeight: 0.09,
    bodyHeight: 0.86,
    shoulderWidth: 0.44,
    priority: 30,
    palette: {
      baseRing: "#6b705c",
      plinth: "#272622",
      skin: "#7b8a65",
      garment: "#3d332a",
      accent: "#7f5539",
      eyeGlow: "#c9e265",
      targetHighlight: "#ffb703",
    },
  },
  necromancer: {
    archetype: "necromancer",
    label: "Necromante",
    shortLabel: "Nec",
    scale: 1.15,
    baseRadius: 0.28,
    baseHeight: 0.09,
    bodyHeight: 0.94,
    shoulderWidth: 0.32,
    priority: 40,
    palette: {
      baseRing: "#7c3aed",
      plinth: "#241e2e",
      skin: "#b3bcc4",
      garment: "#2b1c3f",
      accent: "#a855f7",
      eyeGlow: "#c084fc",
      targetHighlight: "#f5d0fe",
    },
  },
  abomination: {
    archetype: "abomination",
    label: "Abominação",
    shortLabel: "Abo",
    scale: 1.62,
    baseRadius: 0.42,
    baseHeight: 0.11,
    bodyHeight: 1.22,
    shoulderWidth: 0.62,
    priority: 50,
    palette: {
      baseRing: "#7a1026",
      plinth: "#1c181d",
      skin: "#4a353c",
      garment: "#2c1b22",
      accent: "#cfc5b4",
      eyeGlow: "#ff1e42",
      targetHighlight: "#ff758f",
    },
  },
  generic: {
    archetype: "generic",
    label: "Inimigo",
    shortLabel: "Ini",
    scale: 0.98,
    baseRadius: 0.26,
    baseHeight: 0.08,
    bodyHeight: 0.72,
    shoulderWidth: 0.28,
    priority: 5,
    palette: {
      baseRing: "#64748b",
      plinth: "#252930",
      skin: "#8e968a",
      garment: "#3b424d",
      accent: "#6b7280",
      eyeGlow: "#f97316",
      targetHighlight: "#fbbf24",
    },
  },
};

const ARCHETYPE_ALIAS_PATTERNS: ReadonlyArray<{
  readonly archetype: EnemyArchetype;
  readonly tokens: readonly string[];
}> = [
  {
    archetype: "abomination",
    tokens: ["abomination", "abominacao", "abominação", "boss", "monstro", "titan"],
  },
  {
    archetype: "necromancer",
    tokens: ["necromancer", "necromante", "necro", "cultist", "warlock", "ritualist"],
  },
  {
    archetype: "fatty",
    tokens: ["fatty", "balofo", "bruto", "brute", "heavy", "hulk", "gordo"],
  },
  {
    archetype: "runner",
    tokens: ["runner", "corredor", "sprinter", "fast", "wolfz", "hound", "stalker"],
  },
  {
    archetype: "walker",
    tokens: ["walker", "caminhante", "lerdo", "zombie", "zumbi", "shambler", "dead"],
  },
];

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "");
}

export function resolveEnemyArchetype(typeId: string): EnemyArchetype {
  const normalized = normalizeToken(typeId);
  if (normalized.length === 0) return "generic";
  for (const entry of ARCHETYPE_ALIAS_PATTERNS) {
    for (const token of entry.tokens) {
      if (normalized === token || normalized.includes(token)) return entry.archetype;
    }
  }
  return "generic";
}

export function getEnemyVisualSpec(typeId: string): EnemyVisualSpec {
  return ENEMY_ARCHETYPE_SPECS[resolveEnemyArchetype(typeId)];
}

export function compareIdsDeterministically(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function deterministicHash(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.codePointAt(i) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mergeSort<T>(items: readonly T[], compare: (a: T, b: T) => number): T[] {
  if (items.length <= 1) return [...items];
  const mid = Math.floor(items.length / 2);
  const left = mergeSort(items.slice(0, mid), compare);
  const right = mergeSort(items.slice(mid), compare);
  const merged: T[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (compare(left[i], right[j]) <= 0) {
      merged.push(left[i]);
      i += 1;
    } else {
      merged.push(right[j]);
      j += 1;
    }
  }
  while (i < left.length) {
    merged.push(left[i]);
    i += 1;
  }
  while (j < right.length) {
    merged.push(right[j]);
    j += 1;
  }
  return merged;
}
