import type {
  EnemyTypeId,
  MiniaturePoolEntry,
  PoolConservationResult,
  SpawnState,
} from "./types.ts";

export function createSpawnState(
  initialCountsByType: Readonly<Record<EnemyTypeId, number>>,
): SpawnState {
  const pools: Record<EnemyTypeId, MiniaturePoolEntry> = {};
  const nextSequenceByType: Record<EnemyTypeId, number> = {};

  for (const [typeId, total] of Object.entries(initialCountsByType)) {
    if (!Number.isInteger(total) || total < 0) {
      throw new Error(`Estoque inicial inválido para "${typeId}": ${total}`);
    }
    pools[typeId] = {
      typeId,
      initialTotal: total,
      available: total,
      onBoard: 0,
      specialReserve: 0,
      permanentlyRemoved: 0,
    };
    nextSequenceByType[typeId] = 1;
  }

  return {
    pools,
    enemies: [],
    nextSequenceByType,
  };
}

export function checkPoolConservation(state: SpawnState): PoolConservationResult {
  const violations: string[] = [];

  for (const [typeId, entry] of Object.entries(state.pools)) {
    const { initialTotal, available, onBoard, specialReserve, permanentlyRemoved } = entry;
    if (available < 0 || onBoard < 0 || specialReserve < 0 || permanentlyRemoved < 0) {
      violations.push(`Tipo "${typeId}" possui contagem negativa.`);
    }
    const sum = available + onBoard + specialReserve + permanentlyRemoved;
    if (sum !== initialTotal) {
      violations.push(
        `Tipo "${typeId}" violou conservação: soma=${sum} !== inicial=${initialTotal}.`,
      );
    }
    const actualOnBoard = state.enemies.filter((e) => e.typeId === typeId).length;
    if (actualOnBoard !== onBoard) {
      violations.push(
        `Tipo "${typeId}" diverge do campo: registros=${actualOnBoard} !== onBoard=${onBoard}.`,
      );
    }
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

export function returnSpawnedEnemyToReserve(state: SpawnState, enemyId: string): SpawnState {
  const idx = state.enemies.findIndex((e) => e.id === enemyId);
  if (idx < 0) return state;

  const enemy = state.enemies[idx];
  if (!Object.hasOwn(state.pools, enemy.typeId)) return state;
  const pool = state.pools[enemy.typeId];
  if (pool.onBoard <= 0) return state;

  return {
    ...state,
    enemies: [...state.enemies.slice(0, idx), ...state.enemies.slice(idx + 1)],
    pools: {
      ...state.pools,
      [enemy.typeId]: {
        ...pool,
        onBoard: pool.onBoard - 1,
        available: pool.available + 1,
      },
    },
  };
}

export function removeSpawnedEnemyPermanently(state: SpawnState, enemyId: string): SpawnState {
  const idx = state.enemies.findIndex((e) => e.id === enemyId);
  if (idx < 0) return state;

  const enemy = state.enemies[idx];
  if (!Object.hasOwn(state.pools, enemy.typeId)) return state;
  const pool = state.pools[enemy.typeId];
  if (pool.onBoard <= 0) return state;

  return {
    ...state,
    enemies: [...state.enemies.slice(0, idx), ...state.enemies.slice(idx + 1)],
    pools: {
      ...state.pools,
      [enemy.typeId]: {
        ...pool,
        onBoard: pool.onBoard - 1,
        permanentlyRemoved: pool.permanentlyRemoved + 1,
      },
    },
  };
}
