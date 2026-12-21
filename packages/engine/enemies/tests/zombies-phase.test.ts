/* oxlint-disable max-lines -- Suíte de testes da Fase dos Zumbis BP-03 */
import test from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../../navigation/index.ts";
import {
  BLACK_PLAGUE_ENEMY_DEFINITIONS,
  resolveZombiesPhase,
  type EnemyDefinition,
  type PhaseSpawnToken,
} from "../index.ts";

void test("BP-03 Unit: ordem global estrita (Step 1 ataques -> Step 2 movimentos -> Step 3 2ª ação dos Runners)", () => {
  // Grafo linear: A -- B -- C
  // Em B: 1 sobrevivente (hero-1, 3 HP) e 1 Walker (w-b)
  // Em A: 1 Walker (w-a) e 1 Runner (r-a)
  const graph = createGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "street" },
      { id: "C", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "ab",
        from: "A",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "bc",
        from: "B",
        to: "C",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      "r-a": { id: "r-a", typeId: "runner", zoneId: "A", health: 1 },
      "w-a": { id: "w-a", typeId: "walker", zoneId: "A", health: 1 },
      "w-b": { id: "w-b", typeId: "walker", zoneId: "B", health: 1 },
    },
    survivors: {
      "hero-1": { id: "hero-1", zoneId: "B", health: 3 },
    },
    noiseByZone: {},
  });

  // Step 1: apenas w-b ataca hero-1 (1 dano -> 2 HP)
  // Step 2: r-a e w-a movem A -> B
  // Step 3: r-a executa 2ª ação e ataca hero-1 em B (1 dano -> 1 HP)
  const eventSteps = res.events.map((e) =>
    "step" in e ? `${e.step}:${e.type}:${"enemyId" in e ? e.enemyId : ""}` : e.type,
  );
  assert.deepEqual(eventSteps, [
    "attack:ZOMBIE_ATTACK:w-b",
    "move:ZOMBIE_MOVE:r-a",
    "move:ZOMBIE_MOVE:w-a",
    "runner_second_action:ZOMBIE_ATTACK:r-a",
  ]);
  assert.equal(res.state.survivors["hero-1"].health, 1);
  assert.equal(res.state.enemies["w-a"].zoneId, "B");
  assert.equal(res.state.enemies["r-a"].zoneId, "B");
  assert.equal(res.state.enemies["w-b"].zoneId, "B");
});

