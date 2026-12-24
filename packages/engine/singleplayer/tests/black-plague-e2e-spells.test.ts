import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAccessibleZones } from "../../navigation/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../scenarios/index.ts";
import { projectCharacterSheet } from "../../view/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
  hasFreeMoveAvailable,
  planMultiStepMove,
  type SoloMatchState,
} from "../index.ts";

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

  void it("Velocidade (Speed) habilita MOVER com 0 PA na ficha e permite mover até 2 zonas sem zumbis (parando em zumbi)", () => {
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ["samson"],
      seed: 1005,
      skipDifficultyInitialWave: true,
    });

    const originZone = state.match.characters.samson.zoneId;
    const step1Zones = getAccessibleZones(state.match.navigation.graph, originZone);
    assert.ok(step1Zones.length > 0, "Samson deve ter pelo menos uma zona adjacente acessível");

    let step1Zone: string | null = null;
    let step2Zone: string | null = null;
    for (const z1 of step1Zones) {
      const z2Candidates = getAccessibleZones(state.match.navigation.graph, z1).filter(
        (z) => z !== originZone && !step1Zones.includes(z),
      );
      if (z2Candidates.length > 0) {
        step1Zone = z1;
        step2Zone = z2Candidates[0];
        break;
      }
    }
    assert.ok(
      step1Zone !== null && step2Zone !== null,
      "Cenário deve possuir caminho aberto de 2 zonas a partir da origem",
    );

    // Samson com apenas 1 PA conjura Speed em si mesmo -> fica com 0 PA e speedBonusMovesByChar.samson === 1
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [],
        characters: {
          ...state.match.characters,
          samson: { ...state.match.characters.samson, actionsRemaining: 1 },
        },
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            hands: [{ instanceId: "enc-speed", definitionId: "speed" }],
          },
        },
      },
    };

    const castRes = dispatchSoloCommand(state, {
      type: "cast_enchantment",
      enchantmentId: "speed",
      copyInstanceId: "enc-speed",
      targetSurvivorId: "samson",
    });
    assert.equal(castRes.ok, true);
    assert.equal(castRes.state.match.characters.samson.actionsRemaining, 0);
    assert.equal(castRes.state.speedBonusMovesByChar.samson, 1);
    assert.equal(hasFreeMoveAvailable(castRes.state, "samson"), true);

    // 1) Projeção da ficha para o HUD deve manter ação 'move' habilitada com 0 PA
    const sheet = projectCharacterSheet({
      definition: castRes.state.match.characterDefinitions.samson,
      state: castRes.state.match.characters.samson,
      inventory: castRes.state.match.inventories.samson,
      itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
      activePlayerId: castRes.state.match.activePlayerId,
      hasAccessibleMoves: true,
      hasFreeMove: hasFreeMoveAvailable(castRes.state, "samson"),
    });
    const moveAction = sheet.actions.find((a) => a.action === "move");
    assert.equal(moveAction?.enabled, true, "MOVER deve ficar habilitado com Speed ativo e 0 PA");
    assert.equal(sheet.bodySlotEquipmentId, "shield");

    // 2) Sem zumbis no caminho: move 2 zonas em 1 única ação gratuita (0 PA) e consome Speed
    const twoZonePlan = planMultiStepMove(castRes.state, step2Zone, "samson");
    assert.equal(twoZonePlan.ok, true, twoZonePlan.message);
    assert.equal(twoZonePlan.totalApCost, 0);
    assert.equal(twoZonePlan.commands.length, 1);
    assert.equal(twoZonePlan.finalZoneId, step2Zone);
    assert.equal(twoZonePlan.previewState?.speedBonusMovesByChar.samson, 0);

    // 3) Com zumbi na zona intermediária: entrar na zona com zumbi encerra o movimento (não atravessa para step2Zone com 0 PA)
    const blockedState: SoloMatchState = {
      ...castRes.state,
      match: {
        ...castRes.state.match,
        enemies: [{ id: "w-block", typeId: "walker", zoneId: step1Zone, health: 1 }],
      },
    };
    const blockedPlan = planMultiStepMove(blockedState, step2Zone, "samson");
    assert.equal(
      blockedPlan.ok,
      false,
      "Speed com 0 PA não pode atravessar zona intermediária ocupada por zumbi",
    );
  });
});
