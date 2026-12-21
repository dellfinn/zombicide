import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_ITEM_DEFINITIONS } from "../../../../../../packages/engine/scenarios/defaults.ts";
import { canItemFitSlot, resolveInventoryDropAction } from "../details/inventoryDrop.ts";
import { resolveItemDetails } from "../details/itemInfo.ts";
import type { CharacterSheetViewModel, EquippedItemView } from "../types.ts";

function makeItem(instanceId: string, definitionId: string): EquippedItemView {
  const def = DEFAULT_ITEM_DEFINITIONS[definitionId];
  assert.ok(
    Object.hasOwn(DEFAULT_ITEM_DEFINITIONS, definitionId),
    `Definição ausente: ${definitionId}`,
  );
  return {
    instanceId,
    definitionId,
    name: def.name,
    category: def.category,
  };
}

function makeSheet(overrides: Partial<CharacterSheetViewModel> = {}): CharacterSheetViewModel {
  return {
    characterId: "clovis",
    name: "Clovis",
    controllerId: "solo-clovis",
    zoneId: "t0:w",
    health: 3,
    maxHealth: 3,
    actionsRemaining: 2,
    xp: 0,
    dangerLevel: "blue",
    pressureLevel: 0,
    isActiveTurn: true,
    unlockedSkills: [],
    hands: [],
    backpack: [],
    armor: null,
    handCapacity: 2,
    backpackCapacity: 5,
    actions: [],
    ...overrides,
  };
}

test("canItemFitSlot valida compatibilidade entre armas, armadura pura, escudo e munição passiva", () => {
  const sword = resolveItemDetails(makeItem("i1", "short-sword"), DEFAULT_ITEM_DEFINITIONS);
  const chainmail = resolveItemDetails(makeItem("i2", "chainmail-armor"), DEFAULT_ITEM_DEFINITIONS);
  const shield = resolveItemDetails(makeItem("i3", "shield"), DEFAULT_ITEM_DEFINITIONS);
  const arrows = resolveItemDetails(makeItem("i4", "plenty-of-arrows"), DEFAULT_ITEM_DEFINITIONS);

  assert.equal(canItemFitSlot(sword, "leftHand"), true);
  assert.equal(canItemFitSlot(sword, "rightHand"), true);
  assert.equal(canItemFitSlot(sword, "armor"), false);
  assert.equal(canItemFitSlot(sword, "backpack"), true);

  assert.equal(canItemFitSlot(chainmail, "leftHand"), false);
  assert.equal(canItemFitSlot(chainmail, "rightHand"), false);
  assert.equal(canItemFitSlot(chainmail, "armor"), true);
  assert.equal(canItemFitSlot(chainmail, "backpack"), true);

  assert.equal(canItemFitSlot(shield, "leftHand"), true);
  assert.equal(canItemFitSlot(shield, "rightHand"), true);
  assert.equal(canItemFitSlot(shield, "armor"), false);
  assert.equal(canItemFitSlot(shield, "backpack"), true);

  assert.equal(canItemFitSlot(arrows, "leftHand"), false);
  assert.equal(canItemFitSlot(arrows, "armor"), false);
  assert.equal(canItemFitSlot(arrows, "backpack"), true);
});

test("resolveInventoryDropAction rejeita no-ops, mochila cheia e turno inativo, e permite swap de armadura", () => {
  const sword = makeItem("h1", "short-sword");
  const chainmail = makeItem("a1", "chainmail-armor");
  const plate = makeItem("bp-plate", "plate-armor");
  const shield = makeItem("bp-shield", "shield");
  const bow = makeItem("bp-bow", "short-bow");

  const fullBackpack = [
    makeItem("b0", "apples"),
    makeItem("b1", "torch"),
    makeItem("b2", "short-bow"),
    makeItem("b3", "sword"),
    makeItem("b4", "great-sword"),
  ];

  // Soltar item sobre si mesmo -> null
  const sheet = makeSheet({
    hands: [sword],
    armor: chainmail,
    backpack: [shield, plate, bow],
  });
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
      { slotLocation: "leftHand", existingItem: sword },
      sheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Arrastar mochila -> mochila -> null
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
      { slotLocation: "backpack", existingItem: shield },
      sheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Escudo na mochila -> Mão Direita vazia: equipa na mão (manual Black Plague pp. 17, 23)
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: shield.instanceId, item: shield, slotLocation: "backpack" },
      { slotLocation: "rightHand", existingItem: null },
      sheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "equip",
      characterId: "clovis",
      instanceId: "bp-shield",
      targetSlot: "rightHand",
    },
  );

  // Escudo na mochila sobre Armadura ocupada -> rejeitado (Escudo é de Mão, não de Corpo)
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: shield.instanceId, item: shield, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: chainmail },
      sheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Armadura de Placas na mochila sobre Cota de Malha ocupada -> swap atômico válido
  assert.deepEqual(
    resolveInventoryDropAction(
      { instanceId: plate.instanceId, item: plate, slotLocation: "backpack" },
      { slotLocation: "armor", existingItem: chainmail },
      sheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    {
      type: "swap",
      characterId: "clovis",
      instanceIdA: "bp-plate",
      instanceIdB: "a1",
    },
  );

  // Desequipar para mochila cheia (slot vazio inexistente) -> null
  const fullSheet = makeSheet({ hands: [sword], backpack: fullBackpack });
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: sword.instanceId, item: sword, slotLocation: "leftHand" },
      { slotLocation: "backpack", existingItem: null },
      fullSheet,
      DEFAULT_ITEM_DEFINITIONS,
    ),
    null,
  );

  // Turno inativo -> null mesmo com freeReorganizeAllowed
  const inactiveSheet = makeSheet({ isActiveTurn: false, backpack: [bow] });
  assert.equal(
    resolveInventoryDropAction(
      { instanceId: bow.instanceId, item: bow, slotLocation: "backpack" },
      { slotLocation: "leftHand", existingItem: null },
      inactiveSheet,
      DEFAULT_ITEM_DEFINITIONS,
      { freeReorganizeAllowed: true },
    ),
    null,
  );
});
