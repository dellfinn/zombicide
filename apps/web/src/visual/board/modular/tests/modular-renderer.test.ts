import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NAVIGATION_OVERLAY_MIN_Y,
  computeBoardGridMetrics,
  localZoneToWorldBounds,
} from "../../coordinates.ts";
import {
  FLOOR_DECAL_Y,
  FLOOR_TRANSITION_MAX_Y,
  type CardinalDirection,
  type EdgeTransitionKind,
  type EdgeTransitionSpec,
  type FloorDecalPlacement,
  type QuarterTurn,
} from "../contractTypes.ts";
import {
  applyZoneUvTransformToPoint,
  computeDecalWorldTransform,
  computeEdgeTransitionTransform,
  computeZoneUvTransform,
  computeZoneWorldTransform,
} from "../layoutMath.ts";

describe("Modular Floor Renderer — computeZoneWorldTransform", () => {
  it("posiciona todas as zonas em Y = 0 com largura/profundidade tileSize/gridSize nas grades 1×2, 2×2 e 2×3", () => {
    const grids: readonly {
      readonly name: string;
      readonly cols: number;
      readonly rows: number;
    }[] = [
      { name: "1×2", cols: 1, rows: 2 },
      { name: "2×2", cols: 2, rows: 2 },
      { name: "2×3", cols: 2, rows: 3 },
    ];
    const gridSize = 3;

    for (const g of grids) {
      const tiles = Array.from({ length: g.cols * g.rows }, (_, idx) => ({
        coord: { col: idx % g.cols, row: Math.floor(idx / g.cols) },
      }));
      const metrics = computeBoardGridMetrics(tiles);
      const expectedCell = metrics.tileSize / gridSize;

      let sumX = 0;
      let sumZ = 0;
      let count = 0;

      for (let globalY = 0; globalY < g.rows * gridSize; globalY++) {
        for (let globalX = 0; globalX < g.cols * gridSize; globalX++) {
          const zt = computeZoneWorldTransform(
            { zoneId: `z_${globalX}_${globalY}`, globalX, globalY },
            metrics,
            gridSize,
          );
          assert.equal(zt.center[1], 0, `${g.name} Y === 0`);
          assert.ok(Math.abs(zt.width - expectedCell) < 1e-12);
          assert.ok(Math.abs(zt.depth - expectedCell) < 1e-12);
          assert.ok(zt.center[0] > metrics.minX && zt.center[0] < metrics.maxX);
          assert.ok(zt.center[2] > metrics.minZ && zt.center[2] < metrics.maxZ);
          sumX += zt.center[0];
          sumZ += zt.center[2];
          count += 1;
        }
      }

      assert.ok(Math.abs(sumX / count) < 1e-9, `${g.name} média X === 0`);
      assert.ok(Math.abs(sumZ / count) < 1e-9, `${g.name} média Z === 0`);
    }
  });

  it("coincide exatamente com localZoneToWorldBounds para peças sem rotação", () => {
    const tiles = [
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
      { coord: { col: 0, row: 1 } },
      { coord: { col: 1, row: 1 } },
    ];
    const metrics = computeBoardGridMetrics(tiles);
    const gridSize = 3;

    const ref = localZoneToWorldBounds({
      zoneId: "t1:z_2_1",
      tileId: "t1",
      tileCoord: { col: 1, row: 0 },
      localX: 2,
      localY: 1,
      gridSize,
      rotation: 0,
      metrics,
    });

    const computed = computeZoneWorldTransform(
      { zoneId: "t1:z_2_1", globalX: gridSize + 2, globalY: 1 },
      metrics,
      gridSize,
    );

    assert.ok(Math.abs(computed.center[0] - ref.center[0]) < 1e-12);
    assert.equal(computed.center[1], ref.center[1]);
    assert.ok(Math.abs(computed.center[2] - ref.center[2]) < 1e-12);
    assert.ok(Math.abs(computed.width - ref.width) < 1e-12);
    assert.ok(Math.abs(computed.depth - ref.depth) < 1e-12);
  });
});

describe("Modular Floor Renderer — computeZoneUvTransform (Simetria D4)", () => {
  it("cobre todas as 4 rotações × espelhamentos sem distorção e preserva o domínio unitário [0, 1]²", () => {
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270];
    const flags: readonly boolean[] = [false, true];
    const corners: readonly (readonly [number, number])[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];

    for (const rot of rotations) {
      for (const flipX of flags) {
        for (const flipY of flags) {
          const uv = computeZoneUvTransform(rot, flipX, flipY);
          assert.equal(Math.abs(uv.repeatX), 1);
          assert.equal(Math.abs(uv.repeatY), 1);
          assert.equal(uv.repeatX, flipX ? -1 : 1);
          assert.equal(uv.repeatY, flipY ? -1 : 1);
          assert.equal(uv.offsetX, flipX ? 1 : 0);
          assert.equal(uv.offsetY, flipY ? 1 : 0);

          const expectedRad = rot === 0 ? 0 : -(rot * Math.PI) / 180;
          assert.ok(Math.abs(uv.rotationRad - expectedRad) < 1e-12);

          const mapped = new Set<string>();
          for (const [u, v] of corners) {
            const [tu, tv] = applyZoneUvTransformToPoint(u, v, uv);
            assert.ok(Math.abs(tu) < 1e-9 || Math.abs(tu - 1) < 1e-9);
            assert.ok(Math.abs(tv) < 1e-9 || Math.abs(tv - 1) < 1e-9);
            mapped.add(`${Math.round(tu)},${Math.round(tv)}`);
          }
          assert.equal(mapped.size, 4, "Transformação D4 deve ser bijetiva nos 4 cantos");
        }
      }
    }
  });
});

