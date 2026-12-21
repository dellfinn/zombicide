import assert from "node:assert/strict";
import test from "node:test";

import {
  createSoloMatch,
  dispatchSoloCommand,
  getTradeEligibleAllies,
  type SoloMatchState,
} from "../index.ts";
import { projectCharacterSheet } from "../../view/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../scenarios/index.ts";
import { checkInventoryConservation } from "../../inventory/index.ts";

void test("getTradeEligibleAllies retorna aliados vivos na mesma zona, mesmo que ja tenham encerrado o turno (0 PA)", () => {
  const initial = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "silas", "ann"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });

  // Todos começam na mesma zona inicial
  const initialAllies = getTradeEligibleAllies(initial, "clovis");
  assert.deepEqual(initialAllies, ["silas", "ann"]);

  // Simula Silas com 0 PA (já encerrou o turno) e Ann em outra zona
  const otherZone = Object.keys(initial.match.navigation.graph.zones).find(
    (z) => z !== initial.match.characters.clovis.zoneId,
  );
  assert.ok(
    otherZone !== undefined && otherZone.length > 0,
    "Deve existir ao menos outra zona no cenário 1",
  );

  const modified: SoloMatchState = {
    ...initial,
    activatedPlayerIdsThisRound: ["solo-2"],
    match: {
      ...initial.match,
      characters: {
        ...initial.match.characters,
        silas: { ...initial.match.characters.silas, actionsRemaining: 0 },
        ann: { ...initial.match.characters.ann, zoneId: otherZone },
      },
      navigation: {
        ...initial.match.navigation,
        entities: {
          ...initial.match.navigation.entities,
          silas: { ...initial.match.navigation.entities.silas, actionsRemaining: 0 },
          ann: { ...initial.match.navigation.entities.ann, zoneId: otherZone },
        },
      },
    },
  };

  // Silas continua elegível na mesma zona; Ann (em outra zona) não
  const allies = getTradeEligibleAllies(modified, "clovis");
  assert.deepEqual(allies, ["silas"]);

  // Ficha projetada com hasAllyInSameZone derivado de getTradeEligibleAllies habilita "trade"
  const sheet = projectCharacterSheet({
    definition: modified.match.characterDefinitions.clovis,
    state: modified.match.characters.clovis,
    inventory: modified.match.inventories.clovis,
    itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
    activePlayerId: modified.match.activePlayerId,
    hasAllyInSameZone: allies.length > 0,
  });
  const tradeAction = sheet.actions.find((a) => a.action === "trade");
  assert.equal(tradeAction?.enabled, true);
  assert.equal(tradeAction?.disabledReason, null);
});

void test("getTradeEligibleAllies ignora aliados derrotados na mesma zona e desabilita troca sem aliados", () => {
  const initial = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "silas"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });

  const withDeadSilas: SoloMatchState = {
    ...initial,
    match: {
      ...initial.match,
      characters: {
        ...initial.match.characters,
        silas: { ...initial.match.characters.silas, health: 0 },
      },
    },
  };

  assert.deepEqual(getTradeEligibleAllies(withDeadSilas, "clovis"), []);

  const sheet = projectCharacterSheet({
    definition: withDeadSilas.match.characterDefinitions.clovis,
    state: withDeadSilas.match.characters.clovis,
    inventory: withDeadSilas.match.inventories.clovis,
    itemDefinitions: DEFAULT_ITEM_DEFINITIONS,
    activePlayerId: withDeadSilas.match.activePlayerId,
    hasAllyInSameZone: getTradeEligibleAllies(withDeadSilas, "clovis").length > 0,
  });
  const tradeAction = sheet.actions.find((a) => a.action === "trade");
  assert.equal(tradeAction?.enabled, false);
  assert.equal(tradeAction?.disabledReason, "Nenhum aliado na mesma zona para trocar.");
});

void test("dispatchSoloCommand trade transfere itens entre Clovis e Silas na mesma zona, consome 1 PA e conserva cartas", () => {
  const initial = createSoloMatch({
    scenarioId: 1,
    characterIds: ["clovis", "silas"],
    difficulty: "normal",
    seed: 2026,
    skipDifficultyInitialWave: true,
  });

  const clovisItem = initial.match.inventories.clovis.hands[0];
  const silasItem = initial.match.inventories.silas.hands[0];
  assert.ok(
    clovisItem !== undefined && silasItem !== undefined,
    "Clovis e Silas devem começar com ao menos 1 item nas mãos",
  );

  const apBefore = initial.match.characters.clovis.actionsRemaining;
  const res = dispatchSoloCommand(initial, {
    type: "trade",
    targetCharacterId: "silas",
    giveToTarget: [clovisItem.instanceId],
    giveToActor: [silasItem.instanceId],
  });

  assert.equal(res.ok, true, res.message);
  assert.equal(res.state.match.characters.clovis.actionsRemaining, apBefore - 1);
  assert.match(res.message, /Silas/);

  const clovisAll = [
    ...res.state.match.inventories.clovis.hands,
    ...res.state.match.inventories.clovis.backpack,
    ...(res.state.match.inventories.clovis.armor ? [res.state.match.inventories.clovis.armor] : []),
  ];
  const silasAll = [
    ...res.state.match.inventories.silas.hands,
    ...res.state.match.inventories.silas.backpack,
    ...(res.state.match.inventories.silas.armor ? [res.state.match.inventories.silas.armor] : []),
  ];

  assert.ok(clovisAll.some((i) => i.instanceId === silasItem.instanceId));
  assert.ok(silasAll.some((i) => i.instanceId === clovisItem.instanceId));

  const conservation = checkInventoryConservation(
    res.state.match.equipmentDeck,
    Object.values(res.state.match.inventories),
    res.state.match.conservation.expectedEquipmentCards,
  );
  assert.equal(conservation.valid, true);
});
