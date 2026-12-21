import { CORE_DEFAULT_TILE_SIZE, CORE_MINIATURE_BASE_Y } from "./coreArchetypes.ts";
import type {
  EnemyDefinitionLike,
  EnemyVisualInstance,
  OccupiedSlot,
  ZoneWorldBounds,
} from "./types";

export const SAMPLE_ENEMY_DEFINITIONS: Readonly<Record<string, EnemyDefinitionLike>> = {
  walker: {
    typeId: "walker",
    name: "Caminhante",
    actionsPerActivation: 1,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  runner: {
    typeId: "runner",
    name: "Corredor",
    actionsPerActivation: 2,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  fatty: {
    typeId: "fatty",
    name: "Balofo",
    actionsPerActivation: 1,
    damage: 1,
    armor: 1,
    maxHealth: 2,
  },
  necromancer: {
    typeId: "necromancer",
    name: "Necromante",
    actionsPerActivation: 1,
    damage: 1,
    armor: 0,
    maxHealth: 1,
  },
  abomination: {
    typeId: "abomination",
    name: "Abominação",
    actionsPerActivation: 1,
    damage: 2,
    armor: 2,
    maxHealth: 3,
  },
};

export const SAMPLE_ZONE_BOUNDS: Readonly<Record<string, ZoneWorldBounds>> = {
  "zone-center": {
    zoneId: "zone-center",
    tileId: "tile-1R",
    center: [0, CORE_MINIATURE_BASE_Y, 0],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
  "zone-north": {
    zoneId: "zone-north",
    tileId: "tile-2R",
    center: [0, CORE_MINIATURE_BASE_Y, -CORE_DEFAULT_TILE_SIZE],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
  "zone-east": {
    zoneId: "zone-east",
    tileId: "tile-3R",
    center: [CORE_DEFAULT_TILE_SIZE, CORE_MINIATURE_BASE_Y, 0],
    width: CORE_DEFAULT_TILE_SIZE,
    depth: CORE_DEFAULT_TILE_SIZE,
  },
};

export const SAMPLE_SURVIVOR_SLOTS: Readonly<Record<string, readonly OccupiedSlot[]>> = {
  "zone-center": [
    { id: "survivor-clovis", position: [-0.9, CORE_MINIATURE_BASE_Y, 0.9], radius: 0.42 },
    { id: "survivor-ann", position: [0.9, CORE_MINIATURE_BASE_Y, 0.9], radius: 0.42 },
  ],
};

export function createFixtureHorde(zoneId: string, count: number): readonly EnemyVisualInstance[] {
  const cycle = [
    "walker",
    "walker",
    "runner",
    "fatty",
    "walker",
    "necromancer",
    "abomination",
  ] as const;
  const result: EnemyVisualInstance[] = [];

  for (let i = 0; i < count; i += 1) {
    const typeId =
      i === 0 && count >= 12
        ? "abomination"
        : i === 1 && count >= 5
          ? "necromancer"
          : cycle[i % cycle.length];

    result.push({
      id: `enemy-${zoneId}-${String(i + 1).padStart(2, "0")}`,
      typeId,
      zoneId,
      health: SAMPLE_ENEMY_DEFINITIONS[typeId]?.maxHealth ?? 1,
      maxHealth: SAMPLE_ENEMY_DEFINITIONS[typeId]?.maxHealth ?? 1,
      visualState: i === 0 ? "targeted" : "idle",
      isTargeted: i === 0,
    });
  }

  return result;
}
