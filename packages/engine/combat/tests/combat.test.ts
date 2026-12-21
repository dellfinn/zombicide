import test from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../../navigation/index.ts";
import { createSimpleMapInput } from "../../navigation/fixtures/simple-map.ts";
import { createSeededRandom } from "../../random/index.ts";
import {
  COMBAT_ERROR_CODES,
  resolveAttack,
  type CombatState,
  type WeaponProfile,
} from "../index.ts";

const SHORT_SWORD: WeaponProfile = {
  id: "short-sword",
  name: "Espada Curta",
  kind: "melee",
  minRange: 0,
  maxRange: 0,
  dice: 2,
  accuracy: 4,
  damage: 1,
};

const LONGBOW: WeaponProfile = {
  id: "longbow",
  name: "Arco Longo",
  kind: "ranged",
  minRange: 1,
  maxRange: 2,
  dice: 2,
  accuracy: 3,
  damage: 2,
  requiresLineOfSight: true,
};

function createBaseCombatState(): CombatState {
  const graph = createGraph(createSimpleMapInput());
  return {
    graph,
    activePlayerId: "p1",
    attackers: {
      hero: {
        id: "hero",
        controllerId: "p1",
        zoneId: "A",
        actionsRemaining: 3,
        equippedWeaponIds: ["short-sword", "longbow"],
      },
    },
    weapons: {
      "short-sword": SHORT_SWORD,
      longbow: LONGBOW,
    },
    enemies: {
      "walker-1": { id: "walker-1", typeId: "walker", zoneId: "B", health: 1, armor: 1 },
      "walker-2": { id: "walker-2", typeId: "walker", zoneId: "C", health: 1, armor: 1 },
      "fatty-1": { id: "fatty-1", typeId: "fatty", zoneId: "A", health: 2, armor: 2 },
    },
    reservesByType: {
      walker: 10,
      fatty: 4,
    },
    defeatedEnemyIds: [],
  };
}

void test("C08: alvo fora do alcance ou bloqueado por parede/porta fechada não consome sorteio nem ações", () => {
  const state = createBaseCombatState();
  let rngCalls = 0;
  const spyRandom = () => {
    rngCalls++;
    return 0.99;
  };

  // Espada curta (alcance 0) tentando atingir walker-1 na zona B (distância 1)
  const outOfRange = resolveAttack(
    state,
    { attackerId: "hero", playerId: "p1", weaponId: "short-sword", targetEnemyId: "walker-1" },
    spyRandom,
  );
  assert.equal(outOfRange.ok, false);
  assert.equal(outOfRange.errorCode, COMBAT_ERROR_CODES.OUT_OF_RANGE);
  assert.equal(rngCalls, 0);
  assert.deepEqual(outOfRange.state, state);

  // Arco longo (alcance 1-2) tentando atingir walker-2 em C (parede A-C e porta B-C fechada -> sem caminho/visão)
  const blocked = resolveAttack(
    state,
    { attackerId: "hero", playerId: "p1", weaponId: "longbow", targetEnemyId: "walker-2" },
    spyRandom,
  );
  assert.equal(blocked.ok, false);
  assert.equal(rngCalls, 0);
  assert.deepEqual(blocked.state, state);
});

void test("C08: com sorteio controlado, dois clientes produzem exatamente o mesmo resultado e inimigo derrotado volta uma única vez à reserva", () => {
  const state = createBaseCombatState();
  const cmd = {
    attackerId: "hero",
    playerId: "p1",
    weaponId: "longbow",
    targetEnemyId: "walker-1",
  };

  const clientA = resolveAttack(state, cmd, createSeededRandom(42));
  const clientB = resolveAttack(state, cmd, createSeededRandom(42));

  assert.equal(clientA.ok, true);
  assert.deepEqual(clientA, clientB);
  assert.equal(clientA.enemyDefeated, true);
  assert.equal(clientA.state.enemies["walker-1"], undefined);
  assert.equal(clientA.state.reservesByType["walker"], 11);
  assert.equal(clientA.state.attackers["hero"].actionsRemaining, 2);
  assert.equal(
    clientA.events.some((e) => e.type === "ENEMY_REMOVED"),
    true,
  );

  // Tentar atacar novamente o inimigo já derrotado falha sem consumir sorteio e sem devolver novamente à reserva
  let extraCalls = 0;
  const repeat = resolveAttack(clientA.state, cmd, () => {
    extraCalls++;
    return 0.99;
  });
  assert.equal(repeat.ok, false);
  assert.equal(repeat.errorCode, COMBAT_ERROR_CODES.TARGET_ALREADY_DEFEATED);
  assert.equal(extraCalls, 0);
  assert.equal(repeat.state.reservesByType["walker"], 11);
});

void test("C08: proteção (armadura) bloqueia dano insuficiente mesmo quando os dados acertam", () => {
  const state = createBaseCombatState();
  // Espada curta tem dano 1, fatty-1 tem armadura 2 -> mesmo tirando 6 nos dados, dano é 0
  const result = resolveAttack(
    state,
    { attackerId: "hero", playerId: "p1", weaponId: "short-sword", targetEnemyId: "fatty-1" },
    () => 0.99,
  );
  assert.equal(result.ok, true);
  assert.equal(result.roll?.hits, 2);
  assert.equal(result.totalDamage, 0);
  assert.equal(result.enemyDefeated, false);
  assert.equal(result.state.enemies["fatty-1"]?.health, 2);
  assert.equal(result.state.reservesByType["fatty"], 4);
});
