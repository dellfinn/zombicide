import assert from "node:assert/strict";
import test from "node:test";
import type { ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import * as inventoryBarrel from "../index.ts";
import * as inventoryFacade from "../inventory.ts";
import {
  canPlaceInHandsSlot,
  createInventory,
  getEffectiveSlotRestriction,
  getHandsUsed,
} from "../internal/slots.ts";
import {
  applyReorganizeOperations,
  placeIncomingItems,
  removeItemsById,
  spillOverflowFromBackpack,
  validateFinalWorkingInventory,
  type WorkingInventory,
} from "../internal/trade.ts";
import { INVENTORY_ERROR_CODES } from "../errors.ts";

const DEFS: Record<string, ItemDefinition> = {
  sword: { id: "sword", name: "Sword", category: "weapon", handsRequired: 1 },
  greatsword: { id: "greatsword", name: "Greatsword", category: "weapon", handsRequired: 2 },
  chainmail: { id: "chainmail", name: "Chainmail", category: "armor", equippableInArmorSlot: true },
  "plenty-of-arrows": { id: "plenty-of-arrows", name: "Plenty of Arrows", category: "utility" },
};

const makeItem = (instanceId: string, definitionId: string): ItemInstance => ({
  instanceId,
  definitionId,
});

void test("inventory/internal/slots: getEffectiveSlotRestriction, canPlaceInHandsSlot e getHandsUsed", () => {
  assert.equal(getEffectiveSlotRestriction(makeItem("a1", "plenty-of-arrows"), DEFS), "backpack");
  assert.equal(getEffectiveSlotRestriction(makeItem("a2", "chainmail"), DEFS), "body");
  assert.equal(getEffectiveSlotRestriction(makeItem("a3", "sword"), DEFS), "hand");

  assert.equal(canPlaceInHandsSlot(makeItem("a3", "sword"), DEFS), true);
  assert.equal(canPlaceInHandsSlot(makeItem("a1", "plenty-of-arrows"), DEFS), false);
  assert.equal(canPlaceInHandsSlot(makeItem("a2", "chainmail"), DEFS), false);

  assert.equal(getHandsUsed([makeItem("g1", "greatsword")], DEFS), 2);
  assert.equal(getHandsUsed([makeItem("s1", "sword"), makeItem("s2", "sword")], DEFS), 2);
  assert.equal(getHandsUsed([makeItem("g1", "greatsword")]), 1);
});

void test("inventory/internal/trade: applyReorganizeOperations, validateFinalWorkingInventory e spillOverflowFromBackpack", () => {
  const base = createInventory("s1", { handCapacity: 2, backpackCapacity: 2 });
  const working: WorkingInventory = {
    hands: [makeItem("s1", "sword")],
    backpack: [
      makeItem("s2", "sword"),
      makeItem("c1", "chainmail"),
      makeItem("arr1", "plenty-of-arrows"),
    ],
    body: [],
  };

  // Overflow na mochila (3/2): spill move sword para mão livre e chainmail para body se necessário
  spillOverflowFromBackpack(working, base, { definitions: DEFS });
  assert.equal(working.backpack.length, 2);
  assert.equal(working.hands.length, 2);
  assert.deepEqual(validateFinalWorkingInventory(working, base, { definitions: DEFS }), {
    ok: true,
  });

  // Swap consigo mesmo falha com DUPLICATE_ITEM_REFERENCE
  const badSwap = applyReorganizeOperations(working, [
    { type: "swap", instanceIdA: "s1", instanceIdB: "s1" },
  ]);
  assert.equal(badSwap.ok, false);
  if (!badSwap.ok) {
    assert.equal(badSwap.code, INVENTORY_ERROR_CODES.DUPLICATE_ITEM_REFERENCE);
  }

  // removeItemsById + placeIncomingItems preservam conservação e rejeitam quando sem espaço
  const invFull = createInventory(
    "s2",
    { handCapacity: 1, backpackCapacity: 1 },
    { hands: [makeItem("h1", "sword")], backpack: [makeItem("b1", "sword")] },
  );
  assert.equal(placeIncomingItems(invFull, [makeItem("extra", "sword")]), null);

  const removed = removeItemsById(invFull, new Set(["b1"]));
  assert.equal(removed.removed.length, 1);
  assert.equal(removed.next.backpack.length, 0);
  const placed = placeIncomingItems(removed.next, [makeItem("extra", "sword")]);
  assert.ok(placed);
  assert.equal(placed.backpack[0].instanceId, "extra");
});

void test("inventory barrel e fachada preservam todos os 20 exports públicos", () => {
  const expectedExports = [
    "DEFAULT_HAND_CAPACITY",
    "DEFAULT_BACKPACK_CAPACITY",
    "canEquipInBodySlot",
    "canUseCardEffectInSlot",
    "createInventory",
    "listAllInventoryItems",
    "findItemLocation",
    "getFreeCapacity",
    "searchItem",
    "resolveSearchLoot",
    "equipItem",
    "unequipItem",
    "discardItem",
    "discardItemFree",
    "clearInventoryToDiscard",
    "consumeFoodForXp",
    "reorganizeInventory",
    "tradeItems",
    "tradeAndReorganize",
    "checkInventoryConservation",
  ] as const;

  for (const name of expectedExports) {
    assert.ok(name in inventoryFacade, `Faltando export "${name}" em inventory.ts`);
    assert.ok(name in inventoryBarrel, `Faltando export "${name}" em inventory/index.ts`);
    assert.equal(
      (inventoryBarrel as Record<string, unknown>)[name],
      (inventoryFacade as Record<string, unknown>)[name],
    );
  }
});
