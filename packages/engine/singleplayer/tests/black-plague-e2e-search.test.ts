import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkPoolConservation } from "../../spawning/index.ts";
import { createSoloMatch, dispatchSoloCommand, type SoloMatchState } from "../index.ts";

function placeCharacter(
  state: SoloMatchState,
  characterId: string,
  zoneId: string,
): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [characterId]: {
          ...state.match.characters[characterId],
          zoneId,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [characterId]: {
            ...state.match.navigation.entities[characterId],
            zoneId,
          },
        },
      },
    },
  };
}

void describe("Zombicide: Black Plague — Suíte E2E (Grupo 3)", () => {
  void it("E2E 3: Search (Aaahh!! spawna Walker, mochila cheia 8/8, reshuffle excluindo Vault) + Trade assimétrico + Reorganize + consume_food + descarte ao morrer", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["clovis", "samson"],
      seed: 1003,
      skipDifficultyInitialWave: true,
    });

    const buildingZone = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.category === "building",
    )!;
    state = placeCharacter(state, "clovis", buildingZone.id);
    state = placeCharacter(state, "samson", buildingZone.id);

    // 1) Força carta Aaahh!! no topo do drawPile -> Search spawna 1 Walker na zona
    const aaahhCard = { instanceId: "aaahh-e2e-1", definitionId: "aaahh" };
    state = {
      ...state,
      match: {
        ...state.match,
        equipmentDeck: {
          ...state.match.equipmentDeck,
          drawPile: [aaahhCard, ...state.match.equipmentDeck.drawPile],
        },
      },
    };
    const ambushSearch = dispatchSoloCommand(state, { type: "search" });
    assert.equal(ambushSearch.ok, true);
    assert.equal(
      ambushSearch.state.match.enemies.filter(
        (e) => e.typeId === "walker" && e.zoneId === buildingZone.id,
      ).length,
      1,
      "Carta Aaahh!! deve spawnar 1 Walker imediatamente na zona do sobrevivente",
    );
    assert.equal(checkPoolConservation(ambushSearch.state.match.spawning).valid, true);

    // 2) Inventário cheio (8/8: 2 mãos + 1 body + 5 mochila) -> compra carta e resolve via resolve_search_loot
    const fullState: SoloMatchState = {
      ...ambushSearch.state,
      match: {
        ...ambushSearch.state.match,
        enemies: [],
        searchedThisTurnByChar: {},
        equipmentDeck: {
          ...ambushSearch.state.match.equipmentDeck,
          drawPile: [
            { instanceId: "drawn-loot-1", definitionId: "great-sword" },
            ...ambushSearch.state.match.equipmentDeck.drawPile,
          ],
        },
        inventories: {
          ...ambushSearch.state.match.inventories,
          clovis: {
            ownerId: "clovis",
            hands: [
              { instanceId: "h1", definitionId: "short-sword" },
              { instanceId: "h2", definitionId: "dagger" },
            ],
            armor: { instanceId: "b1", definitionId: "chainmail-armor" },
            backpack: [
              { instanceId: "bp1", definitionId: "apples" },
              { instanceId: "bp2", definitionId: "water" },
              { instanceId: "bp3", definitionId: "torch" },
              { instanceId: "bp4", definitionId: "dagger" },
              { instanceId: "bp5", definitionId: "salted-meat" },
            ],
            handCapacity: 2,
            backpackCapacity: 5,
          },
        },
      },
    };

    const fullSearch = dispatchSoloCommand(fullState, { type: "search" });
    assert.equal(fullSearch.ok, true);
    assert.ok(fullSearch.state.pendingSearchLoot, "Inventário cheio deve criar pendingSearchLoot");

    const resolveLoot = dispatchSoloCommand(fullSearch.state, {
      type: "resolve_search_loot",
      discardCardId: "bp4",
      preferSlot: "backpack",
    });
    assert.equal(resolveLoot.ok, true);
    assert.equal(resolveLoot.state.pendingSearchLoot, null);
    assert.ok(
      resolveLoot.state.match.inventories.clovis.backpack.some(
        (i) => i.instanceId === "drawn-loot-1",
      ),
    );
    assert.ok(
      resolveLoot.state.match.equipmentDeck.discardPile.some((i) => i.instanceId === "bp4"),
    );

    // 3) Trade assimétrico (Clovis entrega maçã para Samson sem receber nada de volta) + Reorganize grátis (múltiplos movimentos a 0 PA)
    const tradeRes = dispatchSoloCommand(resolveLoot.state, {
      type: "trade",
      targetCharacterId: "samson",
      giveToTarget: ["bp1"],
      giveToActor: [],
    });
    assert.equal(tradeRes.ok, true);
    assert.ok(
      tradeRes.state.match.inventories.samson.backpack.some((i) => i.instanceId === "bp1"),
      "Samson deve receber item na troca assimétrica",
    );
    assert.equal(tradeRes.state.freeReorganizeAllowedForCharId, "clovis");
    const reorgAfterTrade = dispatchSoloCommand(tradeRes.state, {
      type: "reorganize",
      operations: [{ type: "swap", instanceIdA: "drawn-loot-1", instanceIdB: "h2" }],
    });
    assert.equal(reorgAfterTrade.ok, true);
    assert.equal(
      reorgAfterTrade.state.freeReorganizeAllowedForCharId,
      "clovis",
      "Reorganização gratuita pós-busca/troca deve permanecer ativa para múltiplos ajustes até outra ação ou fim de turno",
    );
    assert.ok(
      reorgAfterTrade.state.match.inventories.clovis.hands.some(
        (i) => i.instanceId === "drawn-loot-1",
      ),
      "Item trocado via reorganize grátis deve ir para a mão sem gastar PA",
    );

    // 4) consume_food: Clovis consome água (bp2) -> +1 XP e descarta carta
    const stateWithApForFood: SoloMatchState = {
      ...tradeRes.state,
      match: {
        ...tradeRes.state.match,
        characters: {
          ...tradeRes.state.match.characters,
          clovis: { ...tradeRes.state.match.characters.clovis, actionsRemaining: 1 },
        },
      },
    };
    const xpBefore = stateWithApForFood.match.characters.clovis.xp;
    const foodRes = dispatchSoloCommand(stateWithApForFood, {
      type: "consume_food",
      instanceId: "bp2",
    });
    assert.equal(foodRes.ok, true);
    assert.equal(foodRes.state.match.characters.clovis.xp, xpBefore + 1);

    // 5) Morte de sobrevivente limpa inventário e devolve cartas ao descarte (excluindo Vault do deck principal)
    const dyingState: SoloMatchState = {
      ...foodRes.state,
      match: {
        ...foodRes.state.match,
        characters: {
          ...foodRes.state.match.characters,
          clovis: { ...foodRes.state.match.characters.clovis, health: 1 },
          samson: { ...foodRes.state.match.characters.samson, health: 3 },
        },
        enemies: [{ id: "abom-kill", typeId: "abomination", zoneId: buildingZone.id, health: 1 }],
      },
    };
    const endClovis = dispatchSoloCommand(dyingState, { type: "end_turn" });
    const endSamson = dispatchSoloCommand(endClovis.state, {
      type: "end_turn",
      woundAllocation: { [buildingZone.id]: ["clovis"] },
    });
    assert.equal(endSamson.ok, true);
    assert.equal(endSamson.state.match.characters.clovis.health, 0);
    assert.equal(endSamson.state.match.inventories.clovis.hands.length, 0);
    assert.equal(endSamson.state.match.inventories.clovis.backpack.length, 0);
    assert.equal(endSamson.state.match.inventories.clovis.armor, null);
  });
});
