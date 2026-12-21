import test from "node:test";
import assert from "node:assert/strict";
import {
  countDeckCards,
  createEquipmentDeck,
  discardEquipmentCard,
  drawEquipmentCard,
  isAaahhCard,
  isVaultCard,
  type ItemDefinition,
} from "../index.ts";

const DAGGER: ItemDefinition = {
  id: "dagger",
  name: "Adaga",
  category: "weapon",
  handsRequired: 1,
};
const TORCH: ItemDefinition = { id: "torch", name: "Tocha", category: "utility", handsRequired: 1 };
const AAAHH: ItemDefinition = { id: "aaahh", name: "Aaahh!!", category: "event", kind: "event" };
const INFERNO: ItemDefinition = {
  id: "inferno",
  name: "Inferno",
  category: "spell",
  handsRequired: 1,
  vault: true,
};
const ORCISH_CROSSBOW: ItemDefinition = {
  id: "orcish-crossbow",
  name: "Besta Orc",
  category: "weapon",
  handsRequired: 1,
  vault: true,
};

function createDeterministicRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

void test("drawEquipmentCard: reembaralha automaticamente por padrão quando drawPile esvazia", () => {
  const rng = createDeterministicRng(42);
  let deck = createEquipmentDeck([
    { definition: DAGGER, copies: 1 },
    { definition: TORCH, copies: 1 },
  ]);

  const d1 = drawEquipmentCard(deck, { random: rng });
  assert.equal(d1.ok, true);
  assert.equal(d1.reshuffled, false);
  deck = discardEquipmentCard(d1.deck, d1.card);

  const d2 = drawEquipmentCard(deck, { random: rng });
  assert.equal(d2.ok, true);
  assert.equal(d2.reshuffled, false);
  deck = discardEquipmentCard(d2.deck, d2.card);

  assert.equal(deck.drawPile.length, 0);
  assert.equal(deck.discardPile.length, 2);

  // Sem passar reshuffleDiscardWhenEmpty, deve reembaralhar automaticamente (default true)
  const d3 = drawEquipmentCard(deck, { random: rng });
  assert.equal(d3.ok, true);
  assert.equal(d3.reshuffled, true);
  assert.equal(d3.deck.drawPile.length, 1);
  assert.equal(d3.deck.discardPile.length, 0);
  assert.equal(countDeckCards(d3.deck) + 1, 2);
});

void test("regressão BP-01: cartas vault:true descartadas NUNCA reaparecem após reembaralhamento", () => {
  const rng = createDeterministicRng(1337);
  let deck = createEquipmentDeck([
    { definition: DAGGER, copies: 2 },
    { definition: INFERNO, copies: 1 },
    { definition: ORCISH_CROSSBOW, copies: 1 },
  ]);

  assert.equal(isVaultCard(INFERNO), true);
  assert.equal(isVaultCard(DAGGER), false);

  // Retira todas as 4 cartas iniciais e descarta todas
  const drawnIds: string[] = [];
  for (let i = 0; i < 4; i++) {
    const res = drawEquipmentCard(deck, { random: rng });
    assert.equal(res.ok, true);
    drawnIds.push(res.card.definitionId);
    deck = discardEquipmentCard(res.deck, res.card);
  }

  // Cartas de Vault devem ter ido para removedVaultCards, não para discardPile
  assert.equal(deck.discardPile.length, 2);
  assert.equal(deck.removedVaultCards?.length, 2);
  assert.equal(countDeckCards(deck), 4);

  // Mesmo se uma carta Vault entrar manualmente em discardPile, o reembaralhamento a segrega
  const poisonedDeck = {
    ...deck,
    drawPile: [],
    discardPile: [...deck.discardPile, { instanceId: "inferno#1", definitionId: "inferno" }],
    removedVaultCards: [{ instanceId: "orcish-crossbow#1", definitionId: "orcish-crossbow" }],
  };

  let current: typeof deck = poisonedDeck;
  for (let round = 0; round < 10; round++) {
    const draw = drawEquipmentCard(current, { random: rng });
    assert.equal(draw.ok, true);
    assert.equal(isVaultCard(draw.card, current.definitions), false);
    assert.notEqual(draw.card.definitionId, "inferno");
    assert.notEqual(draw.card.definitionId, "orcish-crossbow");
    current = discardEquipmentCard(draw.deck, draw.card);
  }

  assert.equal(current.removedVaultCards?.length, 2);
  assert.equal(countDeckCards(current), 4);
});

void test("drawEquipmentCard: detecta Aaahh!! (E01-E04), envia imediatamente ao discardPile e sinaliza ambush Walker", () => {
  const deck0 = createEquipmentDeck([
    { definition: AAAHH, copies: 2 },
    { definition: DAGGER, copies: 1 },
  ]);

  assert.equal(isAaahhCard(AAAHH), true);
  assert.equal(isAaahhCard(DAGGER), false);

  const res1 = drawEquipmentCard(deck0);
  assert.equal(res1.ok, true);
  assert.equal(res1.card.definitionId, "aaahh");
  assert.equal(res1.ambush, true);
  assert.equal(res1.spawnType, "walker");
  // Aaahh!! já foi para discardPile e total do baralho permanece conservado (3)
  assert.equal(res1.deck.drawPile.length, 2);
  assert.equal(res1.deck.discardPile.length, 1);
  assert.equal(res1.deck.discardPile[0].instanceId, res1.card.instanceId);
  assert.equal(countDeckCards(res1.deck), 3);

  const res2 = drawEquipmentCard(res1.deck);
  assert.equal(res2.ok, true);
  assert.equal(res2.ambush, true);
  assert.equal(res2.deck.discardPile.length, 2);

  // Próxima carta é normal (Adaga)
  const res3 = drawEquipmentCard(res2.deck);
  assert.equal(res3.ok, true);
  assert.equal(res3.ambush, false);
  assert.equal(res3.spawnType, undefined);
  assert.equal(res3.card.definitionId, "dagger");
});

void test("drawEquipmentCard: quando apenas cartas de Vault foram descartadas, retorna DECK_EXHAUSTED", () => {
  let deck = createEquipmentDeck([{ definition: INFERNO, copies: 1 }]);
  const d1 = drawEquipmentCard(deck);
  assert.equal(d1.ok, true);
  deck = discardEquipmentCard(d1.deck, d1.card);

  const d2 = drawEquipmentCard(deck);
  assert.equal(d2.ok, false);
  assert.equal(d2.errorCode, "DECK_EXHAUSTED");
  assert.equal(d2.deck.removedVaultCards?.length, 1);
});
