import test from "node:test";
import assert from "node:assert/strict";
import { createEquipmentDeck, type ItemDefinition } from "../../equipment/index.ts";
import {
  checkInventoryConservation,
  createInventory,
  discardItem,
  equipItem,
  findItemLocation,
  INVENTORY_ERROR_CODES,
  listAllInventoryItems,
  searchItem,
  tradeItems,
  unequipItem,
} from "../index.ts";

const SWORD: ItemDefinition = {
  id: "sword",
  name: "Espada Curta",
  category: "weapon",
  handsRequired: 1,
};
const GREATAXE: ItemDefinition = {
  id: "greataxe",
  name: "Machado Grande",
  category: "weapon",
  handsRequired: 2,
};
const CHAINMAIL: ItemDefinition = {
  id: "chainmail",
  name: "Cota de Malha",
  category: "armor",
  equippableInArmorSlot: true,
};
const TORCH: ItemDefinition = { id: "torch", name: "Tocha", category: "utility", handsRequired: 1 };

void test("C07: buscar, equipar, desequipar e descartar preservam conservação de exemplares", () => {
  const deck0 = createEquipmentDeck([
    { definition: SWORD, copies: 2 },
    { definition: CHAINMAIL, copies: 1 },
    { definition: TORCH, copies: 1 },
  ]);
  const totalCards = 4;

  let deck = deck0;
  let inv = createInventory("hero-1", { handCapacity: 2, backpackCapacity: 3 });

  // Busca 1: recebe sword#1 na mochila
  const s1 = searchItem(deck, inv);
  assert.equal(s1.ok, true);
  assert.equal(s1.item?.instanceId, "sword#1");
  deck = s1.deck;
  inv = s1.inventory;
  assert.equal(findItemLocation(inv, "sword#1")?.slot, "backpack");

  // Equipa sword#1 nas mãos
  const eq1 = equipItem(inv, "sword#1", "hands", deck.definitions);
  assert.equal(eq1.ok, true);
  inv = eq1.inventory;
  assert.equal(findItemLocation(inv, "sword#1")?.slot, "hands");

  // Busca sword#2 e chainmail#1
  const s2 = searchItem(deck, inv);
  assert.equal(s2.ok, true);
  deck = s2.deck;
  inv = s2.inventory;

  const s3 = searchItem(deck, inv);
  assert.equal(s3.ok, true);
  assert.equal(s3.item?.instanceId, "chainmail#1");
  deck = s3.deck;
  inv = s3.inventory;

  // Equipa armadura no slot de armadura
  const eqArmor = equipItem(inv, "chainmail#1", "armor", deck.definitions);
  assert.equal(eqArmor.ok, true);
  inv = eqArmor.inventory;
  assert.equal(inv.armor?.instanceId, "chainmail#1");

  // Recusa equipar espada no slot de armadura
  const badArmor = equipItem(inv, "sword#2", "armor", deck.definitions);
  assert.equal(badArmor.ok, false);
  assert.equal(badArmor.errorCode, INVENTORY_ERROR_CODES.INVALID_SLOT);
  assert.deepEqual(badArmor.inventory, inv);

  // Desequipa sword#1 de volta para a mochila
  const uneq = unequipItem(inv, "sword#1");
  assert.equal(uneq.ok, true);
  inv = uneq.inventory;
  assert.equal(findItemLocation(inv, "sword#1")?.slot, "backpack");

  // Descarta sword#2 -> vai para discardPile
  const disc = discardItem(inv, deck, "sword#2");
  assert.equal(disc.ok, true);
  assert.ok(disc.deck);
  inv = disc.inventory;
  deck = disc.deck;
  assert.equal(findItemLocation(inv, "sword#2"), undefined);
  assert.equal(deck.discardPile.length, 1);
  assert.equal(deck.discardPile[0].instanceId, "sword#2");

  const conservation = checkInventoryConservation(deck, [inv], totalCards);
  assert.equal(conservation.valid, true);
  assert.equal(conservation.totalFound, totalCards);
});

