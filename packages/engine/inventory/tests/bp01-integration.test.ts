import test from "node:test";
import assert from "node:assert/strict";
import { createGraph, hasLineOfSight, traceMultiZoneMove } from "../../navigation/index.ts";
import {
  createEquipmentDeck,
  discardEquipmentCard,
  drawEquipmentCard,
  isVaultCard,
  type ItemDefinition,
} from "../../equipment/index.ts";
import {
  checkInventoryConservation,
  clearInventoryToDiscard,
  consumeFoodForXp,
  createInventory,
  listAllInventoryItems,
  reorganizeInventory,
  resolveSearchLoot,
  searchItem,
  tradeAndReorganize,
} from "../index.ts";

const DEFS: Readonly<Record<string, ItemDefinition>> = {
  aaahh: { id: "aaahh", name: "Aaahh!!", category: "event", kind: "event" },
  dagger: {
    id: "dagger",
    name: "Adaga",
    category: "weapon",
    handsRequired: 1,
    slotRestriction: "hand",
  },
  sword: {
    id: "sword",
    name: "Espada",
    category: "weapon",
    handsRequired: 1,
    slotRestriction: "hand",
  },
  longbow: {
    id: "longbow",
    name: "Arco Longo",
    category: "weapon",
    handsRequired: 1,
    slotRestriction: "hand",
  },
  torch: {
    id: "torch",
    name: "Tocha",
    category: "utility",
    handsRequired: 1,
    slotRestriction: "hand",
  },
  chainmail: {
    id: "chainmail",
    name: "Cota de Malha",
    category: "armor",
    equippableInArmorSlot: true,
    slotRestriction: "body",
  },
  arrows: {
    id: "plenty-of-arrows",
    name: "Muitas Flechas",
    category: "utility",
    slotRestriction: "backpack",
  },
  apples: { id: "apples", name: "Maçãs", category: "consumable", kind: "food", xpBonus: 1 },
  water: { id: "water", name: "Água", category: "consumable", kind: "food", xpBonus: 1 },
  meat: { id: "salted-meat", name: "Carne Seca", category: "consumable", kind: "food", xpBonus: 1 },
  inferno: { id: "inferno", name: "Inferno", category: "spell", handsRequired: 1, vault: true },
};

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

