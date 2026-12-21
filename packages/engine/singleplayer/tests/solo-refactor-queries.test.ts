import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { createSoloMatch } from "../solo.ts";
import {
  canSurvivorSearch,
  collectBuildingComponent,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  hasFreeMoveAvailable,
  hasUsableTypedFreeAction,
} from "../solo/queries.ts";

void describe("TASK_REFACTOR_02 — Submódulo solo/queries.ts", () => {
  void it("solo/queries.ts calcula custo de movimento, portas, busca, alvos, aliados e skills ativáveis", () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ["nelly", "ann", "samson"],
      seed: 9103,
      skipDifficultyInitialWave: true,
    });

    const startZone = state.match.characters.nelly.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, startZone)[0];
    assert.ok(adjZone);

    assert.equal(hasFreeMoveAvailable(state, "nelly"), true);
    const moveCost = getMovementCostForZone(state, "nelly", adjZone);
    assert.equal(moveCost.usesFreeMove, true);
    assert.equal(moveCost.apCost, 0);

    const allies = getTradeEligibleAllies(state, "nelly");
    assert.deepEqual(allies, ["ann", "samson"]);

    assert.equal(hasUsableTypedFreeAction(state.match, "nelly"), true);

    // Busca na rua deve ser bloqueada
    const searchStreet = canSurvivorSearch(state, "nelly");
    assert.equal(searchStreet.allowed, false);

    // Porta fechada adjacente e componente do edifício
    const closedDoor = Object.values(state.match.navigation.graph.doors).find(
      (d) => d.state === "closed",
    );
    if (closedDoor) {
      const buildingZones = collectBuildingComponent(
        state.match.navigation.graph,
        closedDoor.zones,
      );
      assert.ok(buildingZones.length > 0);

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
      assert.ok(getAdjacentClosedDoors(state, "samson").includes(closedDoor.id));
    }

    // Zumbi na mesma zona da Ann ativa alvos válidos e habilidade Sede de Sangue
    const annZone = state.match.characters.ann.zoneId;
    const annAdj = getAccessibleZones(state.match.navigation.graph, annZone)[0];
    const stateWithEnemies = {
      ...state,
      match: {
        ...state.match,
        activePlayerId: "solo-2",
        enemies: [
          { id: "w-q1", typeId: "walker", zoneId: annZone, health: 1 },
          { id: "w-q2", typeId: "walker", zoneId: annAdj, health: 1 },
        ],
      },
    };
    assert.ok(getValidAttackTargetIds(stateWithEnemies, "ann").includes("w-q1"));
    const annSkills = getActivatableSkills(stateWithEnemies, "ann");
    assert.equal(
      annSkills.some((s) => s.skillId === "bloodlust_melee" && s.enabled),
      true,
    );
  });
});
