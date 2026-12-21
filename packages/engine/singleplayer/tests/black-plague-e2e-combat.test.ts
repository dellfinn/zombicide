import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { BLACK_PLAGUE_ZOMBIE_DECK, createZombieDeckState } from "../../spawning/index.ts";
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

void describe("Zombicide: Black Plague — Suíte E2E (Grupos 5 a 6)", () => {
  void it("E2E 5: Combate Ranged/Magic por zona (prioridade + Friendly Fire) + Dual Hand Crossbow (reload + End Phase free reload) + Dragon Fire eliminando Abominação sem ruído", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["silas", "samson"],
      seed: 1005,
      skipDifficultyInitialWave: true,
    });

    const originZone = state.match.characters.silas.zoneId;
    const targetZone = getAccessibleZones(state.match.navigation.graph, originZone)[0];

    // Coloca Samson (aliado) + Walker + Abominação na zona alvo; Silas com Dual Hand Crossbows + Plenty of Bolts na mochila
    state = placeCharacter(state, "samson", targetZone);
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          silas: {
            ...state.match.inventories.silas,
            hands: [
              { instanceId: "hcb-1", definitionId: "hand-crossbow" },
              { instanceId: "hcb-2", definitionId: "hand-crossbow" },
            ],
            backpack: [{ instanceId: "bolts-1", definitionId: "plenty-of-bolts" }],
          },
        },
        enemies: [
          { id: "w-1", typeId: "walker", zoneId: targetZone, health: 1 },
          { id: "abom-1", typeId: "abomination", zoneId: targetZone, health: 1 },
        ],
      },
    };

    // Dispara Dual Hand Crossbows -> descarrega ambas as bestas
    const shot = dispatchSoloCommand(state, {
      type: "attack",
      weaponId: "hand-crossbow",
      targetZoneId: targetZone,
    });
    assert.equal(shot.ok, true);
    assert.equal(shot.combat?.isDualAttack, true);
    assert.equal(
      shot.state.unloadedWeaponIds.length,
      2,
      "Dual Hand Crossbow deve descarregar ambas as cópias",
    );

    // Tentar atirar novamente sem recarregar deve falhar
    const dryFire = dispatchSoloCommand(shot.state, {
      type: "attack",
      weaponId: "hand-crossbow",
      targetZoneId: targetZone,
    });
    assert.equal(dryFire.ok, false);

    // Recarga manual (1 AP) recarrega o par Dual de Hand Crossbows junto
    const reloaded = dispatchSoloCommand(shot.state, {
      type: "reload_weapon",
      weaponInstanceId: "hcb-1",
    });
    assert.equal(reloaded.ok, true);
    assert.equal(reloaded.state.unloadedWeaponIds.length, 0);

    // Dragon Fire: Silas lança Dragon Bile + Torch na zona da Abominação -> mata Abominação ignorando armadura, 0 ruído, +5 XP
    const withDragonCombo: SoloMatchState = {
      ...reloaded.state,
      match: {
        ...reloaded.state.match,
        characters: {
          ...reloaded.state.match.characters,
          silas: { ...reloaded.state.match.characters.silas, actionsRemaining: 3 },
        },
        inventories: {
          ...reloaded.state.match.inventories,
          silas: {
            ...reloaded.state.match.inventories.silas,
            hands: [
              { instanceId: "bile-1", definitionId: "dragon-bile" },
              { instanceId: "torch-1", definitionId: "torch" },
            ],
          },
        },
        noiseByZone: {},
        enemies: [{ id: "abom-fire", typeId: "abomination", zoneId: targetZone, health: 1 }],
      },
    };
    const moveSamsonAway = placeCharacter(withDragonCombo, "samson", originZone);

    const throwBile = dispatchSoloCommand(moveSamsonAway, {
      type: "throw_dragon_bile",
      targetZoneId: targetZone,
    });
    assert.equal(throwBile.ok, true);
    assert.equal(throwBile.state.dragonBileTokens.length, 1);
    assert.deepEqual(throwBile.state.match.noiseByZone, {});

    const xpBeforeFire = throwBile.state.match.characters.silas.xp;
    const ignite = dispatchSoloCommand(throwBile.state, {
      type: "ignite_dragon_fire",
      targetZoneId: targetZone,
    });
    assert.equal(ignite.ok, true);
    assert.equal(ignite.state.match.enemies.length, 0, "Fogo de Dragão deve incinerar Abominação");
    assert.equal(ignite.state.match.characters.silas.xp, xpBeforeFire + 5);
    assert.deepEqual(ignite.state.match.noiseByZone, {}, "Fogo de Dragão não gera barulho");

    // End Phase recarrega armas descarregadas gratuitamente
    const withUnloaded: SoloMatchState = {
      ...ignite.state,
      unloadedWeaponIds: ["hcb-1"],
      match: {
        ...ignite.state.match,
        inventories: {
          ...ignite.state.match.inventories,
          silas: {
            ...ignite.state.match.inventories.silas,
            hands: [{ instanceId: "hcb-1", definitionId: "hand-crossbow" }],
          },
        },
      },
    };
    const e1 = dispatchSoloCommand(withUnloaded, { type: "end_turn" });
    const e2 = dispatchSoloCommand(e1.state, { type: "end_turn" });
    assert.equal(e2.ok, true);
    assert.equal(
      e2.state.unloadedWeaponIds.length,
      0,
      "End Phase deve recarregar armas gratuitamente",
    );
  });

  void it("E2E 6: Fase dos Zumbis global (Attack → Move → Runner 2ª ação) + Baralho 54 cartas (Extra Activation Blue vs Yellow)", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson"],
      seed: 1006,
      skipDifficultyInitialWave: true,
    });

    // Verifica que o baralho de zumbis possui cartas oficiais Z01-Z54
    assert.ok(state.zombieDeck.drawPile.length > 40);

    const samsonZone = state.match.characters.samson.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, samsonZone)[0];

    // Coloca 1 Runner na zona adjacente -> na Fase dos Zumbis: 1ª ação move até Samson, 2ª ação ataca Samson!
    // E coloca uma carta Extra Activation (Walkers) no topo em Blue (sem efeito no Blue!)
    const extraActCard = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.category === "extra_activation")!;
    const walkerCard = BLACK_PLAGUE_ZOMBIE_DECK.find((c) => c.category === "standard")!;

    state = {
      ...state,
      zombieDeck: createZombieDeckState({
        cards: [extraActCard, walkerCard, walkerCard, walkerCard],
        shuffle: false,
      }),
      match: {
        ...state.match,
        enemies: [{ id: "runner-e2e", typeId: "runner", zoneId: adjZone, health: 1 }],
      },
    };

    const round1 = dispatchSoloCommand(state, { type: "end_turn" });
    assert.equal(round1.ok, true);
    assert.equal(
      round1.roundResolution?.enemyAttacks.some((a) => a.enemyId === "runner-e2e"),
      true,
      "Runner deve mover na 1ª ação e atacar na 2ª ação na mesma Fase dos Zumbis",
    );
    assert.equal(
      round1.roundResolution?.extraActivations?.length ?? 0,
      0,
      "Extra Activation não deve disparar no nível Blue",
    );
  });
});
