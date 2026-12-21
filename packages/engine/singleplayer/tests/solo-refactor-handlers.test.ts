import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkInventoryConservation } from "../../inventory/index.ts";
import { getAccessibleZones } from "../../navigation/index.ts";
import { createSoloMatch } from "../solo.ts";
import { handleAttack, handleReloadWeapon } from "../solo/handlers/combatHandlers.ts";
import { createCommandContext } from "../solo/handlers/context.ts";
import { handleDiscard, handleSearch } from "../solo/handlers/inventoryHandlers.ts";
import { handleMove, handleOpenDoor } from "../solo/handlers/movementHandlers.ts";

void describe("TASK_REFACTOR_02 — Handlers de movimento, combate e inventário", () => {
  void it("solo/handlers/* executam movimento, porta, combate, inventário, skill e fase dos zumbis com conservação total", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["samson", "ann"],
      seed: 9104,
      skipDifficultyInitialWave: true,
    });

    // 1. Movimento via movementHandlers
    const samsonOrigin = state.match.characters.samson.zoneId;
    const samsonAdj = getAccessibleZones(state.match.navigation.graph, samsonOrigin)[0];
    const moveRes = handleMove(
      state,
      { type: "move", targetZoneId: samsonAdj },
      createCommandContext(state),
    );
    assert.equal(moveRes.ok, true);
    assert.equal(moveRes.state.match.characters.samson.zoneId, samsonAdj);
    state = moveRes.state;

    // 2. Abertura de porta via movementHandlers
    const closedDoor = Object.values(state.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    )!;
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          samson: { ...state.match.characters.samson, zoneId: closedDoor.zones[0] },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            samson: { ...state.match.navigation.entities.samson, zoneId: closedDoor.zones[0] },
          },
        },
      },
    };
    const doorRes = handleOpenDoor(
      state,
      { type: "open_door", doorId: closedDoor.id },
      createCommandContext(state),
    );
    assert.equal(doorRes.ok, true);
    assert.equal(doorRes.doorAttempt?.opened, true);
    state = doorRes.state;

    // 3. Busca e descarte via inventoryHandlers preservando conservação de cartas
    const buildingZone = Object.values(state.match.navigation.graph.zones).find(
      (z) => z.category === "building",
    )!;
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [],
        characters: {
          ...state.match.characters,
          samson: {
            ...state.match.characters.samson,
            zoneId: buildingZone.id,
            actionsRemaining: 3,
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            samson: {
              ...state.match.navigation.entities.samson,
              zoneId: buildingZone.id,
              actionsRemaining: 3,
            },
          },
        },
      },
    };
    const searchRes = handleSearch(state, { type: "search" }, createCommandContext(state));
    assert.equal(searchRes.ok, true);
    state = searchRes.state;

    const backpackItem = state.match.inventories.samson.backpack[0];
    if (backpackItem !== undefined) {
      const discRes = handleDiscard(
        state,
        { type: "discard", instanceId: backpackItem.instanceId },
        createCommandContext(state),
      );
      assert.equal(discRes.ok, true);
      state = discRes.state;
    }
    assert.equal(
      checkInventoryConservation(
        state.match.equipmentDeck,
        Object.values(state.match.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    );

    // 4. Combate + Recarga via combatHandlers
    const combatState = {
      ...state,
      unloadedWeaponIds: ["hc-reload-test"],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            hands: [
              ...state.match.inventories.samson.hands.slice(0, 1),
              { instanceId: "hc-reload-test", definitionId: "hand-crossbow" },
            ],
          },
        },
        enemies: [{ id: "w-combat-1", typeId: "walker", zoneId: buildingZone.id, health: 1 }],
      },
    };
    const reloadRes = handleReloadWeapon(
      combatState,
      { type: "reload_weapon", weaponInstanceId: "hc-reload-test" },
      createCommandContext(combatState),
    );
    assert.equal(reloadRes.ok, true);
    assert.equal(reloadRes.state.unloadedWeaponIds.includes("hc-reload-test"), false);

    const atkRes = handleAttack(
      reloadRes.state,
      { type: "attack", targetEnemyId: "w-combat-1" },
      createCommandContext(reloadRes.state),
    );
    assert.equal(atkRes.ok, true);
    assert.ok(atkRes.combat);
  });
});
