import assert from "node:assert/strict";
import { it } from "node:test";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../packages/engine/singleplayer/index.ts";
import { getEquipmentAsset, equippedModels } from "../visual/assets/assetRegistry.ts";
import { resolveEquipmentLoadoutWithFallback } from "../visual/equipment/handModels.ts";

it("resolve os IDs do motor para os modelos já disponíveis", () => {
  for (const [id, model] of Object.entries({
    "short-sword": "espada-curta",
    "battle-axe": "machado",
    axe: "machado",
    hammer: "martelo",
    "short-bow": "arco-curto",
    longbow: "arco-longo",
    dagger: "adaga",
    "fire-bolt": "grimorio",
    "mana-blast": "grimorio-azul",
    buckler: "escudo",
    shield: "escudo",
    torch: "tocha",
    crossbow: "besta",
  })) {
    assert.equal(getEquipmentAsset(id)?.path, "equipamentos/" + model + ".glb");
  }
});

it("usa só equipamento ativo, sem sobrepor o escudo à mão ocupada", () => {
  const sword = { definitionId: "short-sword" };
  const armor = { definitionId: "shield" };
  const backpack = [{ definitionId: "torch" }];
  const inventory = { hands: [sword], armor, backpack };
  assert.deepEqual(equippedModels(inventory), ["short-sword", "shield"]);
  assert.deepEqual(equippedModels({ ...inventory, hands: [sword, ...backpack] }), [
    "short-sword",
    "torch",
  ]);
  assert.deepEqual(equippedModels({ ...inventory, hands: [{ definitionId: "longbow" }] }), [
    "longbow",
  ]);
  assert.deepEqual(equippedModels({ hands: [] }), []);
});

it("mantém item encontrado na mochila fora dos modelos ativos até ser equipado e remove ao guardar", () => {
  const base = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "nelly", "baldric"],
    difficulty: "normal",
    seed: 7,
  });
  const buildingZoneId = Object.values(base.match.navigation.graph.zones).find(
    (z) => z.category === "building" && !base.match.enemies.some((e) => e.zoneId === z.id),
  )!.id;
  // Garante que o teste de arma na mão não compre munição ou comida.
  const deck = base.match.equipmentDeck;
  const dagger = deck.drawPile.find((item) => item.definitionId === "dagger");
  assert.ok(dagger !== undefined);
  const initial = {
    ...base,
    match: {
      ...base.match,
      equipmentDeck: {
        ...deck,
        drawPile: [dagger, ...deck.drawPile.filter((item) => item !== dagger)],
      },
      characters: {
        ...base.match.characters,
        clovis: { ...base.match.characters.clovis, zoneId: buildingZoneId },
      },
      navigation: {
        ...base.match.navigation,
        entities: {
          ...base.match.navigation.entities,
          clovis: { ...base.match.navigation.entities.clovis, zoneId: buildingZoneId },
        },
      },
    },
  };
  assert.deepEqual(equippedModels(initial.match.inventories.clovis), ["short-sword"]);

  const search = dispatchSoloCommand(initial, { type: "search", preferSlot: "backpack" });
  assert.ok(search.ok);
  const item = search.state.match.inventories.clovis.backpack[0];
  assert.ok(item !== undefined, "item encontrado deve ir para a mochila");
  assert.deepEqual(equippedModels(search.state.match.inventories.clovis), ["short-sword"]);

  const equip = dispatchSoloCommand(search.state, {
    type: "equip",
    instanceId: item.instanceId,
    targetSlot: "hands",
  });
  assert.ok(equip.ok);
  assert.deepEqual(equippedModels(equip.state.match.inventories.clovis), [
    "short-sword",
    item.definitionId,
  ]);

  const store = dispatchSoloCommand(equip.state, { type: "unequip", instanceId: item.instanceId });
  assert.ok(store.ok);
  assert.deepEqual(equippedModels(store.state.match.inventories.clovis), ["short-sword"]);
});

it("traduz IDs das mãos para encaixes 3D e preserva o vínculo com o item do motor", () => {
  const entries = resolveEquipmentLoadoutWithFallback(
    "clovis",
    ["short-sword", "shield"],
    "sword_shield",
  );
  assert.deepEqual(
    entries.map((e) => [e.itemId, e.assetId, e.config.boneName]),
    [
      ["short-sword", "espada-curta", "RightHand"],
      ["shield", "escudo", "LeftHand"],
    ],
  );
  assert.ok(entries.every((e) => e.config.scale > 0));
  assert.deepEqual(
    resolveEquipmentLoadoutWithFallback("silas", ["sem-modelo", "short-bow"], "bow").map(
      (e) => e.assetId,
    ),
    ["arco-curto"],
  );
});
