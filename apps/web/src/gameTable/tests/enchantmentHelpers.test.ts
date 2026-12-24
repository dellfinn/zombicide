import assert from "node:assert/strict";
import test from "node:test";

import { getAccessibleZones } from "../../../../../packages/engine/navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../../packages/engine/singleplayer/solo.ts";
import {
  getEnchantmentDisplayName,
  getEnchantmentTargetSurvivorIds,
  getEnchantmentTargetZoneIds,
  resolveEnchantmentZoneClick,
  resolveSurvivorEnchantmentCastStep,
} from "../enchantmentHelpers.ts";

test("getEnchantmentTargetSurvivorIds encontra aliados feridos em alcance 0-1 mesmo com conjurador de vida cheia", () => {
  const base = createSoloMatch({
    scenarioId: 0,
    characterIds: ["ann", "clovis"],
    difficulty: "normal",
    seed: 3026,
  });

  const actorZone = base.match.navigation.entities.ann.zoneId;
  const adjacentZones = getAccessibleZones(base.match.navigation.graph, actorZone);
  assert.ok(adjacentZones.length > 0);
  const adjZone = adjacentZones[0];

  // Ninguém ferido -> Cura sem alvos válidos, mas Invisibilidade e Velocidade têm 2 alvos (Ann e Clovis)
  assert.deepEqual(getEnchantmentTargetSurvivorIds(base.match, "ann", "healing"), []);
  assert.deepEqual(getEnchantmentTargetSurvivorIds(base.match, "ann", "invisibility"), [
    "ann",
    "clovis",
  ]);
  assert.deepEqual(getEnchantmentTargetSurvivorIds(base.match, "ann", "speed"), ["ann", "clovis"]);

  // Clovis ferido em zona adjacente com LoS, Ann com vida cheia -> Cura encontra Clovis
  const woundedAllyMatch = {
    ...base.match,
    characters: {
      ...base.match.characters,
      clovis: {
        ...base.match.characters.clovis,
        zoneId: adjZone,
        health: Math.max(1, base.match.characters.clovis.maxHealth - 1),
      },
    },
    navigation: {
      ...base.match.navigation,
      entities: {
        ...base.match.navigation.entities,
        clovis: {
          ...base.match.navigation.entities.clovis,
          zoneId: adjZone,
        },
      },
    },
  };

  const healingTargets = getEnchantmentTargetSurvivorIds(woundedAllyMatch, "ann", "healing");
  assert.deepEqual(healingTargets, ["clovis"]);
  assert.deepEqual(getEnchantmentTargetZoneIds(woundedAllyMatch, healingTargets), [adjZone]);

  // Como só existe 1 alvo ferido, resolveSurvivorEnchantmentCastStep conjura direto em Clovis
  assert.deepEqual(
    resolveSurvivorEnchantmentCastStep({
      targetSurvivorIds: healingTargets,
      enchantmentId: "healing",
    }),
    { kind: "cast_now", targetSurvivorId: "clovis" },
  );

  // Com 2 alvos válidos (Invisibilidade), entra em modo pick_survivor
  const invisTargets = getEnchantmentTargetSurvivorIds(woundedAllyMatch, "ann", "invisibility");
  assert.deepEqual(invisTargets, ["ann", "clovis"]);
  assert.deepEqual(
    resolveSurvivorEnchantmentCastStep({
      targetSurvivorIds: invisTargets,
      enchantmentId: "invisibility",
    }),
    { kind: "pick_survivor" },
  );

  // Clique na zona de Clovis (único alvo válido lá) resolve direto para Clovis
  assert.deepEqual(
    resolveEnchantmentZoneClick({
      match: woundedAllyMatch,
      targetSurvivorIds: invisTargets,
      zoneId: adjZone,
    }),
    { kind: "cast_now", targetSurvivorId: "clovis" },
  );

  // Quando ambos estão na mesma zona, clique na zona retorna ambíguo para exigir clique no retrato/miniatura
  assert.deepEqual(
    resolveEnchantmentZoneClick({
      match: base.match,
      targetSurvivorIds: ["ann", "clovis"],
      zoneId: actorZone,
    }),
    { kind: "ambiguous", candidateIds: ["ann", "clovis"] },
  );
});

test("motor solo conjura Cura, Invisibilidade e Velocidade em aliado alvo em alcance 0-1", () => {
  const base = createSoloMatch({
    scenarioId: 0,
    characterIds: ["ann", "clovis"],
    difficulty: "normal",
    seed: 3027,
  });

  const actorZone = base.match.navigation.entities.ann.zoneId;
  const adjacentZones = getAccessibleZones(base.match.navigation.graph, actorZone);
  assert.ok(adjacentZones.length > 0);
  const adjZone = adjacentZones[0];

  assert.equal(getEnchantmentDisplayName("healing"), "Cura (+1 Vida)");
  assert.equal(getEnchantmentDisplayName("invisibility"), "Invisibilidade");
  assert.equal(getEnchantmentDisplayName("speed"), "Velocidade");

  // 1. Cura em Clovis ferido na zona adjacente (Ann com vida cheia)
  const healState = {
    ...base,
    match: {
      ...base.match,
      characters: {
        ...base.match.characters,
        clovis: {
          ...base.match.characters.clovis,
          zoneId: adjZone,
          health: base.match.characters.clovis.maxHealth - 1,
        },
      },
      navigation: {
        ...base.match.navigation,
        entities: {
          ...base.match.navigation.entities,
          clovis: {
            ...base.match.navigation.entities.clovis,
            zoneId: adjZone,
          },
        },
      },
      inventories: {
        ...base.match.inventories,
        ann: {
          ...base.match.inventories.ann,
          hands: [
            { instanceId: "heal-copy-1", definitionId: "healing" },
            { instanceId: "invis-copy-1", definitionId: "invisibility" },
          ],
        },
      },
    },
  };

  const healRes = dispatchSoloCommand(healState, {
    type: "cast_enchantment",
    enchantmentId: "healing",
    copyInstanceId: "heal-copy-1",
    targetSurvivorId: "clovis",
  });
  assert.equal(healRes.ok, true, healRes.message);
  assert.equal(
    healRes.state.match.characters.clovis.health,
    healState.match.characters.clovis.maxHealth,
  );

  // 2. Invisibilidade em Clovis na zona adjacente
  const invisRes = dispatchSoloCommand(healRes.state, {
    type: "cast_enchantment",
    enchantmentId: "invisibility",
    copyInstanceId: "invis-copy-1",
    targetSurvivorId: "clovis",
  });
  assert.equal(invisRes.ok, true, invisRes.message);
  assert.ok(invisRes.state.invisibleSurvivorIds.includes("clovis"));

  // 3. Velocidade em Clovis na zona adjacente
  const speedState = {
    ...invisRes.state,
    match: {
      ...invisRes.state.match,
      inventories: {
        ...invisRes.state.match.inventories,
        ann: {
          ...invisRes.state.match.inventories.ann,
          hands: [{ instanceId: "speed-copy-1", definitionId: "speed" }],
        },
      },
    },
  };
  const speedRes = dispatchSoloCommand(speedState, {
    type: "cast_enchantment",
    enchantmentId: "speed",
    copyInstanceId: "speed-copy-1",
    targetSurvivorId: "clovis",
  });
  assert.equal(speedRes.ok, true, speedRes.message);
  assert.equal(speedRes.state.speedBonusMovesByChar.clovis, 1);
});
