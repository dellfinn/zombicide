import test from "node:test";
import assert from "node:assert/strict";
import { createGraph } from "../graph.ts";
import { findShortestPath, getDistance } from "../pathfinding.ts";
import { createComplexMapInput, createWeightedMapInput } from "../fixtures/complex-map.ts";

void test("encontra caminho mínimo via BFS com ciclos e desempate determinístico pelo menor ID", () => {
  const graph = createGraph(createComplexMapInput());
  const snapshotBefore = JSON.stringify(graph);

  // De A até E existem duas rotas equivalentes: A->B->E e A->D->E.
  // O desempate determinístico deve escolher A->B->E ('B' < 'D').
  const toE = findShortestPath(graph, "A", "E");
  assert.equal(toE.reachable, true);
  assert.deepEqual(toE.path, ["A", "B", "E"]);
  assert.equal(toE.distance, 2);
  assert.equal(toE.totalCost, 2);
  assert.equal(getDistance(graph, "A", "E"), 2);

  // Mesma zona tem distância 0
  const same = findShortestPath(graph, "A", "A");
  assert.equal(same.reachable, true);
  assert.deepEqual(same.path, ["A"]);
  assert.equal(same.distance, 0);
  assert.equal(getDistance(graph, "A", "A"), 0);

  // Consulta pura não altera o grafo
  assert.equal(JSON.stringify(graph), snapshotBefore);
});

void test("respeita portas fechadas, zonas isoladas e restrições configuráveis", () => {
  const graph = createGraph(createComplexMapInput());

  // C -> F tem porta fechada; caminho livre precisa dar a volta: C -> B -> E -> F
  const aroundDoor = findShortestPath(graph, "C", "F");
  assert.equal(aroundDoor.reachable, true);
  assert.deepEqual(aroundDoor.path, ["C", "B", "E", "F"]);
  assert.equal(aroundDoor.distance, 3);

  // Permitindo portas fechadas, vai direto C -> F
  const throughDoor = findShortestPath(graph, "C", "F", { allowClosedDoors: true });
  assert.equal(throughDoor.reachable, true);
  assert.deepEqual(throughDoor.path, ["C", "F"]);
  assert.equal(throughDoor.distance, 1);

  // Zona isolada G é inacessível
  const toIsolated = findShortestPath(graph, "A", "G");
  assert.equal(toIsolated.reachable, false);
  assert.deepEqual(toIsolated.path, []);
  assert.equal(getDistance(graph, "A", "G"), null);

  // Zona inexistente é inacessível
  assert.equal(getDistance(graph, "A", "UNKNOWN"), null);

  // Bloqueando B e D, A não alcança E
  const blocked = findShortestPath(graph, "A", "E", { blockedZoneIds: ["B", "D"] });
  assert.equal(blocked.reachable, false);

  // Respeita limite de custo máximo
  const capped = findShortestPath(graph, "A", "F", { maxCost: 2 });
  assert.equal(capped.reachable, false);
});

void test("usa Dijkstra automaticamente quando conexões possuem custos diferentes", () => {
  const weighted = createGraph(createWeightedMapInput());

  // A -> B (1) -> F (5) = custo 6 (2 passos)
  // A -> D (2) -> E (1) -> F (1) = custo 4 (3 passos)
  // Dijkstra deve escolher a rota de menor custo total (4).
  const result = findShortestPath(weighted, "A", "F");
  assert.equal(result.reachable, true);
  assert.deepEqual(result.path, ["A", "D", "E", "F"]);
  assert.equal(result.distance, 3);
  assert.equal(result.totalCost, 4);

  // Forçando BFS ignora pesos e escolhe menor número de saltos (A -> B -> F)
  const bfsResult = findShortestPath(weighted, "A", "F", { algorithm: "bfs" });
  assert.equal(bfsResult.reachable, true);
  assert.deepEqual(bfsResult.path, ["A", "B", "F"]);
  assert.equal(bfsResult.distance, 2);
  assert.equal(bfsResult.totalCost, 6);
});
