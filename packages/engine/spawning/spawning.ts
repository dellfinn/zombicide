import type {
  SpawnedEnemyRecord,
  SpawnEvent,
  SpawnRequest,
  SpawnResult,
  SpawnState,
} from "./types.ts";

/**
 * Resolve reforços por tipo respeitando o estoque finito de miniaturas.
 * Nunca cria cópias extras além de `available`.
 */
// oxlint-disable-next-line max-lines-per-function -- resolução atômica de spawn com políticas de estoque finito
export function resolveSpawn(state: SpawnState, request: SpawnRequest): SpawnResult {
  const policy = request.exhaustionPolicy ?? "partial_and_extra_activation";

  if (!Number.isInteger(request.count) || request.count < 0) {
    return {
      ok: false,
      state,
      requested: request.count,
      spawnedCount: 0,
      shortage: 0,
      extraActivationTriggered: false,
      spawnedEnemies: [],
      errorCode: "INVALID_COUNT",
      errorMessage: `Quantidade de reforço inválida: ${request.count}.`,
      events: [],
    };
  }

  if (!Object.hasOwn(state.pools, request.typeId)) {
    return {
      ok: false,
      state,
      requested: request.count,
      spawnedCount: 0,
      shortage: request.count,
      extraActivationTriggered: false,
      spawnedEnemies: [],
      errorCode: "UNKNOWN_ENEMY_TYPE",
      errorMessage: `Tipo de inimigo desconhecido: "${request.typeId}".`,
      events: [],
    };
  }

  const pool = state.pools[request.typeId];
  if (request.count === 0) {
    return {
      ok: true,
      state,
      requested: 0,
      spawnedCount: 0,
      shortage: 0,
      extraActivationTriggered: false,
      spawnedEnemies: [],
      events: [],
    };
  }

  const shortage = Math.max(0, request.count - pool.available);
  if (shortage > 0 && policy === "reject") {
    return {
      ok: false,
      state,
      requested: request.count,
      spawnedCount: 0,
      shortage,
      extraActivationTriggered: false,
      spawnedEnemies: [],
      errorCode: "INSUFFICIENT_STOCK",
      errorMessage: `Estoque insuficiente para "${request.typeId}": pedido ${request.count}, disponível ${pool.available}.`,
      events: [
        {
          type: "SPAWN_SHORTAGE",
          typeId: request.typeId,
          zoneId: request.zoneId,
          requested: request.count,
          spawned: 0,
          missing: shortage,
          policy,
        },
      ],
    };
  }

  const toSpawn = Math.min(request.count, pool.available);
  const spawnedEnemies: SpawnedEnemyRecord[] = [];
  const events: SpawnEvent[] = [];
  let seq = state.nextSequenceByType[request.typeId] ?? 1;

  for (let i = 0; i < toSpawn; i++) {
    const enemy: SpawnedEnemyRecord = {
      id: `${request.typeId}#${seq}`,
      typeId: request.typeId,
      zoneId: request.zoneId,
    };
    seq++;
    spawnedEnemies.push(enemy);
    events.push({
      type: "ENEMY_CREATED",
      enemyId: enemy.id,
      typeId: enemy.typeId,
      zoneId: enemy.zoneId,
    });
  }

  let extraActivationTriggered = false;
  if (shortage > 0) {
    events.push({
      type: "SPAWN_SHORTAGE",
      typeId: request.typeId,
      zoneId: request.zoneId,
      requested: request.count,
      spawned: toSpawn,
      missing: shortage,
      policy,
    });
    if (policy === "partial_and_extra_activation") {
      extraActivationTriggered = true;
      events.push({
        type: "EXTRA_ACTIVATION_TRIGGERED",
        typeId: request.typeId,
        reason: "STOCK_EXHAUSTED",
      });
    }
  }

  const nextState: SpawnState = {
    pools: {
      ...state.pools,
      [request.typeId]: {
        ...pool,
        available: pool.available - toSpawn,
        onBoard: pool.onBoard + toSpawn,
      },
    },
    enemies: [...state.enemies, ...spawnedEnemies],
    nextSequenceByType: {
      ...state.nextSequenceByType,
      [request.typeId]: seq,
    },
  };

  return {
    ok: true,
    state: nextState,
    requested: request.count,
    spawnedCount: toSpawn,
    shortage,
    extraActivationTriggered,
    spawnedEnemies,
    events,
  };
}
