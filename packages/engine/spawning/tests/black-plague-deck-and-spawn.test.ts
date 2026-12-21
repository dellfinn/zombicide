/* oxlint-disable max-lines -- suite de testes do Zombie Deck e Spawn Step Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createSeededRandom } from "../../random/index.ts";
import {
  BLACK_PLAGUE_CORE_MINIATURES,
  BLACK_PLAGUE_ZOMBIE_DECK,
  applySevenPlusSurvivorsScaling,
  checkPoolConservation,
  checkZombieDeckConservation,
  createSpawnState,
  createZombieDeckState,
  drawZombieCard,
  getAdditionalSpawnTokensForSurvivors,
  getSpawnTokenDefeatLimit,
  resolveBuildingSpawn,
  resolveNecromancerEscape,
  resolveNecromancerKillReward,
  resolveSpawnStep,
  spawnNecromancer,
  type BoardSpawnToken,
} from "../index.ts";

function readRepoCsv(relativePath: string): string[] {
  const fullPath = resolve(process.cwd(), relativePath);
  return readFileSync(fullPath, "utf8").trim().split(/\r?\n/).slice(1);
}

void test("BP-03 Unit: integridade do baralho de 54 cartas (Z01–Z54) validada contra docs/cartas.csv e docs/entradas.csv", () => {
  assert.equal(BLACK_PLAGUE_ZOMBIE_DECK.length, 54);

  const standard = BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => c.category === "standard");
  const extra = BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => c.category === "extra_activation");
  const necro = BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => c.category === "necromancer");
  const dbl = BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => c.category === "double_spawn");

  assert.equal(standard.length, 36);
  assert.equal(extra.length, 4);
  assert.equal(necro.length, 6);
  assert.equal(dbl.length, 8);
  assert.equal(standard.length + extra.length + necro.length + dbl.length, 54);

  // Valida Z01 contra Manual p. 16 / p. 25
  const z01 = BLACK_PLAGUE_ZOMBIE_DECK[0];
  assert.equal(z01.id, "Z01");
  assert.deepEqual(z01.levels.blue, { kind: "none" });
  assert.deepEqual(z01.levels.yellow, { kind: "spawn", enemyTypeId: "runner", count: 2 });
  assert.deepEqual(z01.levels.orange, { kind: "spawn", enemyTypeId: "walker", count: 5 });
  assert.deepEqual(z01.levels.red, { kind: "spawn", enemyTypeId: "fatty", count: 2 });

  // Valida contra docs/entradas.csv
  const entradasRows = readRepoCsv("docs/entradas.csv");
  assert.equal(entradasRows.length, 54);
  for (let i = 0; i < 54; i++) {
    const [csvId, csvCat] = entradasRows[i].split(",");
    assert.equal(BLACK_PLAGUE_ZOMBIE_DECK[i].id, csvId);
    assert.equal(BLACK_PLAGUE_ZOMBIE_DECK[i].labelPt, csvCat);
  }

  // Valida contra docs/cartas.csv (linhas Z01–Z54)
  const cartasZRows = readRepoCsv("docs/cartas.csv").filter((line) => line.startsWith("Z"));
  assert.equal(cartasZRows.length, 54);
  for (let i = 0; i < 54; i++) {
    const cols = cartasZRows[i].split(",");
    const csvId = cols[0];
    const csvLabelPt = cols[1];
    const csvLabelEn = cols[12];
    assert.equal(BLACK_PLAGUE_ZOMBIE_DECK[i].id, csvId);
    assert.equal(BLACK_PLAGUE_ZOMBIE_DECK[i].labelPt, csvLabelPt);
    assert.equal(BLACK_PLAGUE_ZOMBIE_DECK[i].labelEn, csvLabelEn);
  }
});

void test("BP-03 Unit: conservação de 54 cartas e reembaralhamento automático quando drawPile esvazia", () => {
  const rng = createSeededRandom(42);
  let deck = createZombieDeckState({ random: rng, shuffle: true });
  assert.equal(checkZombieDeckConservation(deck).valid, true);

  let reshuffleCount = 0;
  for (let i = 0; i < 60; i++) {
    const draw = drawZombieCard(deck, rng);
    deck = draw.deck;
    if (draw.reshuffled) reshuffleCount += 1;
    assert.equal(checkZombieDeckConservation(deck).valid, true);
  }

  assert.equal(reshuffleCount, 1);
  assert.equal(deck.drawPile.length, 48);
  assert.equal(deck.discardPile.length, 6);
});

void test("BP-03 Unit: Extra Activation (Z37–Z40) sem efeito em Blue e ativo em Yellow/Orange/Red", () => {
  const tokens: BoardSpawnToken[] = [
    { id: "sp-1", zoneId: "S1", kind: "standard", color: "red", active: true, clockwiseOrder: 0 },
  ];
  const baseDeck = createZombieDeckState({ shuffle: false });
  const deckWithZ38First = {
    ...baseDeck,
    drawPile: ["Z38", ...baseDeck.drawPile.filter((id) => id !== "Z38")],
  };
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);

  // Nível Blue: sem efeito!
  const blueRes = resolveSpawnStep(
    { spawnState, deck: deckWithZ38First, spawnTokens: tokens },
    { dangerLevel: "blue" },
  );
  assert.equal(blueRes.extraActivations.length, 0);
  assert.ok(
    blueRes.events.some((e) => e.type === "EXTRA_ACTIVATION_IGNORED_BLUE" && e.cardId === "Z38"),
  );

  // Níveis Yellow, Orange e Red: dispara Extra Activation para 'walker'
  for (const level of ["yellow", "orange", "red"] as const) {
    const res = resolveSpawnStep(
      { spawnState, deck: deckWithZ38First, spawnTokens: tokens },
      { dangerLevel: level },
    );
    assert.equal(res.extraActivations.length, 1);
    assert.equal(res.extraActivations[0].enemyTypeId, "walker");
    assert.equal(res.extraActivations[0].reason, "EXTRA_ACTIVATION_CARD");
  }
});

void test("BP-03 Unit: Double Spawn simples (2x), encadeado (2x -> 4x) e wrap-around na última Spawn Zone", () => {
  const tokens: BoardSpawnToken[] = [
    { id: "sp-1", zoneId: "S1", kind: "standard", color: "red", active: true, clockwiseOrder: 1 },
    { id: "sp-2", zoneId: "S2", kind: "standard", color: "red", active: true, clockwiseOrder: 2 },
    { id: "sp-3", zoneId: "S3", kind: "standard", color: "red", active: true, clockwiseOrder: 3 },
  ];
  const baseDeck = createZombieDeckState({ shuffle: false });
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);

  // Cenário 1: Double Spawn encadeado (S1 compra Z47 -> S2 compra Z48 + Z49 -> S3 compra 4 cartas: Z04, Z05, Z06, Z07)
  const chainedOrder = ["Z47", "Z48", "Z49", "Z04", "Z05", "Z06", "Z07"];
  const chainedDeck = {
    ...baseDeck,
    drawPile: [...chainedOrder, ...baseDeck.drawPile.filter((id) => !chainedOrder.includes(id))],
  };

  const chainedRes = resolveSpawnStep(
    { spawnState, deck: chainedDeck, spawnTokens: tokens },
    { dangerLevel: "blue" },
  );
  assert.equal(chainedRes.wrappedAround, false);
  assert.deepEqual(chainedRes.resolvedZoneOrder, ["S1", "S2", "S3"]);
  assert.equal(chainedRes.drawnCards.filter((c) => c.zoneId === "S1").length, 1);
  assert.equal(chainedRes.drawnCards.filter((c) => c.zoneId === "S2").length, 2);
  assert.equal(chainedRes.drawnCards.filter((c) => c.zoneId === "S3").length, 4);
  // Em Blue: Z04(1W) + Z05(1W) + Z06(1W) + Z07(2W) = 5 Walkers em S3
  assert.equal(chainedRes.spawnedEnemies.filter((e) => e.zoneId === "S3").length, 5);
  assert.equal(checkPoolConservation(chainedRes.spawnState).valid, true);

  // Cenário 2: Double Spawn na última Spawn Zone (S3) faz wrap-around para S1 (1ª Spawn Zone) com 2 cartas!
  const wrapOrder = ["Z04", "Z05", "Z47", "Z06", "Z07"];
  const wrapDeck = {
    ...baseDeck,
    drawPile: [...wrapOrder, ...baseDeck.drawPile.filter((id) => !wrapOrder.includes(id))],
  };
  const wrapRes = resolveSpawnStep(
    { spawnState, deck: wrapDeck, spawnTokens: tokens },
    { dangerLevel: "blue" },
  );
  assert.equal(wrapRes.wrappedAround, true);
  assert.deepEqual(wrapRes.resolvedZoneOrder, ["S1", "S2", "S3", "S1"]);
  const wrapDrawsOnS1 = wrapRes.drawnCards.filter((c) => c.zoneId === "S1" && c.wrapAroundPass);
  assert.equal(wrapDrawsOnS1.length, 2);
  assert.deepEqual(
    wrapDrawsOnS1.map((c) => c.cardId),
    ["Z06", "Z07"],
  );
});

void test("BP-03 Unit: Colored Spawn Zones bloqueadas vs desbloqueadas e escala para 7+ sobreviventes", () => {
  const tokens: BoardSpawnToken[] = [
    { id: "sp-red", zoneId: "S1", kind: "standard", color: "red", active: true, clockwiseOrder: 1 },
    {
      id: "sp-blue",
      zoneId: "S2",
      kind: "colored",
      color: "blue",
      active: false,
      clockwiseOrder: 2,
    },
  ];
  const baseDeck = createZombieDeckState({ shuffle: false });
  const deck = {
    ...baseDeck,
    drawPile: [
      "Z04",
      "Z05",
      "Z06",
      ...baseDeck.drawPile.filter((id) => !["Z04", "Z05", "Z06"].includes(id)),
    ],
  };
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);

  // Blue ainda bloqueada -> apenas S1 spawna
  const lockedRes = resolveSpawnStep(
    { spawnState, deck, spawnTokens: tokens },
    { dangerLevel: "blue" },
  );
  assert.deepEqual(lockedRes.resolvedZoneOrder, ["S1"]);

  // Blue desbloqueada -> S1 e S2 em ordem horária
  const unlockedRes = resolveSpawnStep(
    { spawnState, deck, spawnTokens: tokens },
    { dangerLevel: "blue", unlockedColors: ["blue"] },
  );
  assert.deepEqual(unlockedRes.resolvedZoneOrder, ["S1", "S2"]);

  // Regra 7+ sobreviventes (p. 37): 7-8 -> +1 token (limite 7), 9-10 -> +2 tokens (limite 8)
  assert.equal(getAdditionalSpawnTokensForSurvivors(6), 0);
  assert.equal(getAdditionalSpawnTokensForSurvivors(7), 1);
  assert.equal(getAdditionalSpawnTokensForSurvivors(8), 1);
  assert.equal(getAdditionalSpawnTokensForSurvivors(9), 2);
  assert.equal(getSpawnTokenDefeatLimit(6), 6);
  assert.equal(getSpawnTokenDefeatLimit(7), 7);
  assert.equal(getSpawnTokenDefeatLimit(10), 8);

  const scaled = applySevenPlusSurvivorsScaling(tokens, 8);
  assert.equal(scaled.length, 3);
  const res7p = resolveSpawnStep(
    { spawnState, deck, spawnTokens: tokens },
    { dangerLevel: "blue", survivorCount: 8 },
  );
  // S1 ativa + 1 token extra empilhado em S1 = 2 spawns em S1
  assert.deepEqual(res7p.resolvedZoneOrder, ["S1", "S1"]);
});

void test("BP-03 Unit: ciclo de vida do Necromante (spawn + token + spawn imediato, 2ª carta Extra Activation, fuga, derrota 6 tokens, recompensa de eliminação)", () => {
  const baseDeck = createZombieDeckState({ shuffle: false });
  const deck = {
    ...baseDeck,
    drawPile: ["Z04", ...baseDeck.drawPile.filter((id) => id !== "Z04")],
  };
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);
  const initialTokens: BoardSpawnToken[] = [
    { id: "sp-1", zoneId: "S1", kind: "standard", color: "red", active: true, clockwiseOrder: 1 },
    { id: "sp-2", zoneId: "S2", kind: "standard", color: "red", active: true, clockwiseOrder: 2 },
    { id: "sp-3", zoneId: "S3", kind: "standard", color: "red", active: true, clockwiseOrder: 3 },
    { id: "sp-4", zoneId: "S4", kind: "standard", color: "red", active: true, clockwiseOrder: 4 },
    { id: "sp-5", zoneId: "S5", kind: "standard", color: "red", active: true, clockwiseOrder: 5 },
  ];

  // 1. Entrada do Necromante em S1: coloca Necromante + 6º token (Necromancer Spawn Token) + compra Z04 (1 Walker)
  const entered = spawnNecromancer({
    spawnState,
    deck,
    spawnTokens: initialTokens,
    zoneId: "S1",
    dangerLevel: "blue",
  });
  assert.ok(entered.spawnedNecromancer);
  assert.ok(entered.createdToken);
  assert.equal(entered.createdToken.kind, "necromancer");
  assert.equal(entered.spawnTokens.length, 6);
  assert.equal(entered.immediateDrawnCardId, "Z04");
  assert.equal(entered.immediateSpawnedEnemies.length, 1);
  assert.equal(entered.extraActivationNecromancers, false);

  // 2. Segunda carta de Necromante com Necromante já em jogo (1 miniatura): dispara Extra Activation!
  const secondCard = spawnNecromancer({
    spawnState: entered.spawnState,
    deck: entered.deck,
    spawnTokens: entered.spawnTokens,
    zoneId: "S2",
    dangerLevel: "blue",
  });
  assert.equal(secondCard.spawnedNecromancer, null);
  assert.equal(secondCard.extraActivationNecromancers, true);
  assert.deepEqual(secondCard.extraActivationTypes, ["necromancer"]);

  // 3. Fuga ao entrar em Spawn Zone diferente (S2) com 6 tokens no tabuleiro -> derrota imediata + token vira Red!
  const escaped = resolveNecromancerEscape({
    spawnState: entered.spawnState,
    spawnTokens: entered.spawnTokens,
    necromancerId: entered.spawnedNecromancer.id,
    currentZoneId: "S2",
    entrySpawnZoneId: "S1",
    survivorCount: 6,
  });
  assert.equal(escaped.escaped, true);
  assert.equal(escaped.reason, "escape_spawn_zone");
  assert.equal(escaped.convertedTokenId, entered.createdToken.id);
  assert.equal(
    escaped.spawnTokens.find((t) => t.id === entered.createdToken!.id)?.kind,
    "standard",
  );
  assert.equal(escaped.totalSpawnTokens, 6);
  assert.equal(escaped.defeatTriggered, true);
  assert.equal(checkPoolConservation(escaped.spawnState).valid, true);

  // 4. Fuga imediata quando todas as Spawn Zones estão na mesma zona
  const sameZoneTokens: BoardSpawnToken[] = [
    {
      id: "sp-only",
      zoneId: "S1",
      kind: "standard",
      color: "red",
      active: true,
      clockwiseOrder: 1,
    },
    {
      id: "nt-only",
      zoneId: "S1",
      kind: "necromancer",
      color: "purple",
      active: true,
      clockwiseOrder: 2,
      ownerNecromancerId: entered.spawnedNecromancer.id,
    },
  ];
  const immediateEscape = resolveNecromancerEscape({
    spawnState: entered.spawnState,
    spawnTokens: sameZoneTokens,
    necromancerId: entered.spawnedNecromancer.id,
    currentZoneId: "S1",
    entrySpawnZoneId: "S1",
  });
  assert.equal(immediateEscape.escaped, true);
  assert.equal(immediateEscape.reason, "all_spawns_same_zone");
  assert.equal(immediateEscape.defeatTriggered, false);

  // 5. Recompensa de eliminação: jogador escolhe remover sp-3; token do Necromante permanece e vira Red padrão
  const killReward = resolveNecromancerKillReward(
    entered.spawnTokens,
    "sp-3",
    entered.spawnedNecromancer.id,
  );
  assert.equal(killReward.ok, true);
  assert.equal(killReward.removedTokenId, "sp-3");
  assert.equal(killReward.spawnTokens.length, 5);
  assert.equal(killReward.convertedTokenId, entered.createdToken.id);
  assert.equal(
    killReward.spawnTokens.find((t) => t.id === entered.createdToken!.id)?.kind,
    "standard",
  );
});

void test("BP-03 Unit + Regression: resolveBuildingSpawn usa baralho oficial (não 1d6), segue ordem do jogador e nunca spawna em vault", () => {
  const baseDeck = createZombieDeckState({ shuffle: false });
  const order = ["Z04", "Z07", "Z08"];
  const deck = {
    ...baseDeck,
    drawPile: [...order, ...baseDeck.drawPile.filter((id) => !order.includes(id))],
  };
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);

  const res = resolveBuildingSpawn(
    { spawnState, deck },
    [
      { id: "room-C", kind: "building" },
      { id: "vault-1", kind: "vault" },
      { id: "room-A", kind: "building" },
    ],
    { dangerLevel: "blue" },
  );

  // Vault foi pulada; apenas room-C e room-A receberam cartas na ordem escolhida pelo jogador
  assert.deepEqual(res.skippedVaultZoneIds, ["vault-1"]);
  assert.deepEqual(res.resolvedZoneOrder, ["room-C", "room-A"]);
  assert.deepEqual(
    res.drawnCards.map((c) => ({ zoneId: c.zoneId, cardId: c.cardId })),
    [
      { zoneId: "room-C", cardId: "Z04" },
      { zoneId: "room-A", cardId: "Z07" },
    ],
  );
  // Determinismo exato pelo baralho oficial: Z04 = 1 Walker em room-C, Z07 = 2 Walkers em room-A, 0 em vault-1
  assert.equal(res.spawnedEnemies.filter((e) => e.zoneId === "room-C").length, 1);
  assert.equal(res.spawnedEnemies.filter((e) => e.zoneId === "room-A").length, 2);
  assert.equal(res.spawnedEnemies.filter((e) => e.zoneId === "vault-1").length, 0);
  assert.equal(checkZombieDeckConservation(res.deck).valid, true);
  assert.equal(checkPoolConservation(res.spawnState).valid, true);
});
