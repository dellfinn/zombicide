import assert from "node:assert/strict";
import test from "node:test";
import {
  BLACK_PLAGUE_CORE_MINIATURES,
  BLACK_PLAGUE_ZOMBIE_DECK,
  checkPoolConservation,
  checkZombieDeckConservation,
  createSpawnState,
  createZombieDeckState,
  resolveBuildingSpawn,
  resolveSpawnStep,
  type ZombieDeckState,
} from "../index.ts";
import { drawCardsForSlot, resolveSpawnSequence } from "../internal/spawnSequence.ts";
import * as spawnStepModule from "../spawnStep.ts";

function makeStackedDeck(topCardIds: readonly string[]): ZombieDeckState {
  const base = createZombieDeckState({ shuffle: false });
  const validIds = new Set(BLACK_PLAGUE_ZOMBIE_DECK.map((c) => c.id));
  const topSet = new Set(topCardIds);
  for (const id of topCardIds) {
    assert.ok(validIds.has(id), `Carta ${id} deve existir no baralho oficial.`);
  }
  const restIds = BLACK_PLAGUE_ZOMBIE_DECK.filter((c) => !topSet.has(c.id)).map((c) => c.id);
  return {
    ...base,
    drawPile: [...topCardIds, ...restIds],
    discardPile: [],
  };
}

void test("spawning/internal/spawnSequence: drawCardsForSlot separa Double Spawn e conserva 54 cartas", () => {
  // Z47 é Double Spawn; Z01 é Standard
  const deck = makeStackedDeck(["Z47", "Z01"]);
  const res = drawCardsForSlot({
    deck,
    slot: { zoneId: "z1", tokenId: "tok-1" },
    count: 2,
    isWrapPass: false,
  });

  assert.equal(res.doubleSpawnCount, 1);
  assert.equal(res.nonDoubleCards.length, 1);
  assert.equal(res.nonDoubleCards[0].id, "Z01");
  assert.equal(res.drawnCards.length, 2);
  assert.equal(res.events.length, 2);
  assert.equal(checkZombieDeckConservation(res.deck).valid, true);
});

void test("spawning/internal/spawnSequence: estoque exato de miniaturas + STOCK_EXHAUSTED + conservação", () => {
  const highWalkerCard = BLACK_PLAGUE_ZOMBIE_DECK.find(
    (c) =>
      c.category === "standard" &&
      c.levels.red.kind === "spawn" &&
      c.levels.red.enemyTypeId === "walker" &&
      c.levels.red.count >= 3,
  );
  assert.ok(highWalkerCard, "Deve existir carta standard que spawne >= 3 Walkers em Red.");

  const spawnState = createSpawnState({
    walker: 2,
    runner: 2,
    fatty: 2,
    abomination: 1,
    necromancer: 1,
  });
  const deck = makeStackedDeck([highWalkerCard.id]);

  const res = resolveSpawnSequence({
    spawnState,
    deck,
    spawnTokens: [],
    slots: [{ zoneId: "z1", tokenId: "tok-1" }],
    dangerLevel: "red",
  });

  assert.equal(res.spawnedEnemies.length, 2);
  assert.equal(res.extraActivations.length, 1);
  assert.equal(res.extraActivations[0].reason, "STOCK_EXHAUSTED");
  assert.equal(res.extraActivations[0].enemyTypeId, "walker");
  assert.equal(checkPoolConservation(res.spawnState).valid, true);
  assert.equal(checkZombieDeckConservation(res.deck).valid, true);
});

void test("spawning/internal/spawnSequence: Extra Activation ignorada em Blue e disparada em Yellow", () => {
  // Z37 é Extra Activation (Walkers)
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);
  const deckBlue = makeStackedDeck(["Z37"]);
  const blueRes = resolveSpawnSequence({
    spawnState,
    deck: deckBlue,
    spawnTokens: [],
    slots: [{ zoneId: "z1" }],
    dangerLevel: "blue",
  });
  assert.equal(blueRes.extraActivations.length, 0);
  assert.ok(blueRes.events.some((e) => e.type === "EXTRA_ACTIVATION_IGNORED_BLUE"));
  assert.equal(checkZombieDeckConservation(blueRes.deck).valid, true);

  const deckYellow = makeStackedDeck(["Z37"]);
  const yellowRes = resolveSpawnSequence({
    spawnState,
    deck: deckYellow,
    spawnTokens: [],
    slots: [{ zoneId: "z1" }],
    dangerLevel: "yellow",
  });
  assert.equal(yellowRes.extraActivations.length, 1);
  assert.equal(yellowRes.extraActivations[0].reason, "EXTRA_ACTIVATION_CARD");
  assert.equal(checkZombieDeckConservation(yellowRes.deck).valid, true);
});

void test("spawning/internal/spawnSequence: Double Spawn com wrap-around preserva conservação de cartas e miniaturas", () => {
  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);
  // Slot 1 compra Z01, Slot 2 (último) compra Z47 (Double Spawn) -> wrap-around para Slot 1 comprando Z02 e Z03
  const deck = makeStackedDeck(["Z01", "Z47", "Z02", "Z03"]);

  const res = resolveSpawnSequence({
    spawnState,
    deck,
    spawnTokens: [],
    slots: [{ zoneId: "z1" }, { zoneId: "z2" }],
    dangerLevel: "blue",
  });

  assert.equal(res.wrappedAround, true);
  assert.deepEqual(res.resolvedZoneOrder, ["z1", "z2", "z1"]);
  assert.equal(res.drawnCards.length, 4);
  assert.equal(checkPoolConservation(res.spawnState).valid, true);
  assert.equal(checkZombieDeckConservation(res.deck).valid, true);
});

void test("spawning/spawnStep preserva exports públicos e ignora vaults em resolveBuildingSpawn", () => {
  assert.equal(spawnStepModule.resolveSpawnStep, resolveSpawnStep);
  assert.equal(spawnStepModule.resolveBuildingSpawn, resolveBuildingSpawn);

  const spawnState = createSpawnState(BLACK_PLAGUE_CORE_MINIATURES);
  const deck = createZombieDeckState({ shuffle: false });
  const res = resolveBuildingSpawn(
    { spawnState, deck },
    [
      { id: "vault:1", category: "vault" },
      { id: "room:1", category: "building" },
    ],
    { dangerLevel: "blue" },
  );

  assert.deepEqual(res.skippedVaultZoneIds, ["vault:1"]);
  assert.deepEqual(res.resolvedZoneOrder, ["room:1"]);
  assert.equal(checkPoolConservation(res.spawnState).valid, true);
  assert.equal(checkZombieDeckConservation(res.deck).valid, true);
});
