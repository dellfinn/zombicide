import test from "node:test";
import assert from "node:assert/strict";
import {
  createGraph,
  validateGraph,
  getZone,
  getZonesByTile,
  serializeGraph,
  deserializeGraph,
} from "../graph.ts";
import { getNeighbors, getAccessibleZones, getConnection } from "../connections.ts";
import { NAVIGATION_ERROR_CODES, NavigationError } from "../errors.ts";
import { createSimpleMapInput } from "../fixtures/simple-map.ts";
import { createBlockedMapInput } from "../fixtures/blocked-map.ts";

void test("cria grafo em memória com múltiplas zonas na mesma peça e consulta vizinhos determinísticos", () => {
  const graph = createGraph(createSimpleMapInput());

  assert.equal(getZone(graph, "A")?.tileId, "tile-1");
  assert.equal(getZone(graph, "B")?.tileId, "tile-1");
  assert.equal(getZone(graph, "Z"), undefined);

  const tile1Zones = getZonesByTile(graph, "tile-1").map((z) => z.id);
  assert.deepEqual(tile1Zones, ["A", "B"]);

  const neighborsOfA = getNeighbors(graph, "A").map((n) => n.zone.id);
  assert.deepEqual(neighborsOfA, ["B", "C"]);

  const neighborsOfB = getNeighbors(graph, "B").map((n) => n.zone.id);
  assert.deepEqual(neighborsOfB, ["A", "C"]);

  // B é acessível a partir de A; C está bloqueada por parede a partir de A
  assert.deepEqual(getAccessibleZones(graph, "A"), ["B"]);
  // A partir de B, A é acessível e C está bloqueada por portão fechado
  assert.deepEqual(getAccessibleZones(graph, "B"), ["A"]);
  // Incluindo portas fechadas, C aparece como destino potencial
  assert.deepEqual(getAccessibleZones(graph, "B", { includeClosedDoors: true }), ["A", "C"]);
});

void test("suporta conexões bidirecionais e separação entre passagem e visibilidade", () => {
  const graph = createGraph(createBlockedMapInput());

  // Grade entre E e F: passagem bloqueada, visibilidade livre
  const ef = getConnection(graph, "E", "F");
  const fe = getConnection(graph, "F", "E");
  assert.ok(ef);
  assert.equal(ef.id, fe?.id);
  assert.equal(ef.passage, "blocked");
  assert.equal(ef.visibility, "clear");

  // Zona isolada D existe mas não tem vizinhos nem destinos acessíveis
  assert.ok(getZone(graph, "D"));
  assert.deepEqual(getNeighbors(graph, "D"), []);
  assert.deepEqual(getAccessibleZones(graph, "D"), []);
});

void test("rejeita conexões com zonas inexistentes, auto-conexão e IDs duplicados", () => {
  const missingTarget = validateGraph({
    zones: [{ id: "A", tileId: "t1", category: "street" }],
    connections: [
      {
        id: "c1",
        from: "A",
        to: "Z",
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
    ],
  });
  assert.equal(missingTarget.valid, false);
  assert.ok(missingTarget.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INVALID_ZONE));

  assert.throws(
    () =>
      createGraph({
        zones: [
          { id: "A", tileId: "t1", category: "street" },
          { id: "A", tileId: "t1", category: "building" },
        ],
        connections: [],
      }),
    (err: unknown) =>
      err instanceof NavigationError && err.code === NAVIGATION_ERROR_CODES.DUPLICATE_ID,
  );

  const selfLoop = validateGraph({
    zones: [{ id: "A", tileId: "t1", category: "street" }],
    connections: [
      {
        id: "c-self",
        from: "A",
        to: "A",
        kind: "open",
        passage: "open",
        visibility: "clear",
      },
    ],
  });
  assert.equal(selfLoop.valid, false);
  assert.ok(selfLoop.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INVALID_CONNECTION));
});

void test("rejeita inconsistências entre portas e conexões", () => {
  // Conexão referencia porta inexistente
  const missingDoor = validateGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "building" },
    ],
    connections: [
      {
        id: "c1",
        from: "A",
        to: "B",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "ghost-door",
      },
    ],
  });
  assert.equal(missingDoor.valid, false);
  assert.ok(missingDoor.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INVALID_DOOR));

  // Porta aberta ligada a conexão bloqueada (inconsistência de estado)
  const mismatchedDoorState = validateGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "building" },
    ],
    doors: [{ id: "d1", state: "open", zones: ["A", "B"] }],
    connections: [
      {
        id: "c1",
        from: "A",
        to: "B",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        doorId: "d1",
      },
    ],
  });
  assert.equal(mismatchedDoorState.valid, false);
  assert.ok(
    mismatchedDoorState.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH),
  );

  // Conexões duplicadas entre o mesmo par de zonas
  const duplicateEdge = validateGraph({
    zones: [
      { id: "A", tileId: "t1", category: "street" },
      { id: "B", tileId: "t1", category: "street" },
    ],
    connections: [
      { id: "c1", from: "A", to: "B", kind: "open", passage: "open", visibility: "clear" },
      { id: "c2", from: "B", to: "A", kind: "open", passage: "open", visibility: "clear" },
    ],
  });
  assert.equal(duplicateEdge.valid, false);
  assert.ok(duplicateEdge.issues.some((i) => i.code === NAVIGATION_ERROR_CODES.INCONSISTENT_GRAPH));
});

void test("serializa e desserializa o grafo preservando integridade e determinismo", () => {
  const original = createGraph(createSimpleMapInput());
  const json = serializeGraph(original);
  const restored = deserializeGraph(json);

  assert.deepEqual(restored, original);
  assert.deepEqual(
    getNeighbors(restored, "A").map((n) => n.zone.id),
    ["B", "C"],
  );

  assert.throws(
    () =>
      deserializeGraph(
        '{"zones":{},"connections":{"bad":{"id":"bad","from":"X","to":"Y","kind":"open","passage":"open","visibility":"clear","bidirectional":true,"cost":1}},"doors":{}}',
      ),
    NavigationError,
  );
});
