/* oxlint-disable max-lines -- Suíte de testes de aceitação C06 de navegação */
import test from "node:test";
import assert from "node:assert/strict";
import {
  createGraph,
  createNavigationState,
  deserializeGraph,
  evaluateLineOfSight,
  findShortestPath,
  getAccessibleZones,
  getConnection,
  getDistance,
  getDoor,
  getNeighbors,
  hasLineOfSight,
  moveEntity,
  NAVIGATION_ERROR_CODES,
  NavigationError,
  openDoor,
  serializeGraph,
  validateGraph,
} from "../index.ts";
import { createBlockedMapInput } from "../fixtures/blocked-map.ts";
import { createComplexMapInput, createWeightedMapInput } from "../fixtures/complex-map.ts";

/**
 * Teste de aceite executável do PR 1 · C06 · Navegação isolada (docs/MASTER_PROMPT.md).
 *
 * Fixture explícita:
 *   A --(livre, custo 2)--> B --(portão fechado, custo de passagem 1, abertura 1)--> C
 *   A --(parede)--> C
 */
function createC06AcceptanceFixture() {
  return {
    zones: [
      { id: "A", tileId: "tile-1", category: "street" as const },
      { id: "B", tileId: "tile-1", category: "street" as const },
      { id: "C", tileId: "tile-2", category: "building" as const },
    ],
    doors: [{ id: "door-bc", state: "closed" as const, zones: ["B", "C"] as const }],
    connections: [
      {
        id: "conn-ab",
        from: "A",
        to: "B",
        kind: "open" as const,
        passage: "open" as const,
        visibility: "clear" as const,
        bidirectional: true,
        direction: "east" as const,
        cost: 2,
      },
      {
        id: "conn-bc",
        from: "B",
        to: "C",
        kind: "door" as const,
        passage: "blocked" as const,
        visibility: "blocked" as const,
        bidirectional: true,
        doorId: "door-bc",
        direction: "east" as const,
        cost: 1,
      },
      {
        id: "conn-ac",
        from: "A",
        to: "C",
        kind: "wall" as const,
        passage: "blocked" as const,
        visibility: "blocked" as const,
        bidirectional: true,
        direction: "south" as const,
        cost: 1,
      },
    ],
  };
}

void test("aceite C06 (1): detecta ID repetido, conexão órfã, porta órfã, destino inexistente e entidade ausente", () => {
  // ID repetido de zona
  const dupZone = validateGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "A", tileId: "t1", category: "building" },
    ],
    connections: [],
  });
  assert.equal(dupZone.valid, false);
  assert.ok(dupZone.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.DUPLICATE_ID));

  // Conexão órfã (referencia zona inexistente)
  const orphanConnection = validateGraph({
    zones: [{ id: "A", tileId: "t1", category: "street" }],
    connections: [
      {
        id: "conn-orphan",
        from: "A",
        to: "Z",
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
    ],
  });
  assert.equal(orphanConnection.valid, false);
  assert.ok(orphanConnection.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INVALID_ZONE));

  // Porta órfã (declarada sem conexão vinculada)
  const orphanDoor = validateGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "building" },
    ],
    doors: [{ id: "door-orphan", state: "closed", zones: ["A", "B"] }],
    connections: [],
  });
  assert.equal(orphanDoor.valid, false);
  assert.ok(orphanDoor.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH));

  // ID repetido de entidade
  const graph = createGraph(createC06AcceptanceFixture());
  assert.throws(
    () =>
      createNavigationState({
        graph,
        activePlayerId: "p1",
        entities: [
          { id: "hero", zoneId: "A", actionsRemaining: 6, controllerId: "p1" },
          { id: "hero", zoneId: "B", actionsRemaining: 6, controllerId: "p1" },
        ],
      }),
    (err: unknown) =>
      err instanceof NavigationError && err.code === NAVIGATION_ERROR_CODES.DUPLICATE_ID,
  );

  const state = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "A", actionsRemaining: 6, controllerId: "p1" }],
  });

  // Destino inexistente
  const missingDest = moveEntity(state, {
    entityId: "hero",
    targetZoneId: "NOPE",
    playerId: "p1",
  });
  assert.equal(missingDest.ok, false);
  assert.equal(missingDest.errorCode, NAVIGATION_ERROR_CODES.INVALID_ZONE);
  assert.equal(missingDest.costApplied, 0);
  assert.deepEqual(missingDest.state, state);

  // Entidade ausente
  const missingEntity = moveEntity(state, {
    entityId: "ghost",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(missingEntity.ok, false);
  assert.equal(missingEntity.errorCode, NAVIGATION_ERROR_CODES.INVALID_ENTITY);
  assert.equal(missingEntity.costApplied, 0);
  assert.deepEqual(missingEntity.state, state);
});

