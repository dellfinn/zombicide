import { createGraph } from "../navigation/index.ts";
import type { MissionDefinition } from "./types.ts";

/**
 * Cenário experimental 1 (C11): Acender o farol central e levar o grupo à saída.
 */
export function createScenario1BeaconExit(): MissionDefinition {
  const graph = createGraph({
    zones: [
      { id: "start", tileId: "t1", category: "street" },
      { id: "plaza", tileId: "t1", category: "street" },
      { id: "exit", tileId: "t2", category: "exit" },
    ],
    connections: [
      {
        id: "c1",
        from: "start",
        to: "plaza",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c2",
        from: "plaza",
        to: "exit",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  return {
    id: "scenario-1-beacon-exit",
    level: 1,
    name: "Nível 1 · Farol da Vila",
    description: "Acender o farol central na praça e levar todo o grupo vivo até a saída.",
    experimental: true,
    graph,
    startZoneId: "start",
    initialLitZones: ["start"],
    initialResources: { walker: 12, runner: 4 },
    objective: {
      kind: "beacon_and_exit",
      beaconZoneId: "plaza",
      exitZoneId: "exit",
    },
  };
}

/**
 * Cenário experimental 2 (C13): Escoltar a carroça entre dois pontos iluminados.
 */
export function createScenario2CartEscort(): MissionDefinition {
  const graph = createGraph({
    zones: [
      { id: "west-gate", tileId: "t1", category: "street" },
      { id: "bridge", tileId: "t1", category: "street" },
      { id: "east-haven", tileId: "t2", category: "exit" },
    ],
    connections: [
      {
        id: "c1",
        from: "west-gate",
        to: "bridge",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c2",
        from: "bridge",
        to: "east-haven",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  return {
    id: "scenario-2-cart-escort",
    level: 2,
    name: "Nível 2 · Escolta da Carroça",
    description: "Escoltar a carroça do portão oeste iluminado até o refúgio leste iluminado.",
    experimental: true,
    graph,
    startZoneId: "west-gate",
    initialLitZones: ["west-gate", "east-haven"],
    initialResources: { walker: 16, runner: 6, fatty: 4 },
    objective: {
      kind: "escort_cart",
      originZoneId: "west-gate",
      destinationZoneId: "east-haven",
    },
  };
}

/**
 * Cenário experimental 3 (C13): Manter dois faróis ativos simultaneamente por uma rodada.
 */
export function createScenario3HoldTwoBeacons(): MissionDefinition {
  const graph = createGraph({
    zones: [
      { id: "camp", tileId: "t1", category: "street" },
      { id: "north-tower", tileId: "t1", category: "building" },
      { id: "south-tower", tileId: "t2", category: "building" },
    ],
    connections: [
      {
        id: "c1",
        from: "camp",
        to: "north-tower",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
      {
        id: "c2",
        from: "camp",
        to: "south-tower",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
      },
    ],
  });

  return {
    id: "scenario-3-hold-beacons",
    level: 3,
    name: "Nível 3 · Vigília Dupla",
    description: "Acender e manter os dois faróis ativos simultaneamente por uma rodada completa.",
    experimental: true,
    graph,
    startZoneId: "camp",
    initialLitZones: ["camp"],
    initialResources: { walker: 20, runner: 8, fatty: 6 },
    objective: {
      kind: "hold_beacons",
      beaconZoneIds: ["north-tower", "south-tower"],
      requiredRounds: 1,
    },
  };
}
