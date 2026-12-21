import assert from "node:assert/strict";
import { it } from "node:test";
import { boardEvents } from "../visual/effects/boardEvents.ts";

const combat = { enemyDefeated: true, targetEnemyId: "z1", xpGained: 5 };
it("usa o XP confirmado apenas na eliminação, sem repetir o último ataque", () => {
  assert.deepEqual(boardEvents({ ok: true, combat }), [{ kind: "xp", enemy: "z1", amount: 5 }]);
  assert.deepEqual(boardEvents({ ok: false, combat }), []);
  assert.deepEqual(boardEvents({ ok: true, combat: { ...combat, enemyDefeated: false } }), []);
  assert.deepEqual(boardEvents({ ok: true, combat: { ...combat, xpGained: 0 } }), []);
  assert.deepEqual(boardEvents({ ok: true }), []);
});
it("preserva a ordem das zonas da onda, com uma chamada por portal", () => {
  const spawnedEnemies = ["b", "b", "a", "c"].map((zoneId) => ({ zoneId }));
  assert.deepEqual(boardEvents({ ok: true, roundResolution: { spawnedEnemies } }), [
    { kind: "wave", zones: ["b", "a", "c"] },
  ]);
  assert.deepEqual(boardEvents({ ok: true, roundResolution: { spawnedEnemies: [] } }), []);
});