describe("Modular Floor Renderer — computeEdgeTransitionTransform", () => {
  it("garante alinhamento ortogonal e topY <= 0.016 < NAVIGATION_OVERLAY_MIN_Y em todos os tipos", () => {
    const metrics = computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]);
    const gridSize = 3;
    const kinds: readonly EdgeTransitionKind[] = [
      "seamless-blend",
      "cutaway-wall-trim",
      "door-threshold-step",
      "interior-arch",
      "interior-door-threshold",
      "interior-wall-trim",
      "stairs-module",
      "outer-bevel-border",
    ];
    const directions: readonly CardinalDirection[] = ["north", "east", "south", "west"];

    for (const kind of kinds) {
      for (const direction of directions) {
        const axis = direction === "north" || direction === "south" ? "horizontal" : "vertical";
        const spec: EdgeTransitionSpec = {
          edgeKey: `e:${kind}:${direction}`,
          kind,
          fromZoneId: "t0:z_0_0",
          toZoneId: kind === "outer-bevel-border" ? null : "t0:z_1_0",
          axis,
          midpointGlobalX: axis === "vertical" ? 0.5 : 0,
          midpointGlobalY: axis === "horizontal" ? 0.5 : 0,
          direction,
          hasStep: kind === "door-threshold-step" || kind === "stairs-module",
          maxElevationY: 0.05,
        };

        const tr = computeEdgeTransitionTransform(spec, metrics, gridSize);
        assert.equal(tr.position[1], 0);
        assert.ok(tr.topY <= FLOOR_TRANSITION_MAX_Y);
        assert.ok(tr.topY < NAVIGATION_OVERLAY_MIN_Y);

        const quarterTurns = tr.rotationY / (Math.PI / 2);
        assert.ok(Math.abs(quarterTurns - Math.round(quarterTurns)) < 1e-12);
        assert.ok(Math.abs(tr.length - metrics.tileSize / gridSize) < 1e-12);

        if (kind === "seamless-blend") {
          assert.equal(tr.height, 0);
          assert.equal(tr.topY, 0);
        } else if (kind === "door-threshold-step") {
          assert.ok(Math.abs(tr.height - 0.014) < 1e-12);
        } else if (kind === "interior-door-threshold") {
          assert.ok(Math.abs(tr.height - 0.007) < 1e-12);
        }
      }
    }
  });

  it("posiciona aresta vertical entre zonas (0,0) e (1,0) exatamente na fronteira compartilhada", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const gridSize = 3;
    const z0 = computeZoneWorldTransform(
      { zoneId: "z0", globalX: 0, globalY: 0 },
      metrics,
      gridSize,
    );
    const z1 = computeZoneWorldTransform(
      { zoneId: "z1", globalX: 1, globalY: 0 },
      metrics,
      gridSize,
    );

    const edge = computeEdgeTransitionTransform(
      {
        edgeKey: "z0|z1",
        kind: "door-threshold-step",
        fromZoneId: "z0",
        toZoneId: "z1",
        axis: "vertical",
        midpointGlobalX: 0.5,
        midpointGlobalY: 0,
        direction: "east",
        doorId: "d1",
        hasStep: true,
        maxElevationY: 0.016,
      },
      metrics,
      gridSize,
    );

    const expectedX = (z0.center[0] + z1.center[0]) / 2;
    assert.ok(Math.abs(edge.position[0] - expectedX) < 1e-12);
    assert.ok(Math.abs(edge.position[2] - z0.center[2]) < 1e-12);
    assert.ok(Math.abs(edge.rotationY - Math.PI / 2) < 1e-12);
  });
});

describe("Modular Floor Renderer — computeDecalWorldTransform", () => {
  it("fixa estritamente y === 0.004 e converte offsetU/offsetV e scale para espaço mundial", () => {
    const decal: FloorDecalPlacement = {
      id: "dec-1",
      decalId: "decal_puddle",
      zoneId: "t0:z_0_0",
      offsetU: 0.25,
      offsetV: -0.2,
      scale: 0.4,
      rotationRad: Math.PI / 4,
      opacity: 0.65,
      elevationY: 0.004,
    };

    const zoneSize = 5 / 3;
    const zoneCenter = [-2, 0, 1] as const;
    const tr = computeDecalWorldTransform(decal, zoneCenter, zoneSize);

    assert.equal(tr.position[1], 0.004);
    assert.equal(tr.position[1], FLOOR_DECAL_Y);
    assert.ok(tr.position[1] < NAVIGATION_OVERLAY_MIN_Y);
    assert.ok(Math.abs(tr.position[0] - (zoneCenter[0] + 0.25 * zoneSize)) < 1e-12);
    assert.ok(Math.abs(tr.position[2] - (zoneCenter[2] - 0.2 * zoneSize)) < 1e-12);
    assert.ok(Math.abs(tr.scale - 0.4 * zoneSize) < 1e-12);
    assert.ok(Math.abs(tr.rotationY - Math.PI / 4) < 1e-12);
    assert.equal(tr.opacity, 0.65);
  });
});
