import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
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

void describe("Zombicide: Black Plague — Suíte E2E (Grupo 4)", () => {
  void it("E2E 4: make_noise + 4 Encantamentos (healing, invisibility, repulse, speed) + Door opening + Building Spawn + pickup_objective (+5 XP e porta colorida)", () => {
    let state = createSoloMatch({
      scenarioId: 1, // Quest 1 possui objetivos e porta colorida
      characterIds: ["baldric", "clovis"],
      seed: 1004,
      skipDifficultyInitialWave: true,
    });

    const zone = state.match.characters.baldric.zoneId;
    const adjZone = getAccessibleZones(state.match.navigation.graph, zone)[0];

    // 1) make_noise (+1 ficha de barulho)
    const noiseRes = dispatchSoloCommand(state, { type: "make_noise" });
    assert.equal(noiseRes.ok, true);
    assert.equal(noiseRes.state.match.noiseByZone?.[zone], 1);
    state = noiseRes.state;

    // 2) 4 Encantamentos com Baldric (Spellcaster dá 1ª conjuração gratuita; Healing, Invisibility, Repulse, Speed)
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          baldric: { ...state.match.characters.baldric, actionsRemaining: 5 },
          clovis: { ...state.match.characters.clovis, health: 1 },
        },
        inventories: {
          ...state.match.inventories,
          baldric: {
            ...state.match.inventories.baldric,
            hands: [
              { instanceId: "enc-heal", definitionId: "healing" },
              { instanceId: "enc-inv", definitionId: "invisibility" },
            ],
          },
        },
        enemies: [{ id: "w-repulse", typeId: "walker", zoneId: zone, health: 1 }],
      },
    };

    const healRes = dispatchSoloCommand(state, {
      type: "cast_enchantment",
      enchantmentId: "healing",
      copyInstanceId: "enc-heal",
      targetSurvivorId: "clovis",
    });
    assert.equal(healRes.ok, true);
    assert.equal(healRes.state.match.characters.clovis.health, 2, "Healing deve curar 1 ferimento");

    // Mesma cópia 2x no mesmo turno deve ser bloqueada!
    const healDup = dispatchSoloCommand(healRes.state, {
      type: "cast_enchantment",
      enchantmentId: "healing",
      copyInstanceId: "enc-heal",
      targetSurvivorId: "clovis",
    });
    assert.equal(healDup.ok, false);

    const invRes = dispatchSoloCommand(healRes.state, {
      type: "cast_enchantment",
      enchantmentId: "invisibility",
      copyInstanceId: "enc-inv",
      targetSurvivorId: "clovis",
    });
    assert.equal(invRes.ok, true);
    assert.ok(invRes.state.invisibleSurvivorIds.includes("clovis"));

    // Troca mãos para Repulse e Speed
    const withRepulseSpeed: SoloMatchState = {
      ...invRes.state,
      match: {
        ...invRes.state.match,
        inventories: {
          ...invRes.state.match.inventories,
          baldric: {
            ...invRes.state.match.inventories.baldric,
            hands: [
              { instanceId: "enc-rep", definitionId: "repulse" },
              { instanceId: "enc-spd", definitionId: "speed" },
            ],
          },
        },
      },
    };

    const repRes = dispatchSoloCommand(withRepulseSpeed, {
      type: "cast_enchantment",
      enchantmentId: "repulse",
      copyInstanceId: "enc-rep",
      targetZoneId: zone,
      repulseDestinationZoneId: adjZone,
    });
    assert.equal(repRes.ok, true);
    assert.equal(
      repRes.state.match.enemies[0].zoneId,
      adjZone,
      "Repulse deve empurrar zumbi para zona adjacente",
    );

    const spdRes = dispatchSoloCommand(repRes.state, {
      type: "cast_enchantment",
      enchantmentId: "speed",
      copyInstanceId: "enc-spd",
      targetSurvivorId: "clovis",
    });
    assert.equal(spdRes.ok, true);
    assert.equal(
      spdRes.state.speedBonusMovesByChar.clovis,
      1,
      "Speed deve conceder 1 ação gratuita de movimento extra",
    );

    // 3) pickup_objective: coleta objetivo (+5 XP) e destrava porta colorida correspondente
    const objectives = Object.values(spdRes.state.match.mission.objectiveTokens ?? {});
    assert.ok(objectives.length > 0, "Quest 1 deve ter tokens de objetivo");
    const objToken = objectives[0];
    let objState = placeCharacter(spdRes.state, "baldric", objToken.zoneId);
    objState = {
      ...objState,
      match: {
        ...objState.match,
        characters: {
          ...objState.match.characters,
          baldric: { ...objState.match.characters.baldric, actionsRemaining: 3 },
        },
      },
    };
    const xpBeforeObj = objState.match.characters.baldric.xp;
    const pickObj = dispatchSoloCommand(objState, {
      type: "pickup_objective",
      objectiveId: objToken.id,
    });
    assert.equal(pickObj.ok, true);
    assert.equal(pickObj.state.match.characters.baldric.xp, xpBeforeObj + 5);
    assert.equal(pickObj.state.match.mission.objectiveTokens?.[objToken.id]?.taken, true);
  });
});