void test("integração BP-01: navegação + Search + Aaahh!! + inventário cheio 8/8 + morte + exclusão de Vault + conservação exata", () => {
  const rng = createRng(2026);

  // 1. Tabuleiro com rua, prédio (2 salas) e Vault
  const board = createGraph({
    zones: [
      { id: "S1", tileId: "t1", category: "street" },
      { id: "S2", tileId: "t1", category: "street" },
      { id: "R1", tileId: "t1", category: "room" },
      { id: "R2", tileId: "t1", category: "room" },
      { id: "V1", tileId: "t2", category: "vault" },
    ],
    connections: [
      {
        id: "c1",
        from: "S1",
        to: "S2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
      {
        id: "c2",
        from: "S2",
        to: "R1",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },
      {
        id: "c3",
        from: "R1",
        to: "R2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },
      {
        id: "c4",
        from: "R2",
        to: "V1",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
    ],
  });

  // Movimento multi-zona interrompido por zumbi em S2, depois livre até R1
  const blockedMove = traceMultiZoneMove(board, "S1", ["S2", "R1"], ["S2"]);
  assert.equal(blockedMove.stoppedByZombie, true);
  assert.equal(blockedMove.stoppedZoneId, "S2");

  const clearMove = traceMultiZoneMove(board, "S1", ["S2", "R1"], []);
  assert.equal(clearMove.stoppedByZombie, false);
  assert.equal(clearMove.stoppedZoneId, "R1");
  assert.equal(hasLineOfSight(board, "S2", "R1"), true);
  assert.equal(hasLineOfSight(board, "S2", "R2"), false);
  assert.equal(hasLineOfSight(board, "R2", "V1"), false);

  // 2. Baralho com 10 cartas (incluindo Aaahh!! e artefato Vault Inferno)
  let deck = createEquipmentDeck([
    { definition: DEFS.aaahh, copies: 1 },
    { definition: DEFS.sword, copies: 1 },
    { definition: DEFS.torch, copies: 1 },
    { definition: DEFS.chainmail, copies: 1 },
    { definition: DEFS.apples, copies: 1 },
    { definition: DEFS.water, copies: 1 },
    { definition: DEFS.meat, copies: 1 },
    { definition: DEFS.dagger, copies: 1 },
    { definition: DEFS.arrows, copies: 1 },
    { definition: DEFS.longbow, copies: 1 },
  ]);
  // Adiciona definição de Inferno ao baralho (simulando artefato obtido no Vault)
  deck = {
    ...deck,
    definitions: { ...deck.definitions, inferno: DEFS.inferno },
  };
  const infernoCard = { instanceId: "inferno#1", definitionId: "inferno" };
  const totalCardsInSystem = 11; // 10 do deck + 1 artefato Vault

  let nelly = createInventory("nelly", undefined, { hands: [infernoCard] });
  let silas = createInventory("silas");

  assert.equal(checkInventoryConservation(deck, [nelly, silas], totalCardsInSystem).valid, true);

  // 3. Search 1: compra Aaahh!! -> sinaliza emboscada sem ocupar slot de inventário
  const ambushSearch = searchItem(deck, nelly, { random: rng });
  assert.equal(ambushSearch.ok, true);
  assert.equal(ambushSearch.ambush, true);
  assert.equal(ambushSearch.spawnType, "walker");
  assert.equal(listAllInventoryItems(ambushSearch.inventory).length, 1); // apenas inferno#1
  deck = ambushSearch.deck;
  nelly = ambushSearch.inventory;
  assert.equal(
    deck.discardPile.some((c) => c.definitionId === "aaahh"),
    true,
  );

  // 4. Preenche o restante do inventário da Nelly até 8/8 (2 mãos + 1 body + 5 mochila)
  const drawAndPlace = () => {
    const d = drawEquipmentCard(deck, { random: rng });
    assert.equal(d.ok, true);
    assert.equal(d.ambush, false);
    deck = d.deck;
    return d.card;
  };

  const sword = drawAndPlace();
  const torch = drawAndPlace();
  const chainmail = drawAndPlace();
  const apples = drawAndPlace();
  const water = drawAndPlace();
  const meat = drawAndPlace();
  const dagger = drawAndPlace();

  nelly = createInventory("nelly", undefined, {
    hands: [infernoCard, sword],
    armor: chainmail,
    backpack: [torch, apples, water, meat, dagger],
  });
  assert.equal(listAllInventoryItems(nelly).length, 8);
  assert.equal(checkInventoryConservation(deck, [nelly, silas], totalCardsInSystem).valid, true);

  // 5. Search com inventário cheio (8/8): compra arrows, resolveSearchLoot descarta water -> discardPile
  const drawnArrows = drawAndPlace();
  const loot = resolveSearchLoot(nelly, drawnArrows, water.instanceId, {
    definitions: deck.definitions,
  });
  assert.equal(loot.ok, true);
  assert.equal(loot.discardedCard?.instanceId, water.instanceId);
  nelly = loot.inventory;
  deck = discardEquipmentCard(deck, loot.discardedCard);
  assert.equal(listAllInventoryItems(nelly).length, 8);

  // Reorganização gratuita pós-Search
  const postSearchReorg = reorganizeInventory(
    nelly,
    [{ type: "swap", instanceIdA: sword.instanceId, instanceIdB: torch.instanceId }],
    { definitions: deck.definitions, free: true, reason: "post_search" },
  );
  assert.equal(postSearchReorg.ok, true);
  nelly = postSearchReorg.inventory;

  // 6. Consumo de comida por +1 XP (apples -> discardPile)
  const eaten = consumeFoodForXp(nelly, apples.instanceId, deck.definitions);
  assert.equal(eaten.ok, true);
  assert.equal(eaten.xpGained, 1);
  nelly = eaten.inventory;
  deck = discardEquipmentCard(deck, eaten.discardedCard!);

  // 7. Troca assimétrica: Nelly entrega sword para Silas na mesma zona
  const trade = tradeAndReorganize(nelly, silas, {
    giveToB: [sword.instanceId],
    giveToA: [],
    reorganizeB: [{ type: "move", instanceId: sword.instanceId, to: "leftHand" }],
    requireSameZone: true,
    zoneIdA: "R1",
    zoneIdB: "R1",
    definitions: deck.definitions,
  });
  assert.equal(trade.ok, true);
  nelly = trade.invA;
  silas = trade.invB;

  assert.equal(checkInventoryConservation(deck, [nelly, silas], totalCardsInSystem).valid, true);

  // 8. Morte da Nelly: todas as cartas vão para o baralho (normais -> discardPile, inferno -> removedVaultCards)
  const death = clearInventoryToDiscard(nelly);
  nelly = death.inventory;
  assert.equal(listAllInventoryItems(nelly).length, 0);
  for (const card of death.discardedCards) {
    deck = discardEquipmentCard(deck, card);
  }

  assert.equal(deck.removedVaultCards?.length, 1);
  assert.equal(deck.removedVaultCards?.[0].definitionId, "inferno");
  assert.equal(checkInventoryConservation(deck, [nelly, silas], totalCardsInSystem).valid, true);

  // 9. Esgotar drawPile e reembaralhar várias vezes: Vault nunca volta e conservação permanece exata
  const heldBySilas = [silas];
  let drewAfterReshuffle = false;
  for (let i = 0; i < 15; i++) {
    const draw = drawEquipmentCard(deck, { random: rng });
    assert.equal(draw.ok, true);
    assert.equal(isVaultCard(draw.card, deck.definitions), false);
    assert.notEqual(draw.card.definitionId, "inferno");
    if (draw.reshuffled) drewAfterReshuffle = true;
    if (!draw.ambush) {
      deck = discardEquipmentCard(draw.deck, draw.card);
    } else {
      deck = draw.deck;
    }
    const conservation = checkInventoryConservation(
      deck,
      [nelly, ...heldBySilas],
      totalCardsInSystem,
    );
    assert.equal(conservation.valid, true);
    assert.equal(conservation.duplicateInstanceIds.length, 0);
  }
  assert.equal(drewAfterReshuffle, true);
});
