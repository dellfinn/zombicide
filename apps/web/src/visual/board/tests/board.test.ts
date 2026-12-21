import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BOARD_SURFACE_Y,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  buildBoardZonesWorldBounds,
  computeBoardGridMetrics,
  computeTextureSurfaceLayout,
  localZoneToWorldBounds,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
  worldToLocalZone,
  worldToTileCoord,
} from "../coordinates.ts";
import { createBoardFixture2x2, createBoardFixture2x3 } from "../fixtures.ts";
import type { PlacedTile, QuarterTurn, TileDefinition } from "../types.ts";

describe("Board Renderer — Dimensões, Centralização e Contrato 3D", () => {
  it("centraliza tabuleiros 1×2, 2×2, 2×3 e 3×3 exatamente em (0, 0, 0) com topo em Y = 0", () => {
    const cases: readonly {
      readonly name: string;
      readonly cols: number;
      readonly rows: number;
    }[] = [
      { name: "1×2", cols: 1, rows: 2 },
      { name: "2×2", cols: 2, rows: 2 },
      { name: "2×3", cols: 2, rows: 3 },
      { name: "3×3", cols: 3, rows: 3 },
    ];

    for (const c of cases) {
      const tiles = Array.from({ length: c.cols * c.rows }, (_, idx) => ({
        coord: { col: idx % c.cols, row: Math.floor(idx / c.cols) },
      }));

      const metrics = computeBoardGridMetrics(tiles);
      assert.equal(metrics.cols, c.cols, `${c.name} cols`);
      assert.equal(metrics.rows, c.rows, `${c.name} rows`);
      assert.equal(metrics.tileSize, DEFAULT_TILE_SIZE);
      assert.equal(metrics.tileThickness, DEFAULT_TILE_THICKNESS);
      assert.equal(metrics.width, c.cols * DEFAULT_TILE_SIZE);
      assert.equal(metrics.depth, c.rows * DEFAULT_TILE_SIZE);
      assert.deepEqual(metrics.center, [0, 0, 0]);
      assert.equal(metrics.minX, -metrics.width / 2);
      assert.equal(metrics.maxX, metrics.width / 2);
      assert.equal(metrics.minZ, -metrics.depth / 2);
      assert.equal(metrics.maxZ, metrics.depth / 2);

      let sumX = 0;
      let sumZ = 0;
      for (const tile of tiles) {
        const center = tileCoordToWorldCenter(tile.coord, metrics);
        assert.equal(center[1], BOARD_SURFACE_Y);
        sumX += center[0];
        sumZ += center[2];

        const recovered = worldToTileCoord(center, metrics);
        assert.deepEqual(recovered, tile.coord);
      }

      assert.ok(Math.abs(sumX / tiles.length) < 1e-9, `${c.name} média X === 0`);
      assert.ok(Math.abs(sumZ / tiles.length) < 1e-9, `${c.name} média Z === 0`);
    }
  });

  it("alinha peças adjacentes exatamente com espaçamento DEFAULT_TILE_SIZE sem frestas", () => {
    const tiles = createBoardFixture2x3();
    const metrics = computeBoardGridMetrics(tiles);

    const c00 = tileCoordToWorldCenter({ col: 0, row: 0 }, metrics);
    const c10 = tileCoordToWorldCenter({ col: 1, row: 0 }, metrics);
    const c01 = tileCoordToWorldCenter({ col: 0, row: 1 }, metrics);

    assert.equal(c10[0] - c00[0], DEFAULT_TILE_SIZE);
    assert.equal(c10[2] - c00[2], 0);
    assert.equal(c01[2] - c00[2], DEFAULT_TILE_SIZE);
    assert.equal(c01[0] - c00[0], 0);

    assert.equal(worldToTileCoord([metrics.maxX + 0.1, 0, 0], metrics), null);
    assert.equal(worldToTileCoord([0, 0, metrics.minZ - 0.1], metrics), null);
  });
});

