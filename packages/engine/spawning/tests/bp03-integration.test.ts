import test from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../../navigation/index.ts";
import {
  BLACK_PLAGUE_ENEMY_DEFINITIONS,
  resolveZombiesPhase,
  type EnemyState,
} from "../../enemies/index.ts";
import {
  checkPoolConservation,
  checkZombieDeckConservation,
  createSpawnState,
  createZombieDeckState,
  resolveBuildingSpawn,
  resolveSpawnStep,
  type BoardSpawnToken,
  type ZombieDeckState,
} from "../index.ts";

void test("BP-03 Integration: abertura de prédio -> spawn de Necromante -> Double Spawn wrap-around + Splitting esgotando reserva (Extra Activation) -> fuga de Necromante atingindo 6º Spawn Token -> derrota", () => {
  // Mapa em diamante com 2 caminhos iguais (R1 -> B -> EXIT e R1 -> C -> EXIT) + 1 Vault + Spawn Zones
  const graph = createGraph({
    zones: [
      { id: "R1", tileId: "t1", category: "building" },
      { id: "V1", tileId: "t1", category: "vault" },
      { id: "B", tileId: "t1", category: "street" },
      { id: "C", tileId: "t1", category: "street" },
      { id: "S2", tileId: "t2", category: "street" },
      { id: "S3", tileId: "t2", category: "street" },
    ],
    connections: [
      {
        id: "r1-b",
        from: "R1",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "r1-c",
        from: "R1",
        to: "C",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "b-s2",
        from: "B",
        to: "S2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c-s2",
        from: "C",
        to: "S2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "s2-s3",
        from: "S2",
        to: "S3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  // Estoque restrito de Fatties (1) para forçar esgotamento durante Splitting
  let spawnState = createSpawnState({
    walker: 10,
    fatty: 1,
    runner: 6,
    abomination: 1,
    necromancer: 1,
  });

  // 5 Spawn Tokens já no tabuleiro -> quando o Necromante entrar, serão 6 Spawn Tokens!
  let spawnTokens: readonly BoardSpawnToken[] = [
    { id: "sp-1", zoneId: "S2", kind: "standard", color: "red", active: true, clockwiseOrder: 1 },
    { id: "sp-2", zoneId: "S3", kind: "standard", color: "red", active: true, clockwiseOrder: 2 },
    { id: "sp-3", zoneId: "S2", kind: "standard", color: "red", active: true, clockwiseOrder: 3 },
    { id: "sp-4", zoneId: "S3", kind: "standard", color: "red", active: true, clockwiseOrder: 4 },
    { id: "sp-5", zoneId: "S3", kind: "standard", color: "red", active: true, clockwiseOrder: 5 },
  ];

  // Baralho determinístico preparado para a sequência multi-turno:
  // 1) Abertura de prédio em [V1 (vault pulada), R1]: compra Z41 (Necromante) + spawn imediato Z09 (1 Fatty em Blue)!
  // 2) Turno 1 Spawn Step (em 6 tokens ativos): última zona compra Z47 (Double Spawn) -> wrap-around para 1ª zona (Z04, Z05)
  const baseDeck = createZombieDeckState({ shuffle: false });
  const planned = ["Z41", "Z09", "Z01", "Z02", "Z03", "Z04", "Z05", "Z47", "Z06", "Z07"];
  let deck: ZombieDeckState = {
    ...baseDeck,
    drawPile: [...planned, ...baseDeck.drawPile.filter((id) => !planned.includes(id))],
  };

  // --- PASSO 1: Abertura de prédio (pula Vault V1, spawna Necromante + 1 Fatty em R1) ---
  const bldgRes = resolveBuildingSpawn({ spawnState, deck, spawnTokens }, ["V1", "R1"], {
    dangerLevel: "blue",
    graph,
  });
  spawnState = bldgRes.spawnState;
  deck = bldgRes.deck;
  spawnTokens = bldgRes.spawnTokens;

  assert.deepEqual(bldgRes.skippedVaultZoneIds, ["V1"]);
  assert.equal(bldgRes.spawnedNecromancers.length, 1);
  assert.equal(spawnTokens.length, 6); // 5 originais + 1 Necromancer Spawn Token
  assert.equal(spawnState.pools.fatty.available, 0); // 1 Fatty spawnou em R1 (estoque agora 0!)

  const necroRecord = bldgRes.spawnedNecromancers[0];
  const necroToken = spawnTokens.find((t) => t.ownerNecromancerId === necroRecord.id)!;
  assert.equal(necroToken.kind, "necromancer");

  // Converte inimigos do SpawnState para EnemyState da Fase dos Zumbis
  let enemiesMap: Record<string, EnemyState> = {};
  for (const e of spawnState.enemies) {
    enemiesMap[e.id] = {
      id: e.id,
      typeId: e.typeId,
      zoneId: e.zoneId,
      health: BLACK_PLAGUE_ENEMY_DEFINITIONS[e.typeId]?.maxHealth ?? 1,
      ...(e.typeId === "necromancer"
        ? { entrySpawnZoneId: "R1", necromancerSpawnTokenId: necroToken.id }
        : {}),
    };
  }

  // --- PASSO 2: Turno 1 — Fase dos Zumbis:
  // Fatty em R1 tenta ir até sobrevivente em S2 por 2 caminhos empatados (B e C) com reserva fatty=0 -> Splitting dispara Extra Activation!
  // Necromante em R1 move 1 zona em direção à Spawn Zone de fuga S2 (vai para B)
  const phase1 = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: enemiesMap,
    survivors: {
      clovis: { id: "clovis", zoneId: "S2", health: 3 },
    },
    spawnTokens,
    reserveByType: {
      walker: spawnState.pools.walker.available,
      fatty: spawnState.pools.fatty.available,
      runner: spawnState.pools.runner.available,
      abomination: spawnState.pools.abomination.available,
      necromancer: spawnState.pools.necromancer.available,
    },
    noiseByZone: {},
  });

  assert.deepEqual(phase1.extraActivationTypes, ["fatty"]);
  assert.equal(phase1.splits.length, 1);
  assert.equal(phase1.splits[0].shortage, 1);
  assert.equal(phase1.state.enemies[necroRecord.id].zoneId, "B");
  assert.equal(phase1.defeatTriggered, false);

  // --- PASSO 3: Turno 1 — Spawn Step com Double Spawn wrap-around na última Spawn Zone ---
  const spawnStep1 = resolveSpawnStep({ spawnState, deck, spawnTokens }, { dangerLevel: "blue" });
  spawnState = spawnStep1.spawnState;
  deck = spawnStep1.deck;
  spawnTokens = spawnStep1.spawnTokens;

  assert.equal(spawnStep1.wrappedAround, true);
  assert.equal(checkZombieDeckConservation(deck).valid, true);
  assert.equal(checkPoolConservation(spawnState).valid, true);

  // --- PASSO 4: Turno 2 — Fase dos Zumbis: Necromante move B -> S2 (Spawn Zone de fuga) com 6 tokens -> foge e dispara derrota! ---
  enemiesMap = { ...phase1.state.enemies };
  const phase2 = resolveZombiesPhase({
    graph,
    definitions: BLACK_PLAGUE_ENEMY_DEFINITIONS,
    enemies: enemiesMap,
    survivors: {
      clovis: { id: "clovis", zoneId: "S3", health: 3 },
    },
    spawnTokens,
    reserveByType: {
      walker: spawnState.pools.walker.available,
      fatty: spawnState.pools.fatty.available,
      runner: spawnState.pools.runner.available,
      abomination: spawnState.pools.abomination.available,
      necromancer: spawnState.pools.necromancer.available,
    },
    noiseByZone: {},
  });

  assert.equal(phase2.escapedNecromancers.length, 1);
  assert.equal(phase2.escapedNecromancers[0].enemyId, necroRecord.id);
  assert.equal(phase2.escapedNecromancers[0].escapeZoneId, "S2");
  assert.equal(phase2.escapedNecromancers[0].convertedTokenId, necroToken.id);
  assert.equal(phase2.spawnTokens.find((t) => t.id === necroToken.id)?.kind, "standard");
  assert.equal(phase2.defeatTriggered, true);
  assert.ok(phase2.events.some((e) => e.type === "DEFEAT_TRIGGERED"));
});
