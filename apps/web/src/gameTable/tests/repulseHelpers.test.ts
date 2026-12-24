import assert from "node:assert/strict";
import test from "node:test";

import { getAccessibleZones } from "../../../../../packages/engine/navigation/index.ts";
import {
  createSoloMatch,
  dispatchSoloCommand,
} from "../../../../../packages/engine/singleplayer/solo.ts";
import {
  getRepulseDestinationZoneIds,
  getRepulseTargetZoneIds,
  resolveRepulseCastStep,
} from "../repulseHelpers.ts";

test("getRepulseTargetZoneIds filtra zonas com zumbis em alcance 0-1, LoS e saída acessível", () => {
  const base = createSoloMatch({
    scenarioId: 0,
    characterIds: ["ann", "clovis"],
    difficulty: "normal",
    seed: 2026,
  });

  const actorId = "ann";
  const actorZone = base.match.navigation.entities[actorId].zoneId;
  const adjacentZones = getAccessibleZones(base.match.navigation.graph, actorZone);
  assert.ok(adjacentZones.length > 0, "Esperava ao menos uma zona adjacente acessível");
  const adjZone = adjacentZones[0];

  // Sem zumbis no tabuleiro -> nenhuma zona válida
  const emptyMatch = { ...base.match, enemies: [] };
  assert.deepEqual(getRepulseTargetZoneIds(emptyMatch, actorId), []);

  // Com 1 zumbi vivo na zona adjacente -> zona adjacente válida
  const seededMatch = {
    ...base.match,
    enemies: [
      {
        id: "z-test-1",
        typeId: "walker",
        zoneId: adjZone,
        health: 1,
      },
    ],
  };
  const targets = getRepulseTargetZoneIds(seededMatch, actorId);
  assert.ok(targets.includes(adjZone));

  const destinations = getRepulseDestinationZoneIds(seededMatch, adjZone);
  assert.ok(destinations.includes(actorZone));
});

test("resolveRepulseCastStep respeita zona pré-selecionada e conjura Repulsão ponta a ponta", () => {
  const base = createSoloMatch({
    scenarioId: 0,
    characterIds: ["ann", "clovis"],
    difficulty: "normal",
    seed: 2027,
  });

  const actorId = "ann";
  const actorZone = base.match.navigation.entities[actorId].zoneId;
  const adjacentZones = getAccessibleZones(base.match.navigation.graph, actorZone);
  assert.ok(adjacentZones.length > 0);
  const targetZone = adjacentZones[0];
  const destZones = getAccessibleZones(base.match.navigation.graph, targetZone);
  assert.ok(destZones.length > 0);

  const stateWithRepulse = {
    ...base,
    match: {
      ...base.match,
      inventories: {
        ...base.match.inventories,
        [actorId]: {
          ...base.match.inventories[actorId],
          hands: [
            { instanceId: "repulse-copy-1", definitionId: "repulse" },
            ...base.match.inventories[actorId].hands.slice(0, 1),
          ],
        },
      },
      enemies: [
        { id: "z-rep-1", typeId: "walker", zoneId: targetZone, health: 1 },
        { id: "z-rep-2", typeId: "runner", zoneId: targetZone, health: 1 },
      ],
    },
  };

  const targets = getRepulseTargetZoneIds(stateWithRepulse.match, actorId);
  assert.deepEqual(targets, [targetZone]);

  // Zona já selecionada no tabuleiro avança direto para escolha de destino (ou conjura se só houver 1 saída)
  const step = resolveRepulseCastStep({
    match: stateWithRepulse.match,
    targetZoneIds: targets,
    selectedZoneId: targetZone,
  });
  if (destZones.length === 1) {
    assert.deepEqual(step, {
      kind: "cast_now",
      targetZoneId: targetZone,
      destinationZoneId: destZones[0],
    });
  } else {
    assert.deepEqual(step, {
      kind: "pick_destination",
      sourceZoneId: targetZone,
    });
  }

  // Disparo real no engine move todos os zumbis da zona origem para a zona destino escolhida
  const chosenDest = destZones.find((z) => z !== actorZone) ?? destZones[0];
  const res = dispatchSoloCommand(stateWithRepulse, {
    type: "cast_enchantment",
    enchantmentId: "repulse",
    copyInstanceId: "repulse-copy-1",
    targetZoneId: targetZone,
    repulseDestinationZoneId: chosenDest,
  });
  assert.equal(res.ok, true, res.message);
  assert.equal(
    res.state.match.enemies.every((e) => e.zoneId === chosenDest),
    true,
  );
  assert.ok(res.state.castEnchantmentCopyIdsThisTurn.includes("repulse-copy-1"));
});
