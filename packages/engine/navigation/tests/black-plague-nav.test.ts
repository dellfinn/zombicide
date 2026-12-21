import test from "node:test";
import assert from "node:assert/strict";
import { createGraph, evaluateLineOfSight, hasLineOfSight, traceMultiZoneMove } from "../index.ts";
import { createComplexMapInput } from "../fixtures/complex-map.ts";

/**
 * Mapa linear/grade Black Plague para validar:
 * - Rua -> Rua ilimitado em linha reta (S1-S2-S3-S4)
 * - Rua <-> Prédio (S2 -> R1 -> R2 -> S5)
 * - Prédio -> Prédio (R1 -> R2 -> R3)
 * - Vault bloqueando completamente LoS (S3 -> V1 -> R4 e V2 via metadata.kind)
 */
function createBlackPlagueLoSBoard() {
  return createGraph({
    zones: [
      { id: "S1", tileId: "t1", category: "street" },
      { id: "S2", tileId: "t1", category: "street" },
      { id: "S3", tileId: "t2", category: "street" },
      { id: "S4", tileId: "t2", category: "street" },
      { id: "R1", tileId: "t1", category: "room" },
      { id: "R2", tileId: "t1", category: "room" },
      { id: "R3", tileId: "t1", category: "building" },
      { id: "S5", tileId: "t2", category: "street" },
      { id: "V1", tileId: "t3", category: "vault" },
      { id: "V2", tileId: "t3", category: "building", metadata: { kind: "vault" } },
      { id: "R4", tileId: "t3", category: "room" },
    ],
    doors: [{ id: "door-closed", state: "closed", zones: ["S4", "R4"] }],
    connections: [
      // Rua longa leste-oeste: S1 - S2 - S3 - S4
      {
        id: "c-s1-s2",
        from: "S1",
        to: "S2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
      {
        id: "c-s2-s3",
        from: "S2",
        to: "S3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
      {
        id: "c-s3-s4",
        from: "S3",
        to: "S4",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },

      // Coluna sul a partir de S2: S2(street) -> R1(room) -> R2(room) -> R3(building)
      {
        id: "c-s2-r1",
        from: "S2",
        to: "R1",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },
      {
        id: "c-r1-r2",
        from: "R1",
        to: "R2",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },
      {
        id: "c-r2-r3",
        from: "R2",
        to: "R3",
        kind: "open",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },

      // Atravessar prédio para outra rua: R1(room) -> S5(street) para oeste (S1 -> ... / R1 <-> S5)
      {
        id: "c-r1-s5",
        from: "R1",
        to: "S5",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
      {
        id: "c-s1-r1",
        from: "S1",
        to: "R1",
        kind: "wall",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        direction: "south",
      },

      // Vault V1 conectado a S3 (norte) e R4 (sul) com portas abertas
      {
        id: "c-s3-v1",
        from: "S3",
        to: "V1",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },
      {
        id: "c-v1-r4",
        from: "V1",
        to: "R4",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "south",
      },

      // Vault V2 (detectado via metadata.kind === 'vault') conectado a S4
      {
        id: "c-s4-v2",
        from: "S4",
        to: "V2",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "north",
      },

      // Porta fechada S4 <-> R4
      {
        id: "c-s4-r4",
        from: "S4",
        to: "R4",
        kind: "door",
        passage: "blocked",
        visibility: "blocked",
        bidirectional: true,
        doorId: "door-closed",
        direction: "south",
      },
    ],
  });
}

void test("regressão BP-01: requireStraightDirection tem default true (curva em L / diagonal é bloqueada por padrão)", () => {
  const complexGraph = createGraph(createComplexMapInput());

  // A -> B -> E faz curva (leste depois sul): bloqueado por padrão
  assert.equal(hasLineOfSight(complexGraph, "A", "E"), false);
  // A -> B -> C é linha reta ortogonal para leste: permitido por padrão
  assert.equal(hasLineOfSight(complexGraph, "A", "C"), true);
  // Ainda permite override explícito quando solicitado
  assert.equal(hasLineOfSight(complexGraph, "A", "E", { requireStraightDirection: false }), true);
});

void test("LoS Black Plague: rua -> rua tem alcance ilimitado em linha reta, parede e porta fechada bloqueiam", () => {
  const board = createBlackPlagueLoSBoard();

  // S1 -> S2 -> S3 -> S4 (distância 3 em linha reta na rua)
  const longStreet = evaluateLineOfSight(board, "S1", "S4");
  assert.equal(longStreet.visible, true);
  assert.equal(longStreet.distance, 3);
  assert.deepEqual(longStreet.path, ["S1", "S2", "S3", "S4"]);

  // Parede S1 <-> R1 bloqueia LoS
  assert.equal(hasLineOfSight(board, "S1", "R1"), false);
  // Porta fechada S4 <-> R4 bloqueia LoS
  assert.equal(hasLineOfSight(board, "S4", "R4"), false);
});

void test("LoS Black Plague: limite de 1 zona dentro de prédio (room↔room) e rua↔prédio (não atravessa prédio)", () => {
  const board = createBlackPlagueLoSBoard();

  // Dentro de prédio: 1 zona adjacente permitida, 2 zonas bloqueada
  assert.equal(hasLineOfSight(board, "R1", "R2"), true);
  assert.equal(hasLineOfSight(board, "R2", "R3"), true);
  assert.equal(hasLineOfSight(board, "R1", "R3"), false);
  assert.equal(hasLineOfSight(board, "R3", "R1"), false);

  // Rua <-> Prédio: 1ª sala visível, sala mais profunda bloqueada
  assert.equal(hasLineOfSight(board, "S2", "R1"), true);
  assert.equal(hasLineOfSight(board, "R1", "S2"), true);
  assert.equal(hasLineOfSight(board, "S2", "R2"), false);
  assert.equal(hasLineOfSight(board, "R2", "S2"), false);

  // Não enxerga através de um prédio para outra rua (S2 -> R1 -> S5 ou S5 -> R1 -> S2)
  const throughBuilding = createGraph({
    zones: [
      { id: "ST1", tileId: "t1", category: "street" },
      { id: "RM1", tileId: "t1", category: "room" },
      { id: "ST2", tileId: "t1", category: "street" },
    ],
    connections: [
      {
        id: "c1",
        from: "ST1",
        to: "RM1",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
      {
        id: "c2",
        from: "RM1",
        to: "ST2",
        kind: "door",
        passage: "open",
        visibility: "clear",
        bidirectional: true,
        direction: "east",
      },
    ],
  });
  assert.equal(hasLineOfSight(throughBuilding, "ST1", "RM1"), true);
  assert.equal(hasLineOfSight(throughBuilding, "RM1", "ST2"), true);
  assert.equal(hasLineOfSight(throughBuilding, "ST1", "ST2"), false);
  assert.equal(hasLineOfSight(throughBuilding, "ST2", "ST1"), false);
});

void test("LoS Black Plague: Vaults bloqueiam completamente LoS de entrada, saída e travessia (apenas range 0)", () => {
  const board = createBlackPlagueLoSBoard();

  // Fora -> Vault bloqueado (mesmo com porta aberta)
  assert.equal(hasLineOfSight(board, "S3", "V1"), false);
  assert.equal(hasLineOfSight(board, "R4", "V1"), false);
  // Vault -> Fora bloqueado
  assert.equal(hasLineOfSight(board, "V1", "S3"), false);
  assert.equal(hasLineOfSight(board, "V1", "R4"), false);
  // Através de Vault bloqueado
  assert.equal(hasLineOfSight(board, "S3", "R4"), false);
  // Vault identificado via metadata.kind === 'vault' também bloqueia
  assert.equal(hasLineOfSight(board, "S4", "V2"), false);
  assert.equal(hasLineOfSight(board, "V2", "S4"), false);

  // Dentro do próprio Vault (range 0) é válido
  const selfVault = evaluateLineOfSight(board, "V1", "V1");
  assert.equal(selfVault.visible, true);
  assert.equal(selfVault.distance, 0);
  assert.deepEqual(selfVault.path, ["V1"]);
});

void test("traceMultiZoneMove: percorre caminho livre e para imediatamente ao entrar em zona com zumbi", () => {
  const board = createBlackPlagueLoSBoard();

  // Caminho livre de 3 zonas (S1 -> S2 -> S3 -> S4)
  const freeRun = traceMultiZoneMove(board, "S1", ["S2", "S3", "S4"], []);
  assert.equal(freeRun.stoppedZoneId, "S4");
  assert.equal(freeRun.stepsTaken, 3);
  assert.equal(freeRun.stoppedByZombie, false);
  assert.equal(freeRun.enteredZombieZoneId, undefined);
  assert.deepEqual(freeRun.traversedZoneIds, ["S1", "S2", "S3", "S4"]);

  // Zumbi em S2 interrompe imediatamente o movimento de 3 zonas (não continua para S3/S4)
  const stoppedEarly = traceMultiZoneMove(board, "S1", ["S2", "S3", "S4"], new Set(["S2", "S4"]));
  assert.equal(stoppedEarly.stoppedZoneId, "S2");
  assert.equal(stoppedEarly.stepsTaken, 1);
  assert.equal(stoppedEarly.stoppedByZombie, true);
  assert.equal(stoppedEarly.enteredZombieZoneId, "S2");
  assert.deepEqual(stoppedEarly.traversedZoneIds, ["S1", "S2"]);

  // Zumbi na última zona do trajeto também sinaliza parada por zumbi
  const stoppedAtEnd = traceMultiZoneMove(board, "S1", ["S2", "S3"], ["S3"]);
  assert.equal(stoppedAtEnd.stoppedZoneId, "S3");
  assert.equal(stoppedAtEnd.stepsTaken, 2);
  assert.equal(stoppedAtEnd.stoppedByZombie, true);
  assert.equal(stoppedAtEnd.enteredZombieZoneId, "S3");

  // Porta fechada no caminho (S4 -> R4) interrompe antes sem marcar stoppedByZombie
  const blockedDoor = traceMultiZoneMove(board, "S3", ["S4", "R4"], []);
  assert.equal(blockedDoor.stoppedZoneId, "S4");
  assert.equal(blockedDoor.stepsTaken, 1);
  assert.equal(blockedDoor.stoppedByZombie, false);
});