void test("aceite C06 (2-5): move A->B cobrando custo explícito, recusa B->C fechado sem efeitos colaterais, abre B-C nos dois sentidos sem recobrança e mantém A-C bloqueada", () => {
  const input = createC06AcceptanceFixture();
  const inputSnapshot = JSON.stringify(input);

  const graph = createGraph(input);
  const initialState = createNavigationState({
    graph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "A", actionsRemaining: 6, controllerId: "p1" }],
  });
  const initialStateSnapshot = JSON.stringify(initialState);

  // Simula revisão controlada pelo motor principal e fonte de sorteio externa
  let engineRevision = 10;
  let rngCalls = 0;
  const externalRng = () => {
    rngCalls++;
    return 0.5;
  };

  // (2) Mover A -> B cobrando exatamente o custo configurado (2) e preservando entrada original
  const moveAB = moveEntity(initialState, {
    entityId: "hero",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(moveAB.ok, true);
  assert.equal(moveAB.costApplied, 2);
  assert.equal(moveAB.state.entities["hero"].zoneId, "B");
  assert.equal(moveAB.state.entities["hero"].actionsRemaining, 4);
  assert.equal(JSON.stringify(input), inputSnapshot);
  assert.equal(JSON.stringify(initialState), initialStateSnapshot);
  if (moveAB.ok) engineRevision++;
  assert.equal(engineRevision, 11);
  assert.equal(rngCalls, 0);

  // (3) Recusar B -> C com portão fechado sem alterar posição, saldo, porta, revisão ou sorteios
  const beforeBlockedSnapshot = JSON.stringify(moveAB.state);
  const moveBCBlocked = moveEntity(moveAB.state, {
    entityId: "hero",
    targetZoneId: "C",
    playerId: "p1",
  });
  if (moveBCBlocked.ok) {
    engineRevision++;
    externalRng();
  }
  assert.equal(moveBCBlocked.ok, false);
  assert.equal(moveBCBlocked.errorCode, NAVIGATION_ERROR_CODES.DOOR_CLOSED);
  assert.equal(moveBCBlocked.costApplied, 0);
  assert.equal(moveBCBlocked.state.entities["hero"].zoneId, "B");
  assert.equal(moveBCBlocked.state.entities["hero"].actionsRemaining, 4);
  assert.equal(getDoor(moveBCBlocked.state.graph, "door-bc")?.state, "closed");
  assert.equal(JSON.stringify(moveBCBlocked.state), beforeBlockedSnapshot);
  assert.equal(engineRevision, 11);
  assert.equal(rngCalls, 0);

  // (4) Abrir B-C, consultar passagem nos dois sentidos e repetir abertura sem cobrança indevida
  const openBC = openDoor(
    moveAB.state,
    {
      entityId: "hero",
      doorId: "door-bc",
      playerId: "p1",
    },
    { defaultCost: 1 },
  );
  assert.equal(openBC.ok, true);
  assert.equal(openBC.costApplied, 1);
  assert.equal(openBC.state.entities["hero"].actionsRemaining, 3);
  assert.equal(getDoor(openBC.state.graph, "door-bc")?.state, "open");

  const connBC = getConnection(openBC.state.graph, "B", "C");
  const connCB = getConnection(openBC.state.graph, "C", "B");
  assert.ok(connBC && connCB);
  assert.equal(connBC.id, connCB.id);
  assert.equal(connBC.passage, "open");
  assert.equal(connCB.passage, "open");
  assert.equal(connBC.visibility, "clear");
  assert.equal(connCB.visibility, "clear");
  assert.deepEqual(getAccessibleZones(openBC.state.graph, "B"), ["A", "C"]);
  assert.deepEqual(getAccessibleZones(openBC.state.graph, "C"), ["B"]);

  // Repetir abertura sem cobrança indevida
  const reopenBC = openDoor(openBC.state, {
    entityId: "hero",
    doorId: "door-bc",
    playerId: "p1",
  });
  assert.equal(reopenBC.ok, false);
  assert.equal(reopenBC.errorCode, NAVIGATION_ERROR_CODES.DOOR_ALREADY_OPEN);
  assert.equal(reopenBC.costApplied, 0);
  assert.equal(reopenBC.state.entities["hero"].actionsRemaining, 3);

  // Passagem nos dois sentidos B -> C e C -> B
  const moveBC = moveEntity(openBC.state, {
    entityId: "hero",
    targetZoneId: "C",
    playerId: "p1",
  });
  assert.equal(moveBC.ok, true);
  assert.equal(moveBC.costApplied, 1);
  assert.equal(moveBC.state.entities["hero"].zoneId, "C");
  assert.equal(moveBC.state.entities["hero"].actionsRemaining, 2);

  const moveCB = moveEntity(moveBC.state, {
    entityId: "hero",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(moveCB.ok, true);
  assert.equal(moveCB.costApplied, 1);
  assert.equal(moveCB.state.entities["hero"].zoneId, "B");
  assert.equal(moveCB.state.entities["hero"].actionsRemaining, 1);

  // (5) Confirmar que A-C continua bloqueada para movimento e visão direta
  const wallAC = getConnection(moveBC.state.graph, "A", "C");
  const wallCA = getConnection(moveBC.state.graph, "C", "A");
  assert.ok(wallAC && wallCA);
  assert.equal(wallAC.passage, "blocked");
  assert.equal(wallAC.visibility, "blocked");
  assert.equal(wallCA.passage, "blocked");
  assert.equal(wallCA.visibility, "blocked");
  assert.equal(hasLineOfSight(moveBC.state.graph, "A", "C", { maxRange: 1 }), false);
  assert.equal(hasLineOfSight(moveBC.state.graph, "C", "A", { maxRange: 1 }), false);

  const attemptWallCA = moveEntity(moveBC.state, {
    entityId: "hero",
    targetZoneId: "A",
    playerId: "p1",
  });
  assert.equal(attemptWallCA.ok, false);
  assert.equal(attemptWallCA.errorCode, NAVIGATION_ERROR_CODES.PATH_BLOCKED);
  assert.equal(attemptWallCA.costApplied, 0);
});

void test("aceite C06 (6-7): cobre custo insuficiente, percurso alternativo, ciclo, empate, destino isolado, distância vs visibilidade e serialização", () => {
  // Custo insuficiente (custo A->B = 2, saldo = 1)
  const simpleGraph = createGraph(createC06AcceptanceFixture());
  const lowActionsState = createNavigationState({
    graph: simpleGraph,
    activePlayerId: "p1",
    entities: [{ id: "hero", zoneId: "A", actionsRemaining: 1, controllerId: "p1" }],
  });
  const insufficient = moveEntity(lowActionsState, {
    entityId: "hero",
    targetZoneId: "B",
    playerId: "p1",
  });
  assert.equal(insufficient.ok, false);
  assert.equal(insufficient.errorCode, NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS);
  assert.equal(insufficient.costApplied, 0);
  assert.deepEqual(insufficient.state, lowActionsState);

  // Percurso alternativo, ciclo, empate e destino isolado
  const complexGraph = createGraph(createComplexMapInput());
  // Empate A->B->E vs A->D->E dentro de ciclo A-B-E-D-A escolhe menor ID ('B' < 'D')
  const tie = findShortestPath(complexGraph, "A", "E");
  assert.equal(tie.reachable, true);
  assert.deepEqual(tie.path, ["A", "B", "E"]);
  assert.equal(tie.distance, 2);

  // Percurso alternativo contornando porta fechada C-F
  const detour = findShortestPath(complexGraph, "C", "F");
  assert.equal(detour.reachable, true);
  assert.deepEqual(detour.path, ["C", "B", "E", "F"]);
  assert.equal(detour.distance, 3);

  // Destino isolado G
  assert.equal(findShortestPath(complexGraph, "A", "G").reachable, false);
  assert.equal(getDistance(complexGraph, "A", "G"), null);

  // Distâncias e visibilidade como consultas distintas:
  // Grade E-F: visível (true), mas sem caminho transitável (null)
  const blockedGraph = createGraph(createBlockedMapInput());
  assert.equal(getDistance(blockedGraph, "E", "F"), null);
  assert.equal(hasLineOfSight(blockedGraph, "E", "F"), true);

  // Escada B-F: transitável (distância 1), mas sem linha de visão direta (false em alcance 1)
  const weightedGraph = createGraph(createWeightedMapInput());
  assert.equal(getDistance(weightedGraph, "B", "F", { algorithm: "bfs" }), 1);
  assert.equal(evaluateLineOfSight(weightedGraph, "B", "F", { maxRange: 1 }).visible, false);

  // (7) Serializar e restaurar o grafo sem mudar resultados
  const restored = deserializeGraph(serializeGraph(complexGraph));
  assert.deepEqual(restored, complexGraph);
  assert.deepEqual(getNeighbors(restored, "A"), getNeighbors(complexGraph, "A"));
  assert.deepEqual(getAccessibleZones(restored, "C"), getAccessibleZones(complexGraph, "C"));
  assert.deepEqual(findShortestPath(restored, "C", "F"), findShortestPath(complexGraph, "C", "F"));
  assert.equal(
    hasLineOfSight(restored, "A", "C", { requireStraightDirection: true }),
    hasLineOfSight(complexGraph, "A", "C", { requireStraightDirection: true }),
  );
});
