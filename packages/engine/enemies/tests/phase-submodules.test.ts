import assert from "node:assert/strict";
import test from "node:test";
import { createGraph } from "../../navigation/index.ts";
import { BLACK_PLAGUE_ENEMY_DEFINITIONS } from "../blackPlagueDefinitions.ts";
import * as enemiesBarrel from "../index.ts";
import { resolveZombiesPhase } from "../phase.ts";
import {
  computeZoneNoise,
  deduplicateNextSteps,
  findAllShortestNextSteps,
  getSpawnTokenLimit,
  selectTiedNextStepsForNecromancer,
  selectTiedNextStepsForZombie,
} from "../internal/pathfinding.ts";
import { pickWoundTarget } from "../internal/activation.ts";
import type { SurvivorTarget, ZombiesPhaseInput } from "../types.ts";

void test("enemies/internal/pathfinding: limite de tokens, ruído e fallback por portas fechadas", () => {
  assert.equal(getSpawnTokenLimit(), 6);
  assert.equal(getSpawnTokenLimit(6), 6);
  assert.equal(getSpawnTokenLimit(7), 7);
  assert.equal(getSpawnTokenLimit(8), 7);
  assert.equal(getSpawnTokenLimit(9), 8);

  const survivors: Record<string, SurvivorTarget> = {
    a: { id: "a", zoneId: "z3", health: 3 },
    b: { id: "b", zoneId: "z3", health: 3, invisible: true },
    c: { id: "c", zoneId: "z3", health: 0 },
  };
  // Apenas sobreviventes vivos e visíveis contam +1 ruído cada
  assert.equal(computeZoneNoise(survivors, { z3: 2 }, "z3"), 3);

  // Grafo: z1 --(open)--> z2 --(closed_door)--> z3
  const graph = createGraph({
    zones: [
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t1", category: "street" },
      { id: "z3", tileId: "t1", category: "building" },
    ],
    connections: [
      {
        id: "c12",
        from: "z1",
        to: "z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c23",
        from: "z2",
        to: "z3",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId: "d1",
      },
    ],
    doors: [{ id: "d1", state: "closed", zones: ["z2", "z3"] }],
  });

  // Sem caminho aberto, fallback oficial considera porta fechada como aberta e avança z1 -> z2
  const steps = findAllShortestNextSteps(graph, "z1", "z3");
  assert.deepEqual(steps, { distance: 2, nextZoneIds: ["z2"] });

  // Deduplicação favorece menor distância e depois menor goalZoneId
  const deduped = deduplicateNextSteps([
    { nextZoneId: "z2", goalZoneId: "z9", distance: 3 },
    { nextZoneId: "z2", goalZoneId: "z4", distance: 2 },
    { nextZoneId: "z2", goalZoneId: "z3", distance: 2 },
  ]);
  assert.deepEqual(deduped, [{ nextZoneId: "z2", goalZoneId: "z3", distance: 2 }]);
});

void test("enemies/internal/pathfinding: seleção empatada para zumbis e necromante", () => {
  // Diamante: z0 -> z1 -> z3 e z0 -> z2 -> z3
  const graph = createGraph({
    zones: [
      { id: "z0", tileId: "t1", category: "street" },
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t1", category: "street" },
      { id: "z3", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "c01",
        from: "z0",
        to: "z1",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c02",
        from: "z0",
        to: "z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c13",
        from: "z1",
        to: "z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c23",
        from: "z2",
        to: "z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  const zombieSteps = selectTiedNextStepsForZombie(
    graph,
    { s1: { id: "s1", zoneId: "z3", health: 3 } },
    undefined,
    [],
    "z0",
  );
  assert.equal(zombieSteps.hasAnyGoal, true);
  assert.deepEqual(
    zombieSteps.options.map((o) => o.nextZoneId),
    ["z1", "z2"],
  );

  const necroSteps = selectTiedNextStepsForNecromancer(graph, ["z0", "z3"], "z0", "z0");
  assert.equal(necroSteps.hasAnyGoal, true);
  assert.deepEqual(
    necroSteps.options.map((o) => o.nextZoneId),
    ["z1", "z2"],
  );
});

void test("enemies/internal/activation: pickWoundTarget respeita alocação e fallback Feeding Frenzy", () => {
  const initial: SurvivorTarget[] = [
    { id: "a", zoneId: "z1", health: 1 },
    { id: "b", zoneId: "z1", health: 2 },
  ];
  const current: Record<string, SurvivorTarget> = {
    a: { id: "a", zoneId: "z1", health: 0 },
    b: { id: "b", zoneId: "z1", health: 2 },
  };

  // Alocação explícita escolhe 'b' no índice 0
  const allocated = pickWoundTarget("z1", 0, initial, current, { z1: ["b", "a"] });
  assert.equal(allocated?.id, "b");

  // Sem alocação, escolhe menor ID ainda vivo ('b')
  const aliveFallback = pickWoundTarget("z1", 0, initial, current);
  assert.equal(aliveFallback?.id, "b");

  // Feeding Frenzy: se todos já caíram neste ataque, retorna menor ID inicial ('a')
  const allDown: Record<string, SurvivorTarget> = {
    a: { id: "a", zoneId: "z1", health: 0 },
    b: { id: "b", zoneId: "z1", health: 0 },
  };
  const frenzyTarget = pickWoundTarget("z1", 1, initial, allDown);
  assert.equal(frenzyTarget?.id, "a");
});

void test("enemies/phase: resolveZombiesPhase mantém determinismo absoluto e paridade de export no barrel", () => {
  assert.equal(enemiesBarrel.resolveZombiesPhase, resolveZombiesPhase);

  const graph = createGraph({
    zones: [
      { id: "z0", tileId: "t1", category: "street" },
      { id: "z1", tileId: "t1", category: "street" },
      { id: "z2", tileId: "t1", category: "street" },
      { id: "z3", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "c01",
        from: "z0",
        to: "z1",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c02",
        from: "z0",
        to: "z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c13",
        from: "z1",
        to: "z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c23",
        from: "z2",
        to: "z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  const input: ZombiesPhaseInput = {
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      w1: { id: "w1", typeId: "walker", zoneId: "z0", health: 1 },
      w2: { id: "w2", typeId: "walker", zoneId: "z0", health: 1 },
      r1: { id: "r1", typeId: "runner", zoneId: "z1", health: 1 },
    },
    survivors: {
      s1: { id: "s1", zoneId: "z3", health: 3 },
    },
    reserveByType: { walker: 5, runner: 5 },
  };

  const run1 = resolveZombiesPhase(input);
  const run2 = resolveZombiesPhase(input);
  assert.deepEqual(run1, run2);
  assert.equal(run1.splits.length, 1);
  assert.equal(run1.attacks.length, 1);
  assert.equal(run1.attacks[0].enemyId, "r1");
  assert.equal(run1.attacks[0].step, "runner_second_action");
});