void test("C07: troca move carta da origem para um único destino e recusa atômica preserva ambas as mãos", () => {
  const deck = createEquipmentDeck([
    { definition: SWORD, copies: 2 },
    { definition: TORCH, copies: 2 },
  ]);

  const alice = createInventory(
    "alice",
    { handCapacity: 1, backpackCapacity: 1 },
    {
      hands: [{ instanceId: "sword#1", definitionId: "sword" }],
      backpack: [{ instanceId: "torch#1", definitionId: "torch" }],
    },
  );
  const bobFull = createInventory(
    "bob",
    { handCapacity: 1, backpackCapacity: 1 },
    {
      hands: [{ instanceId: "sword#2", definitionId: "sword" }],
      backpack: [{ instanceId: "torch#2", definitionId: "torch" }],
    },
  );

  // Transferência unilateral para Bob cheio falha atomicamente preservando ambos os inventários
  const rejected = tradeItems(alice, bobFull, ["sword#1"], [], {
    requireSameZone: true,
    fromZoneId: "A",
    toZoneId: "A",
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.errorCode, INVENTORY_ERROR_CODES.INVENTORY_FULL);
  assert.deepEqual(rejected.fromInventory, alice);
  assert.deepEqual(rejected.toInventory, bobFull);

  // Troca em zonas diferentes falha preservando ambos os inventários
  const wrongZone = tradeItems(alice, bobFull, ["sword#1"], ["sword#2"], {
    requireSameZone: true,
    fromZoneId: "A",
    toZoneId: "B",
  });
  assert.equal(wrongZone.ok, false);
  assert.equal(wrongZone.errorCode, INVENTORY_ERROR_CODES.NOT_SAME_ZONE);
  assert.deepEqual(wrongZone.fromInventory, alice);
  assert.deepEqual(wrongZone.toInventory, bobFull);

  // Troca 1-por-1 na mesma zona funciona mesmo com ambos cheios (espaço liberado atomicamente)
  const swapped = tradeItems(alice, bobFull, ["sword#1"], ["torch#2"], {
    requireSameZone: true,
    fromZoneId: "A",
    toZoneId: "A",
  });
  assert.equal(swapped.ok, true);
  assert.equal(findItemLocation(swapped.fromInventory, "sword#1"), undefined);
  assert.ok(findItemLocation(swapped.toInventory, "sword#1"));
  assert.equal(findItemLocation(swapped.toInventory, "torch#2"), undefined);
  assert.ok(findItemLocation(swapped.fromInventory, "torch#2"));
  assert.equal(swapped.events[0]?.type, "ITEM_TRANSFERRED");

  // Conservação garantida após troca
  const emptyDeck = { ...deck, drawPile: [], discardPile: [] };
  const check = checkInventoryConservation(
    emptyDeck,
    [swapped.fromInventory, swapped.toInventory],
    4,
  );
  assert.equal(check.valid, true);
});

void test("C07: com pilha e descarte vazios, busca informa esgotamento sem fabricar cartas; arma de duas mãos respeita limite", () => {
  const deck0 = createEquipmentDeck([{ definition: GREATAXE, copies: 1 }]);
  let deck = deck0;
  let inv = createInventory("hero-1", { handCapacity: 2, backpackCapacity: 2 });

  // Compra única carta
  const r1 = searchItem(deck, inv);
  assert.equal(r1.ok, true);
  deck = r1.deck;
  inv = r1.inventory;
  assert.equal(deck.drawPile.length, 0);
  assert.equal(deck.discardPile.length, 0);

  // Segunda busca com pilha e descarte vazios informa esgotamento
  const r2 = searchItem(deck, inv, { reshuffleDiscardWhenEmpty: true });
  assert.equal(r2.ok, false);
  assert.equal(r2.errorCode, INVENTORY_ERROR_CODES.DECK_EXHAUSTED);
  assert.deepEqual(r2.inventory, inv);
  assert.equal(listAllInventoryItems(r2.inventory).length, 1);

  // Equipa arma de duas mãos ocupando 2 slots
  const eqAxe = equipItem(inv, "greataxe#1", "hands", deck.definitions);
  assert.equal(eqAxe.ok, true);
  inv = {
    ...eqAxe.inventory,
    backpack: [{ instanceId: "torch#1", definitionId: "torch" }],
  };

  // Não cabe outra arma nas mãos enquanto o machado de 2 mãos estiver equipado
  const eqSecond = equipItem(inv, "torch#1", "hands", {
    ...deck.definitions,
    torch: TORCH,
  });
  assert.equal(eqSecond.ok, false);
  assert.equal(eqSecond.errorCode, INVENTORY_ERROR_CODES.HANDS_FULL);
});
