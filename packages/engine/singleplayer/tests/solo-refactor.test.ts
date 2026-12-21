import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkInventoryConservation } from "../../inventory/index.ts";
import * as debugFacade from "../debugSimulation.ts";
import * as soloFacade from "../solo.ts";
import { createSoloMatch } from "../solo.ts";
import {
  addNoise,
  computeTeamFoodCounts,
  computeZombieCountByZone,
  consumeActionOrTypedFree,
  handleSurvivorDeaths,
  highestDangerLevel,
  syncNavigationEntities,
} from "../solo/stateSync.ts";
import {
  buildReloadableWeaponsList,
  getArmorAndShieldInfo,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  resolveItemDef,
  toWeaponProfile,
} from "../solo/weapons.ts";

void describe("TASK_REFACTOR_02 — Fachadas, Armas e StateSync", () => {
  void it("preserva todos os exports públicos das fachadas solo.ts e debugSimulation.ts", () => {
    const expectedSoloExports = [
      "SOLO_SCHEMA_VERSION",
      "SOLO_DIFFICULTY_META",
      "getSoloDifficultyMeta",
      "getEquippedWeaponProfiles",
      "getBestDoorOpener",
      "getMovementCostForZone",
      "getAdjacentClosedDoors",
      "getTradeEligibleAllies",
      "canSurvivorSearch",
      "getValidAttackTargetIds",
      "hasUsableTypedFreeAction",
      "getActivatableSkills",
      "createSoloMatch",
      "dispatchSoloCommand",
      "serializeSoloMatch",
      "deserializeSoloMatch",
    ];
    for (const key of expectedSoloExports) {
      assert.ok(key in soloFacade, `Export ausente em solo.ts: ${key}`);
    }

    const expectedDebugExports = [
      "DEBUG_SCENARIO_PRESETS",
      "getEnemyTypeLabelPt",
      "formatZombieCardEffect",
      "getDebugInvariants",
      "stackZombieDeckTop",
      "debugSpawnEnemy",
      "debugRemoveEnemy",
      "debugClearEnemiesInZone",
      "debugMoveSurvivor",
      "debugMoveEnemy",
      "debugSetSurvivorHealth",
      "debugSetSurvivorXp",
      "debugSetZoneNoise",
      "debugRunZombieActivationStep",
      "debugRunSpawnStep",
      "debugDrawSpawnCard",
      "debugRunEndPhase",
      "debugRunFullRoundEnd",
      "createDebugScenarioPreset",
    ];
    for (const key of expectedDebugExports) {
      assert.ok(key in debugFacade, `Export ausente em debugSimulation.ts: ${key}`);
    }
  });

  void it("solo/weapons.ts resolve perfis de armas, abridores de porta, armadura/escudo e lista recarregável", () => {
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson", "silas", "clovis"],
      seed: 9101,
      skipDifficultyInitialWave: true,
    });

    const hammerDef = resolveItemDef(state, "hammer");
    assert.ok(hammerDef);
    const hammerProfile = toWeaponProfile(hammerDef, "hammer-inst");
    assert.ok(hammerProfile);
    assert.equal(hammerProfile.kind, "melee");

    const samsonProfiles = getEquippedWeaponProfiles(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
    );
    assert.ok(samsonProfiles.length > 0);

    const samsonOpener = getBestDoorOpener(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
    );
    assert.equal(samsonOpener?.mode, "auto");
    assert.equal(samsonOpener?.noisy, true);

    const silasOpener = getBestDoorOpener(
      state.match.inventories.silas,
      state.match.equipmentDeck.definitions,
    );
    assert.equal(silasOpener, null);

    // Iron Hide (Samson sem armadura equipada recebe 5+)
    const samsonArmor = getArmorAndShieldInfo(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
      state.match.characters.samson,
    );
    assert.equal(samsonArmor.armorTarget, 5);
    assert.equal(samsonArmor.ironHideBonus, 0);

    const stateWithCrossbow = {
      ...state,
      unloadedWeaponIds: ["hc-1"],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          clovis: {
            ...state.match.inventories.clovis,
            hands: [{ instanceId: "hc-1", definitionId: "hand-crossbow" }],
          },
        },
      },
    };
    const reloadables = buildReloadableWeaponsList(stateWithCrossbow);
    assert.equal(
      reloadables.some((w) => w.instanceId === "hc-1" && w.unloaded),
      true,
    );
  });

  void it("solo/stateSync.ts sincroniza perigo, ruído, mortes com descarte e consumo de ações livres", () => {
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["nelly", "clovis"],
      seed: 9102,
      skipDifficultyInitialWave: true,
    });

    assert.equal(highestDangerLevel(Object.values(state.match.characters)), "blue");
    const upgradedChars = [
      { ...state.match.characters.nelly, dangerLevel: "orange" as const },
      { ...state.match.characters.clovis, dangerLevel: "red" as const, health: 0 },
    ];
    // Sobreviventes mortos não elevam o nível de perigo
    assert.equal(highestDangerLevel(upgradedChars), "orange");

    const noisy = addNoise(state.match.noiseByZone, "z-1", 2);
    assert.equal(noisy["z-1"], 2);
    assert.equal(addNoise(noisy, "z-1", 1)["z-1"], 3);

    const counts = computeZombieCountByZone([
      { id: "e1", typeId: "walker", zoneId: "z-1", health: 1 },
      { id: "e2", typeId: "runner", zoneId: "z-1", health: 1 },
      { id: "e3", typeId: "walker", zoneId: "z-1", health: 0 },
    ]);
    assert.equal(counts["z-1"], 2);

    const foodCounts = computeTeamFoodCounts(state.match.inventories, state.match.characters);
    assert.equal(typeof foodCounts, "object");

    // Consumo de ação livre tipada (Nelly possui Free Move)
    const freeRes = consumeActionOrTypedFree(state.match.characters.nelly, "move", 1);
    assert.equal(freeRes.ok, true);
    assert.equal(freeRes.usedFreeAction, true);
    assert.equal(freeRes.survivor.actionsRemaining, state.match.characters.nelly.actionsRemaining);

    // Morte de sobrevivente limpa inventário e preserva conservação de cartas
    const deadChars = {
      ...state.match.characters,
      clovis: { ...state.match.characters.clovis, health: 0 },
    };
    const deathRes = handleSurvivorDeaths({
      prevCharacters: state.match.characters,
      nextCharacters: deadChars,
      inventories: state.match.inventories,
      equipmentDeck: state.match.equipmentDeck,
    });
    assert.deepEqual(deathRes.newlyDeadIds, ["clovis"]);
    assert.equal(deathRes.inventories.clovis.hands.length, 0);
    assert.equal(
      checkInventoryConservation(
        deathRes.equipmentDeck,
        Object.values(deathRes.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    );

    const syncedNav = syncNavigationEntities(
      state.match.navigation,
      {
        ...state.match.characters,
        nelly: { ...state.match.characters.nelly, actionsRemaining: 1 },
      },
      "solo-1",
    );
    assert.equal(syncedNav.entities.nelly.actionsRemaining, 1);
  });
});
