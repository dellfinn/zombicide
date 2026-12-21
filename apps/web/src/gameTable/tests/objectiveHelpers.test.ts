import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSoloMatch,
  executeSoloCommandSequence,
  planMoveAndPickupObjective,
} from "../../../../../packages/engine/singleplayer/index.ts";
import { resolveObjectiveTokenClickAction } from "../objectiveHelpers.ts";

describe("gameTable/objectiveHelpers — clique em objetivo e movimento (regressão Sansão em t0:ne)", () => {
  it("resolveObjectiveTokenClickAction coleta na mesma zona, move+coleta em move mode e orienta em inspect", () => {
    // Mesma zona -> coleta imediata
    assert.deepEqual(
      resolveObjectiveTokenClickAction({
        matchStatus: "in_progress",
        interactionMode: "inspect",
        activeZoneId: "t0:ne",
        tokenId: "q1-obj-red-1",
        tokenZoneId: "t0:ne",
        isAccessibleDestination: false,
      }),
      { kind: "pickup", objectiveId: "q1-obj-red-1" },
    );

    // Zona diferente em modo move -> move_and_pickup (nunca bloqueia o movimento)
    assert.deepEqual(
      resolveObjectiveTokenClickAction({
        matchStatus: "in_progress",
        interactionMode: "move",
        activeZoneId: "t0:e",
        tokenId: "q1-obj-red-1",
        tokenZoneId: "t0:ne",
        isAccessibleDestination: true,
      }),
      { kind: "move_and_pickup", objectiveId: "q1-obj-red-1", targetZoneId: "t0:ne" },
    );

    // Modo inspect -> hint_move
    assert.deepEqual(
      resolveObjectiveTokenClickAction({
        matchStatus: "in_progress",
        interactionMode: "inspect",
        activeZoneId: "t0:e",
        tokenId: "q1-obj-red-1",
        tokenZoneId: "t0:ne",
        isAccessibleDestination: true,
      }),
      { kind: "hint_move", targetZoneId: "t0:ne" },
    );

    // Modos de combate/habilidade/porta -> não dispara movimento acidental
    for (const mode of ["attack", "skill", "door"] as const) {
      assert.deepEqual(
        resolveObjectiveTokenClickAction({
          matchStatus: "in_progress",
          interactionMode: mode,
          activeZoneId: "t0:e",
          tokenId: "q1-obj-red-1",
          tokenZoneId: "t0:ne",
          isAccessibleDestination: true,
        }),
        { kind: "none" },
      );
    }

    // Partida encerrada -> none
    assert.deepEqual(
      resolveObjectiveTokenClickAction({
        matchStatus: "victory",
        interactionMode: "move",
        activeZoneId: "t0:e",
        tokenId: "q1-obj-red-1",
        tokenZoneId: "t0:ne",
        isAccessibleDestination: true,
      }),
      { kind: "none" },
    );
  });

  it("integração Quest 1: Sansão em t0:e com 1 PA move até t0:ne ao clicar no objetivo no modo move", () => {
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson"],
      difficulty: "normal",
      seed: 123,
      skipDifficultyInitialWave: true,
    });

    const token = Object.values(state.match.mission.objectiveTokens ?? {}).find(
      (t) => t.zoneId === "t0:ne" && !t.taken,
    );
    assert.ok(token, "Quest 1 deve possuir um objetivo em t0:ne");

    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          samson: {
            ...state.match.characters.samson,
            zoneId: "t0:e",
            actionsRemaining: 1,
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            samson: {
              ...state.match.navigation.entities.samson,
              zoneId: "t0:e",
              actionsRemaining: 1,
            },
          },
        },
      },
    };

    const action = resolveObjectiveTokenClickAction({
      matchStatus: state.match.mission.status,
      interactionMode: "move",
      activeZoneId: "t0:e",
      tokenId: token.id,
      tokenZoneId: "t0:ne",
      isAccessibleDestination: true,
    });
    assert.equal(action.kind, "move_and_pickup");

    const plan = planMoveAndPickupObjective(state, token.id, "samson");
    assert.equal(plan.ok, true);
    assert.equal(plan.moveSteps, 1);
    assert.equal(plan.moveApCost, 1);
    assert.equal(plan.willPickup, false, "Com apenas 1 PA, deve mover sem tentar coletar");
    assert.deepEqual(plan.commands, [{ type: "move", targetZoneId: "t0:ne" }]);

    const exec = executeSoloCommandSequence(state, plan.commands);
    assert.equal(exec.ok, true);
    assert.equal(exec.finalState.match.navigation.entities.samson.zoneId, "t0:ne");
    assert.equal(exec.finalState.match.characters.samson.actionsRemaining, 0);
  });
});
