/* oxlint-disable max-lines-per-function -- Fixtures de mapas complexos para testes de navegação */
import type { GraphInput } from "../types.ts";

/**
 * Mapa em grade com ciclos, rotas equivalentes, custos variados e porta fechada:
 *
 *   A ---- B ---- C
 *   |      |      |
 *   D ---- E ---- F
 *
 *   G (zona isolada)
 */
export function createComplexMapInput(): GraphInput {
  return {
    zones: [
      { id: "A", tileId: "tile-1", category: "street" },
      { id: "B", tileId: "tile-1", category: "street" },
      { id: "C", tileId: "tile-2", category: "street" },
      { id: "D", tileId: "tile-1", category: "building" },
      { id: "E", tileId: "tile-2", category: "building" },
      { id: "F", tileId: "tile-2", category: "exit" },
      { id: "G", tileId: "tile-3", category: "vault" },
    ],
    doors: [{ id: "door-cf", state: "closed", zones: ["C", "F"] }],
    connections: [
      {
        id: "conn-ab",
        from: "A",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
        cost: 1,
      },
      {
        id: "conn-bc",
        from: "B",
        to: "C",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
        cost: 1,
      },
      {
        id: "conn-ad",
        from: "A",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
        cost: 1,
      },
      {
        id: "conn-be",
        from: "B",
        to: "E",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
        cost: 1,
      },
      {
        id: "conn-de",
        from: "D",
        to: "E",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
        cost: 1,
      },
      {
        id: "conn-ef",
        from: "E",
        to: "F",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
        cost: 1,
      },
      {
        id: "conn-cf",
        from: "C",
        to: "F",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId: "door-cf",
        direction: "south",
        cost: 1,
      },
    ],
  };
}

/**
 * Variante com custos desiguais para testar Dijkstra:
 *   A --(1)--> B --(5)--> F
 *   A --(2)--> D --(1)--> E --(1)--> F  (custo total 4 < 6)
 */
export function createWeightedMapInput(): GraphInput {
  return {
    zones: [
      { id: "A", tileId: "tile-1", category: "street" },
      { id: "B", tileId: "tile-1", category: "street" },
      { id: "D", tileId: "tile-1", category: "corridor" },
      { id: "E", tileId: "tile-2", category: "corridor" },
      { id: "F", tileId: "tile-2", category: "exit" },
    ],
    connections: [
      {
        id: "conn-ab",
        from: "A",
        to: "B",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        cost: 1,
      },
      {
        id: "conn-bf",
        from: "B",
        to: "F",
        kind: "stairs",
        passage: "open",
        visibility: "blocked",
        bidirectional: true,
        cost: 5,
      },
      {
        id: "conn-ad",
        from: "A",
        to: "D",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        cost: 2,
      },
      {
        id: "conn-de",
        from: "D",
        to: "E",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        cost: 1,
      },
      {
        id: "conn-ef",
        from: "E",
        to: "F",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        cost: 1,
      },
    ],
  };
}
