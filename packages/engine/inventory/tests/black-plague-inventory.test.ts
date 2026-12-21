/* oxlint-disable max-lines -- suite de testes abrangente do inventário Black Plague */
import test from "node:test";
import assert from "node:assert/strict";
import type { ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../scenarios/defaults.ts";
import { getEffectiveSlotRestriction } from "../internal/slots.ts";
import {
  canEquipInBodySlot,
  canUseCardEffectInSlot,
  clearInventoryToDiscard,
  consumeFoodForXp,
  createInventory,
  DEFAULT_BACKPACK_CAPACITY,
  DEFAULT_HAND_CAPACITY,
  discardItemFree,
  equipItem,
  findItemLocation,
  INVENTORY_ERROR_CODES,
  listAllInventoryItems,
  reorganizeInventory,
  resolveSearchLoot,
  tradeAndReorganize,
} from "../index.ts";

const DAGGER: ItemDefinition = {
  id: "dagger",
  name: "Adaga",
  category: "weapon",
  handsRequired: 1,
  slotRestriction: "hand",
};
const SWORD: ItemDefinition = {
  id: "sword",
  name: "Espada",
  category: "weapon",
  handsRequired: 1,
  slotRestriction: "hand",
};
const LONGBOW: ItemDefinition = {
  id: "longbow",
  name: "Arco Longo",
  category: "weapon",
  handsRequired: 1,
  slotRestriction: "hand",
};
const CHAINMAIL: ItemDefinition = {
  id: "chainmail",
  name: "Cota de Malha",
  category: "armor",
  equippableInArmorSlot: true,
  slotRestriction: "body",
};
const PLATE: ItemDefinition = {
  id: "plate-armor",
  name: "Armadura de Placas",
  category: "armor",
  equippableInArmorSlot: true,
  slotRestriction: "body",
};
const TORCH: ItemDefinition = {
  id: "torch",
  name: "Tocha",
  category: "utility",
  handsRequired: 1,
  slotRestriction: "hand",
};
const ARROWS: ItemDefinition = {
  id: "plenty-of-arrows",
  name: "Muitas Flechas",
  category: "utility",
  slotRestriction: "backpack",
};
const BOLTS: ItemDefinition = {
  id: "plenty-of-bolts",
  name: "Muitos Virotes",
  category: "utility",
  slotRestriction: "backpack",
};
const APPLES: ItemDefinition = {
  id: "apples",
  name: "Maçãs",
  category: "consumable",
  kind: "food",
  xpBonus: 1,
};
const SALTED_MEAT: ItemDefinition = {
  id: "salted-meat",
  name: "Carne Seca",
  category: "consumable",
  kind: "food",
  xpBonus: 1,
};
const WATER: ItemDefinition = {
  id: "water",
  name: "Água",
  category: "consumable",
  kind: "food",
  xpBonus: 1,
};

const DEFS: Readonly<Record<string, ItemDefinition>> = {
  dagger: DAGGER,
  sword: SWORD,
  longbow: LONGBOW,
  chainmail: CHAINMAIL,
  "plate-armor": PLATE,
  torch: TORCH,
  "plenty-of-arrows": ARROWS,
  "plenty-of-bolts": BOLTS,
  apples: APPLES,
  "salted-meat": SALTED_MEAT,
  water: WATER,
};

function inst(defId: string, n = 1): ItemInstance {
  return { instanceId: `${defId}#${n}`, definitionId: defId };
}

void test("regressão BP-01: DEFAULT_BACKPACK_CAPACITY é 5 (total 8 slots: 2 mãos + 1 body + 5 mochila)", () => {
  assert.equal(DEFAULT_HAND_CAPACITY, 2);
  assert.equal(DEFAULT_BACKPACK_CAPACITY, 5);

  const inv = createInventory("nelly", undefined, {
    hands: [inst("sword", 1), inst("torch", 1)],
    armor: inst("chainmail", 1),
    backpack: [
      inst("apples", 1),
      inst("water", 1),
      inst("salted-meat", 1),
      inst("plenty-of-arrows", 1),
      inst("dagger", 1),
    ],
  });
  assert.equal(inv.backpackCapacity, 5);
  assert.equal(listAllInventoryItems(inv).length, 8);

  // 6º item na mochila é rejeitado
  assert.throws(() =>
    createInventory("nelly", undefined, {
      backpack: [
        inst("apples", 1),
        inst("apples", 2),
        inst("water", 1),
        inst("water", 2),
        inst("dagger", 1),
        inst("dagger", 2),
      ],
    }),
  );
});

void test("slot Body e regra Three Hands (p. 17/32): aceita armadura ou arma especial do personagem", () => {
  // Armadura sempre permitida no Body
  assert.equal(canEquipInBodySlot(CHAINMAIL), true);
  assert.equal(canEquipInBodySlot(inst("chainmail", 1), { definitions: DEFS }), true);

  // Arma comum bloqueada sem contexto Three Hands
  assert.equal(canEquipInBodySlot(DAGGER), false);
  assert.equal(canEquipInBodySlot(SWORD, { characterSpecialBodyItemId: "dagger" }), false);

  // Arma especial da Nelly (Adaga) permitida no Body
  assert.equal(
    canEquipInBodySlot(inst("dagger", 1), {
      definitions: DEFS,
      characterSpecialBodyItemId: "dagger",
    }),
    true,
  );

  // Carta exclusiva de mochila (Plenty of Arrows) nunca permitida no Body
  assert.equal(
    canEquipInBodySlot(inst("plenty-of-arrows", 1), {
      definitions: DEFS,
      characterSpecialBodyItemId: "plenty-of-arrows",
    }),
    false,
  );

  // Equipar Adaga no slot Body via equipItem com contexto Three Hands
  const inv0 = createInventory("nelly", undefined, {
    hands: [inst("sword", 1), inst("torch", 1)],
    backpack: [inst("dagger", 1)],
  });
  const equipped = equipItem(inv0, "dagger#1", "body", DEFS, {
    characterSpecialBodyItemId: "dagger",
  });
  assert.equal(equipped.ok, true);
  assert.equal(equipped.inventory.armor?.instanceId, "dagger#1");
  assert.equal(equipped.inventory.backpack.length, 0);
});

void test("canUseCardEffectInSlot: valida ícones In Hand, Body e In Backpack", () => {
  // Cartas de mochila (Plenty of Arrows / Bolts): ativas na mochila, inativas nas mãos e body
  assert.equal(canUseCardEffectInSlot(ARROWS, "backpack"), true);
  assert.equal(canUseCardEffectInSlot(BOLTS, "backpack"), true);
  assert.equal(canUseCardEffectInSlot(ARROWS, "leftHand"), false);
  assert.equal(canUseCardEffectInSlot(ARROWS, "body"), false);

  // Armas e tocha: ativas nas mãos, inativas na mochila
  assert.equal(canUseCardEffectInSlot(SWORD, "leftHand"), true);
  assert.equal(canUseCardEffectInSlot(SWORD, "rightHand"), true);
  assert.equal(canUseCardEffectInSlot(SWORD, "backpack"), false);
  assert.equal(canUseCardEffectInSlot(TORCH, "hands"), true);
  assert.equal(canUseCardEffectInSlot(TORCH, "backpack"), false);

  // Armadura: ativa no body, inativa na mochila e mãos
  assert.equal(canUseCardEffectInSlot(CHAINMAIL, "body"), true);
  assert.equal(canUseCardEffectInSlot(CHAINMAIL, "backpack"), false);
  assert.equal(canUseCardEffectInSlot(CHAINMAIL, "leftHand"), false);

  // Three Hands: Adaga no slot Body conta como equipada em mão para Nelly
  assert.equal(
    canUseCardEffectInSlot(DAGGER, "body", { characterSpecialBodyItemId: "dagger" }),
    true,
  );
  assert.equal(canUseCardEffectInSlot(DAGGER, "body"), false);
});

void test("discardItemFree, clearInventoryToDiscard e consumeFoodForXp", () => {
  const inv = createInventory("clovis", undefined, {
    hands: [inst("sword", 1), inst("torch", 1)],
    armor: inst("chainmail", 1),
    backpack: [inst("apples", 1), inst("salted-meat", 1), inst("water", 1)],
  });

  // Consumo de comida concede +1 XP e remove do inventário
  const eat1 = consumeFoodForXp(inv, "apples#1", DEFS);
  assert.equal(eat1.ok, true);
  assert.equal(eat1.xpGained, 1);
  assert.equal(eat1.discardedCard?.instanceId, "apples#1");
  assert.equal(findItemLocation(eat1.inventory, "apples#1"), undefined);

  // Comida também funciona com water e salted-meat
  const eat2 = consumeFoodForXp(eat1.inventory, "water#1", DEFS);
  assert.equal(eat2.ok, true);
  assert.equal(eat2.xpGained, 1);

  // Tentar consumir arma como comida falha preservando inventário
  const badEat = consumeFoodForXp(eat2.inventory, "sword#1", DEFS);
  assert.equal(badEat.ok, false);
  assert.equal(badEat.xpGained, 0);
  assert.equal(badEat.errorCode, INVENTORY_ERROR_CODES.INVALID_ITEM);
  assert.deepEqual(badEat.inventory, eat2.inventory);

  // Descarte gratuito a qualquer momento
  const freeDisc = discardItemFree(eat2.inventory, "torch#1");
  assert.equal(freeDisc.ok, true);
  assert.equal(freeDisc.discardedCard?.instanceId, "torch#1");
  assert.equal(findItemLocation(freeDisc.inventory, "torch#1"), undefined);

  // Morte de sobrevivente limpa mãos, corpo e mochila retornando todas as cartas
  const cleared = clearInventoryToDiscard(freeDisc.inventory);
  assert.equal(cleared.inventory.hands.length, 0);
  assert.equal(cleared.inventory.backpack.length, 0);
  assert.equal(cleared.inventory.armor, null);
  assert.equal(cleared.discardedCards.length, 3); // sword#1, salted-meat#1, chainmail#1
});

void test("reorganizeInventory: executa múltiplas operações atomicamente e faz rollback em erro", () => {
  const inv = createInventory("samson", undefined, {
    hands: [inst("sword", 1)],
    armor: inst("chainmail", 1),
    backpack: [inst("longbow", 1), inst("plate-armor", 1), inst("apples", 1)],
  });

  // Troca armadura, equipa arco na mão direita e descarta maçãs em um único ato gratuito pós-Search
  const res = reorganizeInventory(
    inv,
    [
      { type: "swap", instanceIdA: "chainmail#1", instanceIdB: "plate-armor#1" },
      { type: "move", instanceId: "longbow#1", to: "rightHand" },
      { type: "discard", instanceId: "apples#1" },
    ],
    { definitions: DEFS, free: true, reason: "post_search" },
  );

  assert.equal(res.ok, true);
  assert.equal(res.free, true);
  assert.equal(res.inventory.armor?.instanceId, "plate-armor#1");
  assert.deepEqual(
    res.inventory.hands.map((i) => i.instanceId),
    ["sword#1", "longbow#1"],
  );
  assert.deepEqual(
    res.inventory.backpack.map((i) => i.instanceId),
    ["chainmail#1"],
  );
  assert.equal(res.discardedCards.length, 1);
  assert.equal(res.discardedCards[0].instanceId, "apples#1");

  // Rollback atômico: tentar colocar Plenty of Arrows nas mãos falha sem alterar inventário
  const invWithArrows = createInventory("silas", undefined, {
    hands: [inst("longbow", 1)],
    backpack: [inst("plenty-of-arrows", 1)],
  });
  const badReorg = reorganizeInventory(
    invWithArrows,
    [{ type: "move", instanceId: "plenty-of-arrows#1", to: "rightHand" }],
    { definitions: DEFS },
  );
  assert.equal(badReorg.ok, false);
  assert.equal(badReorg.errorCode, INVENTORY_ERROR_CODES.INVALID_SLOT);
  assert.deepEqual(badReorg.inventory, invWithArrows);
});

void test("tradeAndReorganize: suporta troca assimétrica/unidirecional e reorganização simultânea dos dois", () => {
  const ann = createInventory("ann", undefined, {
    hands: [inst("sword", 1), inst("torch", 1)],
    backpack: [inst("chainmail", 1), inst("longbow", 1)],
  });
  const silas = createInventory("silas", undefined, {
    hands: [inst("dagger", 1)],
    backpack: [inst("plenty-of-arrows", 1)],
  });

  // Troca unidirecional: Ann entrega longbow#1 e chainmail#1 sem receber nada; ambos reorganizam
  const res = tradeAndReorganize(ann, silas, {
    giveToB: ["longbow#1", "chainmail#1"],
    giveToA: [],
    reorganizeA: [{ type: "move", instanceId: "torch#1", to: "backpack" }],
    reorganizeB: [
      { type: "move", instanceId: "longbow#1", to: "rightHand" },
      { type: "move", instanceId: "chainmail#1", to: "body" },
    ],
    requireSameZone: true,
    zoneIdA: "Z1",
    zoneIdB: "Z1",
    definitions: DEFS,
  });

  assert.equal(res.ok, true);
  assert.deepEqual(
    res.invA.hands.map((i) => i.instanceId),
    ["sword#1"],
  );
  assert.deepEqual(
    res.invA.backpack.map((i) => i.instanceId),
    ["torch#1"],
  );
  assert.deepEqual(
    res.invB.hands.map((i) => i.instanceId),
    ["dagger#1", "longbow#1"],
  );
  assert.equal(res.invB.armor?.instanceId, "chainmail#1");
  assert.deepEqual(
    res.invB.backpack.map((i) => i.instanceId),
    ["plenty-of-arrows#1"],
  );

  // Zonas diferentes rejeita atomicamente
  const wrongZone = tradeAndReorganize(ann, silas, {
    giveToB: ["longbow#1"],
    requireSameZone: true,
    zoneIdA: "Z1",
    zoneIdB: "Z2",
  });
  assert.equal(wrongZone.ok, false);
  assert.equal(wrongZone.errorCode, INVENTORY_ERROR_CODES.NOT_SAME_ZONE);
  assert.deepEqual(wrongZone.invA, ann);
  assert.deepEqual(wrongZone.invB, silas);
});

void test("resolveSearchLoot: acomoda item novo quando inventário está cheio (8/8) descartando escolhido ou recém-comprado", () => {
  const fullInv = createInventory("baldric", undefined, {
    hands: [inst("sword", 1), inst("torch", 1)],
    armor: inst("chainmail", 1),
    backpack: [
      inst("apples", 1),
      inst("water", 1),
      inst("salted-meat", 1),
      inst("dagger", 1),
      inst("plenty-of-arrows", 1),
    ],
  });
  const drawn = inst("longbow", 1);

  // Sem informar descarte, inventário 8/8 recusa
  const noDiscard = resolveSearchLoot(fullInv, drawn, undefined, { definitions: DEFS });
  assert.equal(noDiscard.ok, false);
  assert.equal(noDiscard.errorCode, INVENTORY_ERROR_CODES.INVENTORY_FULL);

  // Descartando a própria carta recém-comprada mantém inventário intacto
  const discardDrawn = resolveSearchLoot(fullInv, drawn, drawn.instanceId, { definitions: DEFS });
  assert.equal(discardDrawn.ok, true);
  assert.equal(discardDrawn.keptCard, null);
  assert.equal(discardDrawn.discardedCard?.instanceId, drawn.instanceId);
  assert.deepEqual(discardDrawn.inventory, fullInv);

  // Descartando carta existente da mochila acomoda o novo item mantendo 8/8
  const replaceExisting = resolveSearchLoot(fullInv, drawn, "apples#1", { definitions: DEFS });
  assert.equal(replaceExisting.ok, true);
  assert.equal(replaceExisting.keptCard?.instanceId, "longbow#1");
  assert.equal(replaceExisting.discardedCard?.instanceId, "apples#1");
  assert.equal(findItemLocation(replaceExisting.inventory, "apples#1"), undefined);
  assert.equal(findItemLocation(replaceExisting.inventory, "longbow#1")?.slot, "backpack");
  assert.equal(listAllInventoryItems(replaceExisting.inventory).length, 8);
});

void test("regressão Escudo (manual Black Plague pp. 17, 23): equipa apenas na Mão e combina com Armadura no Corpo", () => {
  const shieldDef = DEFAULT_ITEM_DEFINITIONS.shield;
  const bucklerDef = DEFAULT_ITEM_DEFINITIONS.buckler;

  assert.equal(getEffectiveSlotRestriction(shieldDef), "hand");
  assert.equal(getEffectiveSlotRestriction(bucklerDef), "hand");
  assert.equal(canEquipInBodySlot(shieldDef, { definitions: DEFAULT_ITEM_DEFINITIONS }), false);
  assert.equal(canEquipInBodySlot(bucklerDef, { definitions: DEFAULT_ITEM_DEFINITIONS }), false);
  assert.equal(canUseCardEffectInSlot(shieldDef, "rightHand"), true);
  assert.equal(canUseCardEffectInSlot(shieldDef, "leftHand"), true);
  assert.equal(canUseCardEffectInSlot(shieldDef, "body"), false);
  assert.equal(canUseCardEffectInSlot(shieldDef, "backpack"), false);

  // Sobrevivente com Cota de Malha no Corpo e Martelo na mão esquerda equipa Escudo na mão direita
  const samsonInv = createInventory("samson", undefined, {
    hands: [inst("hammer", 1)],
    armor: inst("chainmail-armor", 1),
    backpack: [inst("shield", 2)],
  });

  const reorgToHand = reorganizeInventory(
    samsonInv,
    [{ type: "move", instanceId: "shield#2", to: "rightHand" }],
    { definitions: DEFAULT_ITEM_DEFINITIONS, free: true },
  );
  assert.equal(reorgToHand.ok, true, reorgToHand.errorMessage);
  assert.equal(reorgToHand.inventory.armor?.definitionId, "chainmail-armor");
  assert.deepEqual(
    reorgToHand.inventory.hands.map((i) => i.definitionId),
    ["hammer", "shield"],
  );

  // equipItem também permite equipar Escudo nas mãos e bloqueia no slot de armadura
  const equipToHand = equipItem(samsonInv, "shield#2", "hands", DEFAULT_ITEM_DEFINITIONS);
  assert.equal(equipToHand.ok, true, equipToHand.errorMessage);
  assert.ok(equipToHand.inventory.hands.some((i) => i.instanceId === "shield#2"));

  const emptyBodyInv = createInventory("samson", undefined, {
    hands: [inst("hammer", 1)],
    armor: null,
    backpack: [inst("shield", 2)],
  });
  const equipToBody = equipItem(emptyBodyInv, "shield#2", "body", DEFAULT_ITEM_DEFINITIONS);
  assert.equal(equipToBody.ok, false);
  assert.equal(equipToBody.errorCode, INVENTORY_ERROR_CODES.INVALID_SLOT);

  const reorgToBody = reorganizeInventory(
    emptyBodyInv,
    [{ type: "move", instanceId: "shield#2", to: "body" }],
    { definitions: DEFAULT_ITEM_DEFINITIONS },
  );
  assert.equal(reorgToBody.ok, false);
  assert.equal(reorgToBody.errorCode, INVENTORY_ERROR_CODES.INVALID_SLOT);
});