void test("BP-03 Regression: 2ª ação de Runner nunca ocorre antes de Walkers/Fatties de outras zonas concluírem Step 1/Step 2", () => {
  // Runner tem ID 'a-runner' (lexicograficamente menor que 'z-walker' e 'z-fatty')
  const graph = createGraph({
    zones: [
      { id: "Z1", tileId: "t1", category: "street" },
      { id: "Z2", tileId: "t1", category: "street" },
      { id: "Z3", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "12",
        from: "Z1",
        to: "Z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "23",
        from: "Z2",
        to: "Z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      "a-runner": { id: "a-runner", typeId: "runner", zoneId: "Z1", health: 1 },
      "z-fatty": { id: "z-fatty", typeId: "fatty", zoneId: "Z2", health: 2 },
      "z-walker": { id: "z-walker", typeId: "walker", zoneId: "Z3", health: 1 },
    },
    survivors: {
      s1: { id: "s1", zoneId: "Z2", health: 3 },
    },
    noiseByZone: {},
  });

  // Step 1: z-fatty ataca em Z2
  // Step 2: a-runner move Z1 -> Z2 e z-walker move Z3 -> Z2
  // Step 3: somente DEPOIS de z-walker concluir Step 2, a-runner faz 2ª ação atacando em Z2
  const attackIdxFatty = res.events.findIndex(
    (e) => e.type === "ZOMBIE_ATTACK" && e.enemyId === "z-fatty",
  );
  const moveIdxWalker = res.events.findIndex(
    (e) => e.type === "ZOMBIE_MOVE" && e.enemyId === "z-walker",
  );
  const secondActionIdxRunner = res.events.findIndex(
    (e) =>
      e.type === "ZOMBIE_ATTACK" && e.enemyId === "a-runner" && e.step === "runner_second_action",
  );

  assert.ok(attackIdxFatty >= 0);
  assert.ok(moveIdxWalker > attackIdxFatty);
  assert.ok(secondActionIdxRunner > moveIdxWalker);
});

void test("BP-03 Unit + Regression: Abominação causa sempre damage === 1 e ignoresArmor === true (mesmo com definição legada damage: 2)", () => {
  const graph = createGraph({
    zones: [{ id: "Z1", tileId: "t1", category: "street" }],
    connections: [],
  });

  // Passa definição legada errônea com damage: 2 para garantir proteção de regressão
  const legacyDefs: Record<string, EnemyDefinition> = {
    ...BLACK_PLAGUE_ENEMY_DEFINITIONS,
    abomination: {
      typeId: "abomination",
      name: "Abominação",
      actionsPerActivation: 1,
      damage: 2,
      armor: 3,
      maxHealth: 3,
    },
  };

  const res = resolveZombiesPhase({
    graph,
    definitions: legacyDefs,
    enemies: {
      "abom-1": { id: "abom-1", typeId: "abomination", zoneId: "Z1", health: 3 },
    },
    survivors: {
      samson: { id: "samson", zoneId: "Z1", health: 3 },
    },
  });

  assert.equal(res.attacks.length, 1);
  assert.equal(res.attacks[0].damage, 1);
  assert.equal(res.attacks[0].ignoresArmor, true);
  assert.equal(res.state.survivors["samson"].health, 2);
  assert.equal(BLACK_PLAGUE_ENEMY_DEFINITIONS.abomination.damage, 1);
  assert.equal(BLACK_PLAGUE_ENEMY_DEFINITIONS.abomination.ignoresArmor, true);
});

void test("BP-03 Unit: alocação de ferimentos escolhida pelo jogador (woundAllocation) e sobrevivente invisible ignorado", () => {
  const graph = createGraph({
    zones: [
      { id: "Z1", tileId: "t1", category: "street" },
      { id: "Z2", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "12",
        from: "Z1",
        to: "Z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  // Z1 tem ann (menor ID), clovis (tank) e baldric (invisible).
  // Jogador aloca todos os 2 ferimentos em clovis, ignorando ordem lexicográfica de ann.
  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      w1: { id: "w1", typeId: "walker", zoneId: "Z1", health: 1 },
      w2: { id: "w2", typeId: "walker", zoneId: "Z1", health: 1 },
      w3: { id: "w3", typeId: "walker", zoneId: "Z2", health: 1 },
    },
    survivors: {
      ann: { id: "ann", zoneId: "Z1", health: 3 },
      baldric: { id: "baldric", zoneId: "Z1", health: 3, invisible: true },
      clovis: { id: "clovis", zoneId: "Z1", health: 3 },
    },
    woundAllocation: {
      Z1: ["clovis", "clovis"],
    },
    noiseByZone: {},
  });

  assert.equal(res.attacks.length, 2);
  assert.deepEqual(
    res.attacks.map((a) => a.targetSurvivorId),
    ["clovis", "clovis"],
  );
  assert.equal(res.state.survivors["clovis"].health, 1);
  assert.equal(res.state.survivors["ann"].health, 3);

  // Teste isolado de Invisibility: único sobrevivente na zona está invisível -> zumbi não ataca e não o vê
  const invRes = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      "w-near": { id: "w-near", typeId: "walker", zoneId: "Z1", health: 1 },
      "w-far": { id: "w-far", typeId: "walker", zoneId: "Z2", health: 1 },
    },
    survivors: {
      ghost: { id: "ghost", zoneId: "Z1", health: 3, invisible: true },
    },
    noiseByZone: {},
  });
  assert.equal(invRes.attacks.length, 0);
  assert.equal(invRes.moves.length, 0);
});

