import { DEFAULT_PLAYER_COLORS, DEFAULT_TILE_SIZE, SURVIVOR_MODEL_PRESETS } from "./constants";
import type { SurvivorVisualEntry, ZoneWorldBounds } from "./types";

/**
 * Zonas de exemplo compatíveis com o Contrato Compartilhado 3D
 * (peças de 5×5 unidades, topo em Y = 0, centro do tabuleiro em (0, 0, 0)).
 */
export const SAMPLE_ZONE_BOUNDS: Readonly<Record<string, ZoneWorldBounds>> = {
  "tile-1:z0": {
    zoneId: "tile-1:z0",
    tileId: "tile-1",
    center: [-DEFAULT_TILE_SIZE, 0, 0],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "tile-2:z0": {
    zoneId: "tile-2:z0",
    tileId: "tile-2",
    center: [0, 0, 0],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "tile-3:z0": {
    zoneId: "tile-3:z0",
    tileId: "tile-3",
    center: [DEFAULT_TILE_SIZE, 0, 0],
    width: 2.5,
    depth: 2.5,
  },
};

/**
 * Companhia de exemplo baseada nas referências de references/characters/
 * (Clovis, Ann, Nelly, Baldric e Samson).
 */
export const SAMPLE_SURVIVOR_ENTRIES: readonly SurvivorVisualEntry[] = [
  {
    state: {
      entityId: "surv-clovis",
      name: "Clovis",
      shortTag: "CLV",
      controllerId: "player-1",
      zoneId: "tile-2:z0",
      playerColor: DEFAULT_PLAYER_COLORS[0],
      health: 3,
      maxHealth: 3,
      actionsRemaining: 3,
      maxActions: 3,
      dangerLevel: "blue",
      isActiveTurn: true,
      isSelected: true,
      facing: 0,
    },
    model: SURVIVOR_MODEL_PRESETS.clovis,
  },
  {
    state: {
      entityId: "surv-ann",
      name: "Ann",
      shortTag: "ANN",
      controllerId: "player-2",
      zoneId: "tile-2:z0",
      playerColor: DEFAULT_PLAYER_COLORS[1],
      health: 2,
      maxHealth: 3,
      actionsRemaining: 2,
      maxActions: 3,
      dangerLevel: "yellow",
      isActiveTurn: false,
      isSelected: false,
      facing: 90,
    },
    model: SURVIVOR_MODEL_PRESETS.ann,
  },
  {
    state: {
      entityId: "surv-nelly",
      name: "Nelly",
      shortTag: "NLY",
      controllerId: "player-3",
      zoneId: "tile-2:z0",
      playerColor: DEFAULT_PLAYER_COLORS[2],
      health: 1,
      maxHealth: 3,
      actionsRemaining: 0,
      maxActions: 3,
      dangerLevel: "orange",
      isActiveTurn: false,
      isSelected: false,
      facing: 180,
    },
    model: SURVIVOR_MODEL_PRESETS.nelly,
  },
  {
    state: {
      entityId: "surv-baldric",
      name: "Baldric",
      shortTag: "BLD",
      controllerId: "player-4",
      zoneId: "tile-1:z0",
      playerColor: DEFAULT_PLAYER_COLORS[3],
      health: 3,
      maxHealth: 3,
      actionsRemaining: 3,
      maxActions: 3,
      dangerLevel: "blue",
      isActiveTurn: false,
      isSelected: false,
      facing: 270,
    },
    model: SURVIVOR_MODEL_PRESETS.baldric,
  },
  {
    state: {
      entityId: "surv-samson",
      name: "Samson",
      shortTag: "SMS",
      controllerId: "player-5",
      zoneId: "tile-1:z0",
      playerColor: DEFAULT_PLAYER_COLORS[4],
      health: 0,
      maxHealth: 3,
      actionsRemaining: 0,
      maxActions: 3,
      dangerLevel: "red",
      isActiveTurn: false,
      isSelected: false,
      isDefeated: true,
      facing: 0,
    },
    model: SURVIVOR_MODEL_PRESETS.samson,
  },
];

const QUARTER_TURNS: readonly (0 | 90 | 180 | 270)[] = [0, 90, 180, 270];

/**
 * Gera N sobreviventes na mesma zona para validar C02 (aglomeração).
 */
export function createCrowdedZoneFixture(
  count: number,
  zoneId: string = "tile-2:z0",
): readonly SurvivorVisualEntry[] {
  const presetKeys = Object.keys(SURVIVOR_MODEL_PRESETS);
  return Array.from({ length: count }, (_, idx) => {
    const presetKey = presetKeys[idx % presetKeys.length];
    const num = String(idx + 1).padStart(2, "0");
    return {
      state: {
        entityId: `surv-crowd-${num}`,
        name: `Sobrevivente ${num}`,
        shortTag: `S${num}`,
        controllerId: `player-${(idx % 6) + 1}`,
        zoneId,
        playerColor: DEFAULT_PLAYER_COLORS[idx % DEFAULT_PLAYER_COLORS.length],
        health: (idx % 3) + 1,
        maxHealth: 3,
        actionsRemaining: idx % 4,
        maxActions: 3,
        dangerLevel: "blue",
        isActiveTurn: idx === 0,
        isSelected: idx === 1,
        facing: QUARTER_TURNS[idx % 4],
      },
      model: SURVIVOR_MODEL_PRESETS[presetKey],
    };
  });
}