describe("Board Renderer — Conversão Local ↔ Global nas 4 Rotações", () => {
  it("converte QuarterTurn para radianos Three.js no sentido horário olhando de +Y", () => {
    assert.equal(quarterTurnToRadians(0), 0);
    assert.ok(Math.abs(quarterTurnToRadians(90) - -Math.PI / 2) < 1e-12);
    assert.ok(Math.abs(quarterTurnToRadians(180) - -Math.PI) < 1e-12);
    assert.ok(Math.abs(quarterTurnToRadians(270) - -(3 * Math.PI) / 2) < 1e-12);
  });

  it("preserva ida e volta local → global → local para todas as células 3×3 nas 4 rotações", () => {
    const tiles = createBoardFixture2x2();
    const metrics = computeBoardGridMetrics(tiles);
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270];
    const gridSize = 3;
    const tileCoord = { col: 1, row: 0 };

    for (const rotation of rotations) {
      for (let localY = 0; localY < gridSize; localY++) {
        for (let localX = 0; localX < gridSize; localX++) {
          const bounds = localZoneToWorldBounds({
            zoneId: `t1:z_${localX}_${localY}`,
            tileId: "t1",
            tileCoord,
            localX,
            localY,
            gridSize,
            rotation,
            metrics,
          });

          assert.equal(bounds.center[1], 0);
          assert.ok(Math.abs(bounds.width - DEFAULT_TILE_SIZE / 3) < 1e-9);
          assert.ok(Math.abs(bounds.depth - DEFAULT_TILE_SIZE / 3) < 1e-9);
          assert.equal(bounds.polygon?.length, 4);

          const back = worldToLocalZone({
            worldPos: bounds.center,
            tileCoord,
            gridSize,
            rotation,
            metrics,
          });

          assert.deepEqual(
            back,
            { localX, localY },
            `Falha de ida/volta em rot=${rotation} (${localX},${localY})`,
          );
        }
      }
    }
  });

  it("move o canto Noroeste (0, 0) no sentido horário em 0° → 90° → 180° → 270°", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);

    const z0 = localZoneToWorldBounds({
      zoneId: "z",
      tileId: "t",
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 0,
      metrics,
    });
    const z90 = localZoneToWorldBounds({
      zoneId: "z",
      tileId: "t",
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 90,
      metrics,
    });
    const z180 = localZoneToWorldBounds({
      zoneId: "z",
      tileId: "t",
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 180,
      metrics,
    });
    const z270 = localZoneToWorldBounds({
      zoneId: "z",
      tileId: "t",
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 270,
      metrics,
    });

    assert.ok(z0.center[0] < 0 && z0.center[2] < 0);
    assert.ok(z90.center[0] > 0 && z90.center[2] < 0);
    assert.ok(z180.center[0] > 0 && z180.center[2] > 0);
    assert.ok(z270.center[0] < 0 && z270.center[2] > 0);
  });

  it("integra diretamente com TileDefinition e PlacedTile do motor lógico", () => {
    const def1R: TileDefinition = {
      id: "def-1R",
      face: "1R",
      gridSize: 2,
      zones: [
        { localId: "nw", category: "building", x: 0, y: 0 },
        { localId: "ne", category: "street", x: 1, y: 0 },
        { localId: "sw", category: "street", x: 0, y: 1 },
        { localId: "se", category: "building", x: 1, y: 1 },
      ],
      connections: [],
      edgeConnectors: [],
    };
    const placements: readonly PlacedTile[] = [
      { tileInstanceId: "A", tileDefId: "def-1R", col: 0, row: 0, rotation: 0 },
      { tileInstanceId: "B", tileDefId: "def-1R", col: 1, row: 0, rotation: 90 },
    ];

    const boundsMap = buildBoardZonesWorldBounds({ "def-1R": def1R }, placements);
    assert.equal(Object.keys(boundsMap).length, 8);
    assert.equal(boundsMap["A:nw"].tileId, "A");
    assert.equal(boundsMap["B:nw"].tileId, "B");
    assert.ok(Math.abs(boundsMap["B:nw"].center[0] - DEFAULT_TILE_SIZE * 0.75) < 1e-9);
    assert.ok(Math.abs(boundsMap["B:nw"].center[2] - -DEFAULT_TILE_SIZE * 0.25) < 1e-9);
  });

  it("preserva proporções originais de texturas parciais (349×282) sem esticar", () => {
    const full = computeTextureSurfaceLayout(1200, 1200, 5);
    assert.equal(full.isPartial, false);
    assert.equal(full.width, 5);
    assert.equal(full.depth, 5);
    assert.equal(full.offsetX, 0);
    assert.equal(full.offsetZ, 0);

    const partial = computeTextureSurfaceLayout(349, 282, 5);
    assert.equal(partial.isPartial, true);
    assert.equal(partial.width, 5);
    const expectedDepth = 5 * (282 / 349);
    assert.ok(Math.abs(partial.depth - expectedDepth) < 1e-9);
    const northEdge = partial.offsetZ - partial.depth / 2;
    assert.ok(Math.abs(northEdge - -2.5) < 1e-9);
  });
});