void test("BP-03 Unit: Zombie Splitting com número par e ímpar (consumo de reserva sem ativação extra para Runner adicionado)", () => {
  // Diamante: S -> B -> D e S -> C -> D (2 caminhos de comprimento 2 até D)
  const graph = createGraph({
    zones: [
      { id: "S", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "street" },
      { id: "C", tileId: "t1", category: "street" },
      { id: "D", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "sb",
        from: "S",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "sc",
        from: "S",
        to: "C",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "bd",
        from: "B",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "cd",
        from: "C",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  // 2 Walkers (par -> 1 para B, 1 para C, 0 da reserva) + 1 Runner (ímpar -> +1 da reserva, 1 para B, 1 para C)
  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      w1: { id: "w1", typeId: "walker", zoneId: "S", health: 1 },
      w2: { id: "w2", typeId: "walker", zoneId: "S", health: 1 },
      r1: { id: "r1", typeId: "runner", zoneId: "S", health: 1 },
    },
    survivors: {
      hero: { id: "hero", zoneId: "D", health: 3 },
    },
    noiseByZone: {},
    reserveByType: { walker: 10, runner: 5 },
  });

  // Walkers: 2 divididos igualmente entre B e C sem consumir reserva
  assert.equal(res.reserveByType["walker"], 10);
  const walkerZones = [res.state.enemies["w1"].zoneId, res.state.enemies["w2"].zoneId];
  Array.prototype.sort.call(walkerZones);
  assert.deepEqual(walkerZones, ["B", "C"]);

  // Runner: 1 dividido em 2 caminhos -> adiciona 1 da reserva (reserve 5 -> 4)
  // Runner original (r1) faz 2ª ação e chega em D; Runner adicionado por split NÃO ganha 2ª ação e fica em C!
  assert.equal(res.reserveByType["runner"], 4);
  assert.equal(res.state.enemies["r1"].zoneId, "D");
  const addedRunner = Object.values(res.state.enemies).find(
    (e) => e.typeId === "runner" && e.id !== "r1",
  );
  assert.ok(addedRunner);
  assert.equal(addedRunner.newlyAddedBySplit, true);
  assert.equal(addedRunner.zoneId, "C");

  // Nenhuma Extra Activation pois havia reserva suficiente
  assert.deepEqual(res.extraActivationTypes, []);
});

void test("BP-03 Unit: Splitting esgotando reserva dispara Extra Activation; Abominação e Necromante nunca dividem", () => {
  const graph = createGraph({
    zones: [
      { id: "S", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "street" },
      { id: "C", tileId: "t1", category: "street" },
      { id: "D", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "sb",
        from: "S",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "sc",
        from: "S",
        to: "C",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "bd",
        from: "B",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "cd",
        from: "C",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  // 1 Fatty com reserva 0 -> precisa de 1 da reserva, falta 1 -> dispara Extra Activation para 'fatty'
  // 1 Abomination em S -> nunca divide, usa tieBreakDirection: 'C'
  // 1 Necromancer em S (entrySpawnZoneId: 'S', fuga em 'D') -> nunca divide, usa tieBreakDirection: 'C'
  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      f1: { id: "f1", typeId: "fatty", zoneId: "S", health: 2 },
      "abom-1": { id: "abom-1", typeId: "abomination", zoneId: "S", health: 3 },
      "necro-1": {
        id: "necro-1",
        typeId: "necromancer",
        zoneId: "S",
        health: 1,
        entrySpawnZoneId: "S",
      },
    },
    survivors: {
      hero: { id: "hero", zoneId: "D", health: 3 },
    },
    spawnZones: ["S", "D"],
    noiseByZone: {},
    reserveByType: { fatty: 0, abomination: 1, necromancer: 1 },
    tieBreakDirection: {
      "abom-1": "C",
      "necro-1": "C",
    },
  });

  // Fatty disparou Extra Activation por falta na reserva
  assert.deepEqual(res.extraActivationTypes, ["fatty"]);
  assert.equal(res.splits.length, 1);
  assert.equal(res.splits[0].typeId, "fatty");
  assert.equal(res.splits[0].shortage, 1);
  assert.equal(res.splits[0].extraActivationTriggered, true);

  // Abomination e Necromancer NÃO sofreram split e respeitaram tieBreakDirection 'C'
  assert.equal(res.state.enemies["abom-1"].zoneId, "C");
  assert.equal(res.state.enemies["necro-1"].zoneId, "C");
  assert.equal(
    Object.values(res.state.enemies).filter((e) => e.typeId === "abomination").length,
    1,
  );
  assert.equal(
    Object.values(res.state.enemies).filter((e) => e.typeId === "necromancer").length,
    1,
  );
});

void test("BP-03 Unit: Necromancer Cabals Dark Ritual (range 0–1 no fim da Fase dos Zumbis) e fuga com derrota ao atingir 6 tokens", () => {
  const graph = createGraph({
    zones: [
      { id: "Z1", tileId: "t1", category: "street" },
      { id: "Z2", tileId: "t1", category: "street" },
      { id: "Z3", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "12",
        from: "Z1",
        to: "Z2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "23",
        from: "Z2",
        to: "Z3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  // 2 Necromantes que após o movimento ficam a distância 1 (Z2 e Z3) com 6 Spawn Tokens no total -> Dark Ritual + derrota!
  const spawnTokens: PhaseSpawnToken[] = [
    { id: "sp-1", zoneId: "Z1", kind: "standard", color: "red", active: true },
    { id: "sp-2", zoneId: "Z3", kind: "standard", color: "red", active: true },
    { id: "sp-3", zoneId: "Z1", kind: "standard", color: "red", active: true },
    { id: "sp-4", zoneId: "Z3", kind: "standard", color: "red", active: true },
    {
      id: "nt-1",
      zoneId: "Z1",
      kind: "necromancer",
      color: "purple",
      active: true,
      ownerNecromancerId: "n1",
    },
    {
      id: "nt-2",
      zoneId: "Z2",
      kind: "necromancer",
      color: "green",
      active: true,
      ownerNecromancerId: "n2",
    },
  ];

  // Sem saída de spawn para n1/n2 ou usando zonas onde terminam em Z1 e Z2 (range 1)
  const res = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: {
      n1: {
        id: "n1",
        typeId: "necromancer",
        zoneId: "Z1",
        health: 1,
        entrySpawnZoneId: "Z1",
        necromancerSpawnTokenId: "nt-1",
      },
      n2: {
        id: "n2",
        typeId: "necromancer",
        zoneId: "Z2",
        health: 1,
        entrySpawnZoneId: "Z2",
        necromancerSpawnTokenId: "nt-2",
      },
    },
    survivors: {
      // Sobreviventes nas mesmas zonas para que ambos ataquem no Step 1 e fiquem a range 1 no Step 4!
      s1: { id: "s1", zoneId: "Z1", health: 3 },
      s2: { id: "s2", zoneId: "Z2", health: 3 },
    },
    spawnTokens,
    reserveByType: { necromancer: 0 },
  });

  // Step 4: Dark Ritual dispara pois n1 (Z1) e n2 (Z2) estão a range 1!
  assert.equal(res.escapedNecromancers.length, 2);
  assert.ok(res.escapedNecromancers.every((e) => e.reason === "cabal_dark_ritual"));
  assert.equal(res.state.enemies["n1"], undefined);
  assert.equal(res.state.enemies["n2"], undefined);
  // Ambos os Necromancer Spawn Tokens convertidos para standard/red
  assert.equal(res.spawnTokens.find((t) => t.id === "nt-1")?.kind, "standard");
  assert.equal(res.spawnTokens.find((t) => t.id === "nt-2")?.kind, "standard");
  // 6 tokens >= 6 -> derrota imediata disparada
  assert.equal(res.defeatTriggered, true);
  assert.ok(res.events.some((e) => e.type === "CABAL_DARK_RITUAL"));
  assert.ok(res.events.some((e) => e.type === "DEFEAT_TRIGGERED"));
});
