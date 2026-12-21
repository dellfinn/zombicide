import test from "node:test";
import assert from "node:assert/strict";
import { createGraph, getDoor } from "../graph.ts";
import { getConnection } from "../connections.ts";
import { createNavigationState, moveEntity } from "../movement.ts";
import { canOpenDoor, openDoor } from "../doors.ts";
import { NAVIGATION_ERROR_CODES } from "../errors.ts";
import { createSimpleMapInput } from "../fixtures/simple-map.ts";
import { createBlockedMapInput } from "../fixtures/blocked-map.ts";

void test("fluxo C06: move A->B, bloqueia B->C fechado, abre portão B-C nos dois sentidos e mantém parede A-C bloqueada", () => {
  const graph = createGraph(createSimpleMapInput());
  const s0 = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "A", actionsRemaining: 5, controllerId: "p1" }],
  });

  // 1. Move A -> B pela passagem livre
  const r1 = moveEntity(s0, {
    entityId: "hero",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.state.entities["hero"].zoneId, "B");
  assert.equal(r1.state.entities["hero"].actionsRemaining, 4);

  // 2. Tenta avançar B -> C com o portão fechado
  const blocked = moveEntity(r1.state, {
    entityId: "hero",
    targetZoneId: "C",
    playerId: "p1",
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.errorCode, NAVIGATION_ERROR_CODES.DOOR_CLOSED);
  assert.equal(blocked.state.entities["hero"].zoneId, "B");
  assert.equal(blocked.state.entities["hero"].actionsRemaining, 4);

  // 3. Abre portão B-C
  const openCmd = {
    commandId: "open-bc",
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  };
  assert.equal(canOpenDoor(r1.state, openCmd).valid, true);

  const opened = openDoor(r1.state, openCmd);
  assert.equal(opened.ok, true);
  assert.equal(opened.costApplied, 1);
  assert.equal(opened.state.entities["hero"].actionsRemaining, 3);
  assert.equal(getDoor(opened.state.graph, "door-bc")?.state, "open");
  assert.equal(getConnection(opened.state.graph, "B", "C")?.passage, "open");
  assert.equal(getConnection(opened.state.graph, "C", "B")?.passage, "open");
  assert.equal(getConnection(opened.state.graph, "B", "C")?.visibility, "clear");
  assert.equal(getConnection(opened.state.graph, "C", "B")?.visibility, "clear");

  // Eventos emitidos: DOOR_OPENED e CONNECTION_CHANGED
  assert.equal(
    opened.events.some((e) => e.type === "DOOR_OPENED"),
    true,
  );
  assert.equal(
    opened.events.some((e) => e.type === "CONNECTION_CHANGED"),
    true,
  );

  // Estado anterior imutável
  assert.equal(getDoor(r1.state.graph, "door-bc")?.state, "closed");

  // 4. Passagem nos dois sentidos: B -> C e C -> B
  const toC = moveEntity(opened.state, {
    entityId: "hero",
    targetZoneId: "C",
    playerId: "p1",
  });
  assert.equal(toC.ok, true);
  assert.equal(toC.state.entities["hero"].zoneId, "C");

  // Parede A-C continua bloqueada (a partir de C tentando ir para A)
  const wallCA = moveEntity(toC.state, {
    entityId: "hero",
    targetZoneId: "A",
    playerId: "p1",
  });
  assert.equal(wallCA.ok, false);
  assert.equal(wallCA.errorCode, NAVIGATION_ERROR_CODES.PATH_BLOCKED);

  const backToB = moveEntity(toC.state, {
    entityId: "hero",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(backToB.ok, true);
  assert.equal(backToB.state.entities["hero"].zoneId, "B");
});

void test("recusa abrir porta distante, inexistente, já aberta, sem saldo ou trancada sem política permissiva", () => {
  const simpleGraph = createGraph(createSimpleMapInput());
  const stateAtA = createNavigationState({
    graph: simpleGraph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "A", actionsRemaining: 3, controllerId: "p1" }],
  });

  // Distante da porta (entidade em A, porta entre B e C)
  const tooFar = openDoor(stateAtA, {
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  });
  assert.equal(tooFar.ok, false);
  assert.equal(tooFar.errorCode, NAVIGATION_ERROR_CODES.NOT_ADJACENT);
  assert.deepEqual(tooFar.state, stateAtA);

  // Porta inexistente
  const missing = openDoor(stateAtA, {
    entityId: "hero",
    doorId: "door-missing",
    playerId: "p1",
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.errorCode, NAVIGATION_ERROR_CODES.INVALID_DOOR);

  // Saldo insuficiente para abrir porta adjacente
  const stateAtBNoActions = createNavigationState({
    graph: simpleGraph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "B", actionsRemaining: 0, controllerId: "p1" }],
  });
  const noActions = openDoor(stateAtBNoActions, {
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  });
  assert.equal(noActions.ok, false);
  assert.equal(noActions.errorCode, NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS);
  assert.equal(noActions.costApplied, 0);
  assert.deepEqual(noActions.state, stateAtBNoActions);

  // Porta trancada no blocked-map
  const blockedGraph = createGraph(createBlockedMapInput());
  const stateAtB = createNavigationState({
    graph: blockedGraph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "B", actionsRemaining: 3, controllerId: "p1" }],
  });

  const locked = openDoor(stateAtB, {
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.errorCode, NAVIGATION_ERROR_CODES.DOOR_LOCKED);
  assert.deepEqual(locked.state, stateAtB);

  // Política customizada permite abrir porta trancada com custo 2
  const unlockedWithPolicy = openDoor(
    stateAtB,
    {
      entityId: "hero",
      doorId: "door-bc",
      playerId: "p1",
    },
    {
      policy: () => ({ allowed: true, cost: 2, visibilityOnOpen: "clear" }),
    },
  );
  assert.equal(unlockedWithPolicy.ok, true);
  assert.equal(unlockedWithPolicy.costApplied, 2);
  assert.equal(unlockedWithPolicy.state.entities["hero"].actionsRemaining, 1);
  assert.equal(getDoor(unlockedWithPolicy.state.graph, "door-bc")?.state, "open");

  // Tentar abrir novamente a mesma porta já aberta falha sem cobrança
  const reopen = openDoor(unlockedWithPolicy.state, {
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  });
  assert.equal(reopen.ok, false);
  assert.equal(reopen.errorCode, NAVIGATION_ERROR_CODES.DOOR_ALREADY_OPEN);
  assert.equal(reopen.costApplied, 0);
  assert.equal(reopen.state.entities["hero"].actionsRemaining, 1);
});
