import test from "node:test";
import assert from "node:assert/strict";
import { getConnection } from "../../navigation/index.ts";
import {
  assembleBoardGraph,
  rotateCardinal,
  rotateLocalCoord,
  type QuarterTurn,
  type TileDefinition,
} from "../index.ts";

// Peça 2x2: rua na metade esquerda (nw, sw) com conector aberto na borda leste de ne (slot 0)
// e parede interna entre nw e ne, porta fechada entre sw e se.
const TILE_FACE_R: TileDefinition = {
  id: "tile-1R",
  face: "1R",
  gridSize: 2,
  zones: [
    { localId: "nw", category: "street", x: 0, y: 0 },
    { localId: "ne", category: "building", x: 1, y: 0 },
    { localId: "sw", category: "street", x: 0, y: 1 },
    { localId: "se", category: "building", x: 1, y: 1 },
  ],
  connections: [
    {
      localId: "nw-sw",
      fromLocalZoneId: "nw",
      toLocalZoneId: "sw",
      kind: "open",
      passage: "open",
      visibility: "clear",
      direction: "south",
    },
    {
      localId: "nw-ne",
      fromLocalZoneId: "nw",
      toLocalZoneId: "ne",
      kind: "wall",
      passage: "blocked",
      visibility: "blocked",
      direction: "east",
    },
    {
      localId: "sw-se",
      fromLocalZoneId: "sw",
      toLocalZoneId: "se",
      kind: "door",
      passage: "blocked",
      visibility: "blocked",
      doorLocalId: "d1",
      doorInitialState: "closed",
      direction: "east",
    },
  ],
  edgeConnectors: [
    // Borda leste, slot 0 (topo da borda leste -> zona ne)
    {
      localZoneId: "ne",
      edge: "east",
      slot: 0,
      kind: "open",
      passage: "open",
      visibility: "clear",
    },
    // Borda oeste, slot 1 (topo da borda oeste no sentido horário -> zona nw)
    {
      localZoneId: "nw",
      edge: "west",
      slot: 1,
      kind: "open",
      passage: "open",
      visibility: "clear",
    },
  ],
};

// Face verso (1V): borda oeste bloqueada por parede no slot 1
const TILE_FACE_V: TileDefinition = {
  ...TILE_FACE_R,
  id: "tile-1V",
  face: "1V",
  edgeConnectors: [
    {
      localZoneId: "nw",
      edge: "west",
      slot: 1,
      kind: "wall",
      passage: "blocked",
      visibility: "blocked",
    },
  ],
};

void test("Entrega C (C01/C02): testa as 4 rotações de direções e coordenadas internas", () => {
  const rotations: readonly QuarterTurn[] = [0, 90, 180, 270];
  assert.deepEqual(
    rotations.map((r) => rotateCardinal("north", r)),
    ["north", "east", "south", "west"],
  );
  assert.deepEqual(
    rotations.map((r) => rotateLocalCoord(0, 0, 2, r)),
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
  );
});

void test("Entrega C (C01/C02): liga apenas conectores opostos coincidentes, respeita rotações e troca de face com parede entre módulos", () => {
  const defs = {
    "tile-1R": TILE_FACE_R,
    "tile-1V": TILE_FACE_V,
  };

  // 1. Duas peças 1R lado a lado (rotação 0): east slot 0 de A casa com west slot 1 de B (2 - 1 - 0 = 1)
  const aligned = assembleBoardGraph(defs, [
    { tileInstanceId: "A", tileDefId: "tile-1R", col: 0, row: 0, rotation: 0 },
    { tileInstanceId: "B", tileDefId: "tile-1R", col: 1, row: 0, rotation: 0 },
  ]);
  assert.equal(aligned.mismatches.length, 0);
  assert.equal(aligned.crossTileConnectionsCount, 1);
  const cross = getConnection(aligned.graph, "A:ne", "B:nw");
  assert.ok(cross);
  assert.equal(cross.passage, "open");
  assert.equal(cross.visibility, "clear");
  assert.equal(aligned.graph.doors["A:door:d1"]?.state, "closed");

  // 2. Rotacionar B em 90° gira west -> north, quebrando o encaixe com east de A
  const rotatedMismatch = assembleBoardGraph(defs, [
    { tileInstanceId: "A", tileDefId: "tile-1R", col: 0, row: 0, rotation: 0 },
    { tileInstanceId: "B", tileDefId: "tile-1R", col: 1, row: 0, rotation: 90 },
  ]);
  assert.equal(rotatedMismatch.crossTileConnectionsCount, 0);
  assert.equal(rotatedMismatch.mismatches.length, 1);

  // 3. Trocar face de B para 1V (parede na borda oeste): gera conexão bloqueada entre módulos
  const faceSwapped = assembleBoardGraph(defs, [
    { tileInstanceId: "A", tileDefId: "tile-1R", col: 0, row: 0, rotation: 0 },
    { tileInstanceId: "B", tileDefId: "tile-1V", col: 1, row: 0, rotation: 0 },
  ]);
  const blockedCross = getConnection(faceSwapped.graph, "A:ne", "B:nw");
  assert.ok(blockedCross);
  assert.equal(blockedCross.passage, "blocked");
  assert.equal(blockedCross.visibility, "blocked");
});
