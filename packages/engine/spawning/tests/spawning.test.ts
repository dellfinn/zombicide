import test from "node:test";
import assert from "node:assert/strict";
import {
  checkPoolConservation,
  createSpawnState,
  removeSpawnedEnemyPermanently,
  resolveSpawn,
  returnSpawnedEnemyToReserve,
} from "../index.ts";

void test("C10: pedido igual ao saldo esgota estoque exatamente sem fabricar cópias", () => {
  const s0 = createSpawnState({ walker: 3, runner: 2 });
  const r = resolveSpawn(s0, { typeId: "walker", zoneId: "z0", count: 3 });

  assert.equal(r.ok, true);
  assert.equal(r.spawnedCount, 3);
  assert.equal(r.shortage, 0);
  assert.equal(r.extraActivationTriggered, false);
  assert.equal(r.state.pools.walker.available, 0);
  assert.equal(r.state.pools.walker.onBoard, 3);
  assert.equal(checkPoolConservation(r.state).valid, true);
});

void test("C10: pedido acima do saldo e estoque zero nunca criam cópias extras e registram esgotamento", () => {
  const s0 = createSpawnState({ walker: 2, fatty: 0 });

  // Pedido acima do saldo (pede 5, há 2) -> cria 2, shortage 3, dispara ativação extra
  const partial = resolveSpawn(s0, {
    typeId: "walker",
    zoneId: "z2",
    count: 5,
    exhaustionPolicy: "partial_and_extra_activation",
  });
  assert.equal(partial.ok, true);
  assert.equal(partial.spawnedCount, 2);
  assert.equal(partial.shortage, 3);
  assert.equal(partial.extraActivationTriggered, true);
  assert.equal(partial.state.pools.walker.available, 0);
  assert.equal(partial.state.pools.walker.onBoard, 2);
  assert.equal(
    partial.events.some((e) => e.type === "SPAWN_SHORTAGE"),
    true,
  );
  assert.equal(
    partial.events.some((e) => e.type === "EXTRA_ACTIVATION_TRIGGERED"),
    true,
  );
  assert.equal(checkPoolConservation(partial.state).valid, true);

  // Estoque zero (fatty: 0) -> cria 0, sem negativos, emite SPAWN_SHORTAGE
  const zero = resolveSpawn(partial.state, {
    typeId: "fatty",
    zoneId: "z2",
    count: 2,
    exhaustionPolicy: "cap_to_available",
  });
  assert.equal(zero.ok, true);
  assert.equal(zero.spawnedCount, 0);
  assert.equal(zero.shortage, 2);
  assert.equal(zero.extraActivationTriggered, false);
  assert.equal(zero.state.pools.fatty.available, 0);
  assert.equal(zero.state.pools.fatty.onBoard, 0);
  assert.equal(checkPoolConservation(zero.state).valid, true);

  // Política reject preserva estado intacto
  const rejected = resolveSpawn(s0, {
    typeId: "walker",
    zoneId: "z2",
    count: 5,
    exhaustionPolicy: "reject",
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.errorCode, "INSUFFICIENT_STOCK");
  assert.deepEqual(rejected.state, s0);
});

void test("C10: devolver à reserva e remover definitivamente mantêm a soma constante por tipo", () => {
  let state = createSpawnState({ walker: 4 });
  state = resolveSpawn(state, { typeId: "walker", zoneId: "z0", count: 3 }).state;
  assert.equal(state.pools.walker.available, 1);
  assert.equal(state.pools.walker.onBoard, 3);

  // Devolve 1 à reserva
  state = returnSpawnedEnemyToReserve(state, "walker#1");
  assert.equal(state.pools.walker.available, 2);
  assert.equal(state.pools.walker.onBoard, 2);
  assert.equal(checkPoolConservation(state).valid, true);

  // Remove 1 definitivamente
  state = removeSpawnedEnemyPermanently(state, "walker#2");
  assert.equal(state.pools.walker.available, 2);
  assert.equal(state.pools.walker.onBoard, 1);
  assert.equal(state.pools.walker.permanentlyRemoved, 1);
  assert.equal(checkPoolConservation(state).valid, true);
});
