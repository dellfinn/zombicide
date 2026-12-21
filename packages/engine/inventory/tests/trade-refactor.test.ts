import assert from "node:assert/strict";
import test from "node:test";
import type { EquipmentDeck, ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import { INVENTORY_ERROR_CODES } from "../errors.ts";
import { checkInventoryConservation } from "../internal/conservation.ts";
import * as reorganizeModule from "../internal/reorganize.ts";
import { reorganizeInventory } from "../internal/reorganize.ts";
import { createInventory } from "../internal/slots.ts";
import * as tradeBarrel from "../internal/trade.ts";
import * as tradeTransferModule from "../internal/tradeTransfer.ts";
import { tradeAndReorganize, tradeItems } from "../internal/tradeTransfer.ts";

const DEFS: Record<string, ItemDefinition> = {
  sword: { id: "sword", name: "Sword", category: "weapon", handsRequired: 1 },
  dagger: { id: "dagger", name: "Dagger", category: "weapon", handsRequired: 1 },
  chainmail: { id: "chainmail", name: "Chainmail", category: "armor", equippableInArmorSlot: true },
  apple: { id: "apple", name: "Apple", category: "utility", slotRestriction: "backpack" },
};

const item = (instanceId: string, definitionId: string): ItemInstance => ({
  instanceId,
  definitionId,
});

void test("inventory/internal/reorganize: move, swap, discard e rollback atômico em erro", () => {
  const inv = createInventory(
    "ann",
    { handCapacity: 2, backpackCapacity: 5 },
    {
      hands: [item("sw-1", "sword")],
      backpack: [item("dg-1", "dagger"), item("cm-1", "chainmail"), item("ap-1", "apple")],
    },
  );

  const okRes = reorganizeInventory(
    inv,
    [
      { type: "move", instanceId: "cm-1", to: "body" },
      { type: "swap", instanceIdA: "sw-1", instanceIdB: "dg-1" },
      { type: "discard", instanceId: "ap-1" },
    ],
    { definitions: DEFS, free: true },
  );

  assert.equal(okRes.ok, true);
  assert.equal(okRes.inventory.armor?.instanceId, "cm-1");
  assert.equal(okRes.inventory.hands[0]?.instanceId, "dg-1");
  assert.equal(okRes.inventory.backpack[0]?.instanceId, "sw-1");
  assert.deepEqual(
    okRes.discardedCards.map((c) => c.instanceId),
    ["ap-1"],
  );

  // Tentar colocar apple no slot Body falha atomicamente preservando o inventário original
  const failRes = reorganizeInventory(inv, [{ type: "move", instanceId: "ap-1", to: "body" }], {
    definitions: DEFS,
  });
  assert.equal(failRes.ok, false);
  assert.equal(failRes.errorCode, INVENTORY_ERROR_CODES.INVALID_SLOT);
  assert.deepEqual(failRes.inventory, inv);
});

void test("inventory/internal/tradeTransfer: tradeAndReorganize com overflow de mochila preserva contagem total de cartas", () => {
  const deck: EquipmentDeck = {
    definitions: DEFS,
    drawPile: [item("d-1", "apple"), item("d-2", "apple")],
    discardPile: [],
  };
  const invA = createInventory(
    "clovis",
    { handCapacity: 2, backpackCapacity: 2 },
    {
      hands: [item("a-h1", "sword")],
      backpack: [item("a-b1", "dagger"), item("a-b2", "chainmail")],
    },
  );
  const invB = createInventory(
    "nelly",
    { handCapacity: 2, backpackCapacity: 2 },
    {
      hands: [],
      backpack: [item("b-b1", "apple"), item("b-b2", "apple")],
    },
  );

  const totalCards = 2 + 3 + 2;
  assert.equal(checkInventoryConservation(deck, [invA, invB], totalCards).valid, true);

  // Clovis transfere dagger + chainmail para Nelly cuja mochila já está cheia (2/2):
  // spillOverflowFromBackpack acomoda dagger na mão livre e chainmail no slot Body!
  const res = tradeAndReorganize(invA, invB, {
    giveToB: ["a-b1", "a-b2"],
    giveToA: [],
    requireSameZone: true,
    zoneIdA: "z1",
    zoneIdB: "z1",
    definitions: DEFS,
  });

  assert.equal(res.ok, true);
  assert.equal(res.invB.backpack.length, 2);
  assert.equal(res.invB.hands.length, 1);
  assert.equal(res.invB.hands[0].instanceId, "a-b1");
  assert.equal(res.invB.armor?.instanceId, "a-b2");

  // Conservação total de cartas preservada sem duplicatas nem perda
  const conservation = checkInventoryConservation(deck, [res.invA, res.invB], totalCards);
  assert.equal(conservation.valid, true);
  assert.equal(conservation.totalFound, totalCards);
  assert.deepEqual(conservation.duplicateInstanceIds, []);

  // tradeItems rejeita troca entre zonas diferentes
  const wrongZone = tradeItems(invA, invB, ["a-b1"], [], {
    requireSameZone: true,
    fromZoneId: "z1",
    toZoneId: "z2",
  });
  assert.equal(wrongZone.ok, false);
  assert.equal(wrongZone.errorCode, INVENTORY_ERROR_CODES.NOT_SAME_ZONE);
});

void test("inventory/internal/trade.ts re-exporta 100% dos símbolos de reorganize.ts e tradeTransfer.ts", () => {
  const expectedFromReorganize = [
    "findInWorking",
    "validateFinalWorkingInventory",
    "applyReorganizeOperations",
    "reorganizeInventory",
  ] as const;

  const expectedFromTransfer = [
    "removeItemsById",
    "placeIncomingItems",
    "spillOverflowFromBackpack",
    "tradeItems",
    "tradeAndReorganize",
  ] as const;

  for (const name of expectedFromReorganize) {
    assert.equal(
      (tradeBarrel as Record<string, unknown>)[name],
      (reorganizeModule as Record<string, unknown>)[name],
    );
  }

  for (const name of expectedFromTransfer) {
    assert.equal(
      (tradeBarrel as Record<string, unknown>)[name],
      (tradeTransferModule as Record<string, unknown>)[name],
    );
  }
});
