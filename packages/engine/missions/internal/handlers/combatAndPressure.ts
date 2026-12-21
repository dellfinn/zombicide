import { getZone } from "../../../navigation/index.ts";
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionState,
} from "../../types.ts";
import { DEFAULT_NECROMANCER_SPAWN_LIMIT } from "../state.ts";

export function handleRecordEnemyKill(
  state: MissionState,
  command: Extract<MissionCommand, { type: "RECORD_ENEMY_KILL" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const xpGained = command.xpGained ?? (command.enemyType === "abomination" ? 5 : 1);
  const prevKills = state.killedEnemiesByType ?? {};
  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          xp: (survivor.xp ?? 0) + xpGained,
        },
      },
      killedEnemiesByType: {
        ...prevKills,
        [command.enemyType]: (prevKills[command.enemyType] ?? 0) + 1,
      },
    },
    events: [],
  };
}

export function handleRecordSurvivorXp(
  state: MissionState,
  command: Extract<MissionCommand, { type: "RECORD_SURVIVOR_XP" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          xp: Math.max(0, (survivor.xp ?? 0) + command.xpDelta),
        },
      },
    },
    events: [],
  };
}

export function handleUpdateTeamFood(
  state: MissionState,
  command: Extract<MissionCommand, { type: "UPDATE_TEAM_FOOD" }>,
): MissionCommandResult {
  return {
    ok: true,
    state: {
      ...state,
      teamFoodCards: { ...command.foodCounts },
    },
    events: [],
  };
}

export function handleSetZoneZombieCount(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "SET_ZONE_ZOMBIE_COUNT" }>,
): MissionCommandResult {
  if (!getZone(definition.graph, command.zoneId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_ZONE",
      errorMessage: `Zona "${command.zoneId}" não existe.`,
      events: [],
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      zombieCountByZone: {
        ...state.zombieCountByZone,
        [command.zoneId]: Math.max(0, command.count),
      },
    },
    events: [],
  };
}

export function handleConsolidateSpawnZones(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "CONSOLIDATE_SPAWN_ZONES" }>,
): MissionCommandResult {
  for (const z of command.spawnZones) {
    if (!getZone(definition.graph, z)) {
      return {
        ok: false,
        state,
        errorCode: "INVALID_ZONE",
        errorMessage: `Zona de spawn "${z}" não existe no grafo.`,
        events: [],
      };
    }
  }
  return {
    ok: true,
    state: {
      ...state,
      activeSpawnZones: [...command.spawnZones],
      activeSpawnTokenCount: command.spawnZones.length,
    },
    events: [],
  };
}

export function handleTriggerDragonFire(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "TRIGGER_DRAGON_FIRE" }>,
): MissionCommandResult {
  const survivor = Object.hasOwn(state.survivors, command.survivorId)
    ? state.survivors[command.survivorId]
    : undefined;
  if (!survivor || !survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  if (!getZone(definition.graph, command.zoneId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_ZONE",
      errorMessage: `Zona "${command.zoneId}" não existe.`,
      events: [],
    };
  }
  const existing = state.dragonFireZones ?? [];
  return {
    ok: true,
    state: {
      ...state,
      dragonFireZones: existing.includes(command.zoneId) ? existing : [...existing, command.zoneId],
    },
    events: [
      {
        type: "DRAGON_FIRE_TRIGGERED",
        survivorId: survivor.id,
        zoneId: command.zoneId,
      },
    ],
  };
}

export function handleRecordNecromancerEscape(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "RECORD_NECROMANCER_ESCAPE" }>,
): MissionCommandResult {
  const totalSpawnTokens = command.totalSpawnTokensOnBoard ?? state.activeSpawnTokenCount ?? 0;
  const spawnLimit =
    state.necromancerEscapeSpawnLimit ??
    definition.necromancerEscapeSpawnLimit ??
    DEFAULT_NECROMANCER_SPAWN_LIMIT;
  return {
    ok: true,
    state: {
      ...state,
      activeSpawnTokenCount: totalSpawnTokens,
      necromancerEscaped: true,
    },
    events: [
      {
        type: "NECROMANCER_ESCAPED",
        totalSpawnTokensOnBoard: totalSpawnTokens,
        spawnTokenLimit: spawnLimit,
      },
    ],
  };
}

export function handleMarkSurvivorDead(
  state: MissionState,
  command: Extract<MissionCommand, { type: "MARK_SURVIVOR_DEAD" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          alive: false,
        },
      },
    },
    events: [],
  };
}
