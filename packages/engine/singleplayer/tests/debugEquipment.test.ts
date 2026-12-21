import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createDebugScenarioPreset,
  debugClearSurvivorHands,
  debugEquipSurvivorItem,
  getDebugInvariants,
  listDebugEquipmentCatalog,
} from "../index.ts";

void describe("Debug Equipment Controls (packages/engine/singleplayer/debugEquipment)", () => {
  void it("lista o catálogo de equipamentos equipáveis categorizado e sem armadilhas", () => {
    const catalog = listDebugEquipmentCatalog();
    assert.ok(catalog.length >= 25, `Esperado catálogo amplo, recebido ${catalog.length}`);

    // Não deve incluir armadilha Aaahh!!
    assert.equal(
      catalog.some((entry) => entry.definitionId === "aaahh"),
      false,
      "Armadilha aaahh não deve aparecer no catálogo equipável",
    );

    // Sem IDs duplicados
    const ids = catalog.map((entry) => entry.definitionId);
    assert.equal(new Set(ids).size, ids.length, "Catálogo não deve conter definitionId duplicado");

    // Verifica categorias e slots esperados
    const byId = new Map(catalog.map((entry) => [entry.definitionId, entry]));
    assert.deepEqual(byId.get("great-sword"), {
      definitionId: "great-sword",
      name: "Espada Longa",
      category: "melee",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("longbow"), {
      definitionId: "longbow",
      name: "Arco Longo",
      category: "ranged",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("fireball"), {
      definitionId: "fireball",
      name: "Bola de Fogo",
      category: "magic",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("healing"), {
      definitionId: "healing",
      name: "Cura",
      category: "magic",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("shield"), {
      definitionId: "shield",
      name: "Escudo",
      category: "shield",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("plate-armor"), {
      definitionId: "plate-armor",
      name: "Armadura de Placas",
      category: "armor",
      targetSlot: "armor",
    });
    assert.deepEqual(byId.get("torch"), {
      definitionId: "torch",
      name: "Tocha",
      category: "item",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("plenty-of-arrows"), {
      definitionId: "plenty-of-arrows",
      name: "Muitas Flechas",
      category: "item",
      targetSlot: "backpack",
    });
    assert.deepEqual(byId.get("orcish-crossbow"), {
      definitionId: "orcish-crossbow",
      name: "Besta Orc",
      category: "ranged",
      targetSlot: "hands",
    });
    assert.deepEqual(byId.get("inferno"), {
      definitionId: "inferno",
      name: "Inferno",
      category: "magic",
      targetSlot: "hands",
    });
  });

  void it("equipa itens em handSlot 0, handSlot 1, armor e backpack mantendo imutabilidade e conservação", () => {
    const base = createDebugScenarioPreset("standard", {
      scenarioId: 4,
      seed: 2026,
      characterIds: ["clovis", "nelly", "baldric"],
    }).state;

    const nellyBefore = structuredClone(base.match.inventories.nelly);
    const baldricBefore = structuredClone(base.match.inventories.baldric);
    const clovisHandsBefore = structuredClone(base.match.inventories.clovis.hands);

    // Equipa Espada Longa na mão 0 de Clovis
    const step1 = debugEquipSurvivorItem(base, {
      characterId: "clovis",
      definitionId: "great-sword",
      handSlot: 0,
    });
    assert.equal(step1.ok, true);
    assert.equal(step1.state.match.revision, base.match.revision + 1);
    assert.equal(step1.state.match.inventories.clovis.hands[0]?.definitionId, "great-sword");
    assert.equal(step1.events.length, 1);
    assert.equal(step1.events[0].category, "sandbox");
    assert.equal(step1.events[0].survivorId, "clovis");
    assert.equal(getDebugInvariants(step1.state).inventoryValid, true);

    // Estado original não foi mutado
    assert.deepEqual(base.match.inventories.clovis.hands, clovisHandsBefore);

    // Equipa Escudo na mão 1 de Clovis
    const step2 = debugEquipSurvivorItem(step1.state, {
      characterId: "clovis",
      definitionId: "shield",
      handSlot: 1,
    });
    assert.equal(step2.ok, true);
    assert.equal(step2.state.match.inventories.clovis.hands.length, 2);
    assert.equal(step2.state.match.inventories.clovis.hands[0]?.definitionId, "great-sword");
    assert.equal(step2.state.match.inventories.clovis.hands[1]?.definitionId, "shield");
    assert.equal(getDebugInvariants(step2.state).inventoryValid, true);

    // Equipa Armadura de Placas no slot armor de Clovis
    const step3 = debugEquipSurvivorItem(step2.state, {
      characterId: "clovis",
      definitionId: "plate-armor",
    });
    assert.equal(step3.ok, true);
    assert.equal(step3.state.match.inventories.clovis.armor?.definitionId, "plate-armor");
    assert.equal(getDebugInvariants(step3.state).inventoryValid, true);

    // Equipa Muitas Flechas na mochila de Clovis
    const step4 = debugEquipSurvivorItem(step3.state, {
      characterId: "clovis",
      definitionId: "plenty-of-arrows",
    });
    assert.equal(step4.ok, true);
    assert.ok(
      step4.state.match.inventories.clovis.backpack.some(
        (item) => item.definitionId === "plenty-of-arrows",
      ),
    );
    assert.equal(getDebugInvariants(step4.state).inventoryValid, true);

    // Inventários de Nelly e Baldric permanecem intactos
    assert.deepEqual(step4.state.match.inventories.nelly, nellyBefore);
    assert.deepEqual(step4.state.match.inventories.baldric, baldricBefore);
  });

  void it("equipa cartas de Vault e múltiplas cópias sem duplicar instanceId nem violar conservação", () => {
    let state = createDebugScenarioPreset("standard", {
      scenarioId: 4,
      seed: 101,
      characterIds: ["clovis", "nelly"],
    }).state;

    // Equipa carta de Vault (Inferno) que não está no baralho padrão inicial
    const vaultStep = debugEquipSurvivorItem(state, {
      characterId: "clovis",
      definitionId: "inferno",
      handSlot: 0,
    });
    assert.equal(vaultStep.ok, true);
    assert.equal(vaultStep.state.match.inventories.clovis.hands[0]?.definitionId, "inferno");
    assert.equal(getDebugInvariants(vaultStep.state).inventoryValid, true);
    state = vaultStep.state;

    // Equipa o mesmo item várias vezes em sobreviventes distintos (força síntese de cópias debug)
    const idsSeen = new Set<string>();
    for (let i = 0; i < 4; i += 1) {
      const target = i % 2 === 0 ? "clovis" : "nelly";
      const handSlot: 0 | 1 = i % 2 === 0 ? 0 : 1;
      const res = debugEquipSurvivorItem(state, {
        characterId: target,
        definitionId: "inferno",
        handSlot,
      });
      assert.equal(res.ok, true);
      assert.equal(getDebugInvariants(res.state).inventoryValid, true);
      const equipped =
        res.state.match.inventories[target].hands[handSlot] ??
        res.state.match.inventories[target].hands[0];
      assert.notEqual(equipped, undefined);
      idsSeen.add(equipped.instanceId);
      state = res.state;
    }
    assert.ok(idsSeen.size >= 2, "Exemplares sintetizados devem ter instanceId únicos");
  });

  void it("esvazia as mãos com debugClearSurvivorHands para testar estado unarmed preservando armadura, mochila e aliados", () => {
    const base = createDebugScenarioPreset("standard", {
      scenarioId: 4,
      seed: 202,
      characterIds: ["clovis", "nelly"],
    }).state;

    const withGear = debugEquipSurvivorItem(
      debugEquipSurvivorItem(
        debugEquipSurvivorItem(base, {
          characterId: "clovis",
          definitionId: "great-sword",
          handSlot: 0,
        }).state,
        {
          characterId: "clovis",
          definitionId: "shield",
          handSlot: 1,
        },
      ).state,
      {
        characterId: "clovis",
        definitionId: "leather-armor",
      },
    ).state;

    const nellyBefore = structuredClone(withGear.match.inventories.nelly);
    assert.equal(withGear.match.inventories.clovis.hands.length, 2);
    assert.equal(withGear.match.inventories.clovis.armor?.definitionId, "leather-armor");

    const cleared = debugClearSurvivorHands(withGear, "clovis");
    assert.equal(cleared.ok, true);
    assert.equal(cleared.state.match.revision, withGear.match.revision + 1);
    assert.equal(cleared.state.match.inventories.clovis.hands.length, 0);
    assert.equal(cleared.state.match.inventories.clovis.armor?.definitionId, "leather-armor");
    assert.deepEqual(cleared.state.match.inventories.nelly, nellyBefore);
    assert.equal(getDebugInvariants(cleared.state).inventoryValid, true);

    // Chamar novamente com mãos já vazias é idempotente e bem-sucedido
    const clearedAgain = debugClearSurvivorHands(cleared.state, "clovis");
    assert.equal(clearedAgain.ok, true);
    assert.equal(clearedAgain.state.match.inventories.clovis.hands.length, 0);
    assert.equal(getDebugInvariants(clearedAgain.state).inventoryValid, true);
  });

  void it("recusa sobrevivente inexistente ou item inválido/armadilha sem mutar estado nem revisão", () => {
    const base = createDebugScenarioPreset("standard", {
      scenarioId: 4,
      seed: 303,
      characterIds: ["clovis"],
    }).state;

    const badChar = debugEquipSurvivorItem(base, {
      characterId: "inexistente",
      definitionId: "sword",
    });
    assert.equal(badChar.ok, false);
    assert.equal(badChar.state, base);
    assert.equal(badChar.state.match.revision, base.match.revision);

    const badItem = debugEquipSurvivorItem(base, {
      characterId: "clovis",
      definitionId: "item-que-nao-existe",
    });
    assert.equal(badItem.ok, false);
    assert.equal(badItem.state, base);

    const trapItem = debugEquipSurvivorItem(base, {
      characterId: "clovis",
      definitionId: "aaahh",
    });
    assert.equal(trapItem.ok, false);
    assert.equal(trapItem.state, base);

    const badClear = debugClearSurvivorHands(base, "inexistente");
    assert.equal(badClear.ok, false);
    assert.equal(badClear.state, base);
  });
});
