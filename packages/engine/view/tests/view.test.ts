import test from "node:test";
import assert from "node:assert/strict";
import { createCharacterState, type CharacterDefinition } from "../../characters/index.ts";
import { createInventory } from "../../inventory/index.ts";
import {
  createGraph,
  createNavigationState,
  NAVIGATION_ERROR_CODES,
} from "../../navigation/index.ts";
import { createSimpleMapInput } from "../../navigation/fixtures/simple-map.ts";
import { explainCommandRejection, projectBoardView, projectCharacterSheet } from "../index.ts";

const ANN: CharacterDefinition = {
  id: "ann",
  name: "Ann",
  maxHealth: 3,
  baseActionsPerTurn: 3,
  startingItemIds: ["sword"],
  skills: [
    {
      id: "bloodlust",
      name: "Ímpeto",
      description: "Avança e ataca em sequência",
      trigger: "before_attack",
      unlockAt: "blue",
      effect: { kind: "bonus_dice", value: 1 },
    },
  ],
};

const SILAS: CharacterDefinition = {
  id: "silas",
  name: "Silas",
  maxHealth: 3,
  baseActionsPerTurn: 3,
  startingItemIds: ["bow"],
  skills: [],
};

void test("Entrega D (C02): destaca destinos acessíveis, preserva seleção e informa contagem em zona aglomerada", () => {
  const graph = createGraph(createSimpleMapInput());
  const nav = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [
      { id: "ann", zoneId: "A", actionsRemaining: 3, controllerId: "p1" },
      { id: "silas", zoneId: "B", actionsRemaining: 3, controllerId: "p2" },
    ],
  });

  const vm = projectBoardView({
    navigation: nav,
    activeEntityId: "ann",
    selectedZoneId: "B",
    enemies: [
      { id: "w1", typeId: "walker", zoneId: "B", health: 1 },
      { id: "w2", typeId: "walker", zoneId: "B", health: 1 },
    ],
  });

  assert.deepEqual(vm.accessibleDestinationIds, ["B"]);
  assert.equal(vm.selectedZone?.zoneId, "B");
  assert.equal(vm.selectedZone?.totalMiniatures, 3);
  assert.equal(vm.selectedZone?.isCrowded, true);
  assert.equal(vm.selectedZone?.crowdBadge, "3 peças");
  assert.equal(vm.selectedZone?.doors[0]?.doorId, "door-bc");
  assert.equal(vm.totalMiniaturesOnBoard, 4);
});

void test("Entrega D (C03): alternar consulta entre dois personagens troca equipamentos/indicadores e explica recusas", () => {
  const defs = {
    sword: { id: "sword", name: "Espada Curta", category: "weapon" as const },
    bow: { id: "bow", name: "Arco Curto", category: "weapon" as const },
  };

  const annSheet = projectCharacterSheet({
    definition: ANN,
    state: createCharacterState(ANN, { controllerId: "p1", zoneId: "A", pressureLevel: 2 }),
    inventory: createInventory("ann", undefined, {
      hands: [{ instanceId: "sword#1", definitionId: "sword" }],
    }),
    itemDefinitions: defs,
    activePlayerId: "p1",
    hasAccessibleMoves: true,
    hasAdjacentClosedDoor: false,
  });

  const silasSheet = projectCharacterSheet({
    definition: SILAS,
    state: createCharacterState(SILAS, { controllerId: "p2", zoneId: "B", pressureLevel: 2 }),
    inventory: createInventory("silas", undefined, {
      hands: [{ instanceId: "bow#1", definitionId: "bow" }],
    }),
    itemDefinitions: defs,
    activePlayerId: "p1",
  });

  assert.equal(annSheet.name, "Ann");
  assert.equal(annSheet.hands[0]?.name, "Espada Curta");
  assert.equal(annSheet.pressureLevel, 2);
  assert.equal(annSheet.isActiveTurn, true);
  assert.equal(annSheet.actions.find((a) => a.action === "open_door")?.enabled, false);
  assert.notEqual(annSheet.actions.find((a) => a.action === "open_door")?.disabledReason, null);

  assert.equal(silasSheet.name, "Silas");
  assert.equal(silasSheet.hands[0]?.name, "Arco Curto");
  assert.equal(silasSheet.isActiveTurn, false);
  assert.equal(silasSheet.actions.find((a) => a.action === "move")?.enabled, false);

  assert.match(explainCommandRejection(NAVIGATION_ERROR_CODES.DOOR_CLOSED), /porta está fechada/i);
});
