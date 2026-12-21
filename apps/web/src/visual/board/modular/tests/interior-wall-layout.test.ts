import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBoardGridMetrics } from "../../coordinates.ts";
import type {
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
} from "../contractTypes.ts";
import {
  INTERIOR_WALL_MODELS,
  INTERIOR_WALL_MODEL_BASE_URL,
  computeInteriorWallPlacements,
} from "../interiorWallLayout.ts";

function makeTransition(params: {
  readonly edgeKey: string;
  readonly kind: EdgeTransitionKind;
  readonly axis: EdgeAxis;
  readonly midpointGlobalX: number;
  readonly midpointGlobalY: number;
  readonly direction?: EdgeCardinalDirection;
}): EdgeTransitionSpec {
  const defaultDir: EdgeCardinalDirection = params.axis === "horizontal" ? "south" : "east";
  return {
    edgeKey: params.edgeKey,
    kind: params.kind,
    fromZoneId: "t0:z_0_0",
    toZoneId: params.kind === "outer-bevel-border" ? null : "t0:z_1_0",
    axis: params.axis,
    midpointGlobalX: params.midpointGlobalX,
    midpointGlobalY: params.midpointGlobalY,
    direction: params.direction ?? defaultDir,
    hasStep: params.kind === "door-threshold-step" || params.kind === "stairs-module",
    maxElevationY: 0.014,
  };
}

describe("Interior Wall Layout — Contrato de URLs e Determinismo", () => {
  it("exporta base URL e todos os 5 modelos .glb sob /models/interior-walls/interior_wall_", () => {
    assert.equal(INTERIOR_WALL_MODEL_BASE_URL, "/models/interior-walls");
    const modelEntries = Object.entries(INTERIOR_WALL_MODELS);
    assert.equal(modelEntries.length, 5);

    for (const [, url] of modelEntries) {
      assert.ok(url.startsWith("/models/interior-walls/interior_wall_"), `URL inválida: ${url}`);
      assert.ok(url.endsWith(".glb"), `URL deve terminar em .glb: ${url}`);
    }

    assert.equal(
      INTERIOR_WALL_MODELS.straight,
      "/models/interior-walls/interior_wall_straight.glb",
    );
    assert.equal(INTERIOR_WALL_MODELS.doorway, "/models/interior-walls/interior_wall_doorway.glb");
    assert.equal(INTERIOR_WALL_MODELS.arch, "/models/interior-walls/interior_wall_arch.glb");
    assert.equal(INTERIOR_WALL_MODELS.corner, "/models/interior-walls/interior_wall_corner.glb");
    assert.equal(INTERIOR_WALL_MODELS.window, "/models/interior-walls/interior_wall_window.glb");
  });

  it("é 100% determinístico (mesmo input produz exatamente o mesmo output)", () => {
    const metrics = computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]);
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: "e:cutaway:0",
        kind: "cutaway-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 0,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "e:cutaway:1",
        kind: "cutaway-wall-trim",
        axis: "vertical",
        midpointGlobalX: 0.5,
        midpointGlobalY: 0,
      }),
      makeTransition({
        edgeKey: "e:door:1",
        kind: "door-threshold-step",
        axis: "horizontal",
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "e:arch:1",
        kind: "interior-arch",
        axis: "vertical",
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ];

    const first = computeInteriorWallPlacements(transitions, metrics, 3, 42);
    const second = computeInteriorWallPlacements(transitions, metrics, 3, 42);

    assert.deepEqual(first, second);
  });
});

describe("Interior Wall Layout — Mapeamento de EdgeTransitionKind", () => {
  it("mapeia corretamente todos os tipos de transição e ignora seamless-blend, stairs-module e outer-bevel-border", () => {
    const metrics = computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]);
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: "edge-cutaway",
        kind: "cutaway-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 0,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "edge-interior-wall",
        kind: "interior-wall-trim",
        axis: "vertical",
        midpointGlobalX: 2.5,
        midpointGlobalY: 0,
      }),
      makeTransition({
        edgeKey: "edge-door-step",
        kind: "door-threshold-step",
        axis: "horizontal",
        midpointGlobalX: 4,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "edge-interior-door",
        kind: "interior-door-threshold",
        axis: "vertical",
        midpointGlobalX: 5.5,
        midpointGlobalY: 2,
      }),
      makeTransition({
        edgeKey: "edge-interior-arch",
        kind: "interior-arch",
        axis: "horizontal",
        midpointGlobalX: 0,
        midpointGlobalY: 2.5,
      }),
      makeTransition({
        edgeKey: "edge-seamless",
        kind: "seamless-blend",
        axis: "horizontal",
        midpointGlobalX: 2,
        midpointGlobalY: 2.5,
      }),
      makeTransition({
        edgeKey: "edge-stairs",
        kind: "stairs-module",
        axis: "vertical",
        midpointGlobalX: 3.5,
        midpointGlobalY: 2,
      }),
      makeTransition({
        edgeKey: "edge-outer-border",
        kind: "outer-bevel-border",
        axis: "horizontal",
        midpointGlobalX: 4,
        midpointGlobalY: 2.5,
      }),
    ];

    const placements = computeInteriorWallPlacements(transitions, metrics, 3);
    assert.equal(placements.length, 5);
    const byEdgeKey = new Map(placements.map((p) => [p.sourceEdgeKey, p]));

    const cutaway = byEdgeKey.get("edge-cutaway");
    assert.ok(cutaway);
    assert.ok(
      cutaway.modelUrl === INTERIOR_WALL_MODELS.straight ||
        cutaway.modelUrl === INTERIOR_WALL_MODELS.window,
    );
    assert.equal(cutaway.rotationY, 0);

    const interiorWall = byEdgeKey.get("edge-interior-wall");
    assert.ok(interiorWall);
    assert.equal(interiorWall.kind, "straight");
    assert.equal(interiorWall.modelUrl, INTERIOR_WALL_MODELS.straight);
    assert.ok(Math.abs(interiorWall.rotationY - Math.PI / 2) < 1e-12);

    const doorStep = byEdgeKey.get("edge-door-step");
    assert.ok(doorStep);
    assert.equal(doorStep.kind, "doorway");
    assert.equal(doorStep.modelUrl, INTERIOR_WALL_MODELS.doorway);
    assert.equal(doorStep.rotationY, 0);

    const interiorDoor = byEdgeKey.get("edge-interior-door");
    assert.ok(interiorDoor);
    assert.equal(interiorDoor.kind, "doorway");
    assert.equal(interiorDoor.modelUrl, INTERIOR_WALL_MODELS.doorway);
    assert.ok(Math.abs(interiorDoor.rotationY - Math.PI / 2) < 1e-12);

    const arch = byEdgeKey.get("edge-interior-arch");
    assert.ok(arch);
    assert.equal(arch.kind, "arch");
    assert.equal(arch.modelUrl, INTERIOR_WALL_MODELS.arch);
    assert.equal(arch.rotationY, 0);

    assert.equal(byEdgeKey.has("edge-seamless"), false);
    assert.equal(byEdgeKey.has("edge-stairs"), false);
    assert.equal(byEdgeKey.has("edge-outer-border"), false);

    for (const p of placements) {
      assert.equal(p.position[1], 0);
      assert.ok(p.modelUrl.startsWith("/models/interior-walls/interior_wall_"));
    }
  });

  it("alterna cutaway-wall-trim deterministicamente entre straight (~70%) e window (~30%) via FNV-1a", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const sampleCount = 200;
    const transitions: EdgeTransitionSpec[] = Array.from({ length: sampleCount }, (_, i) =>
      makeTransition({
        edgeKey: `cutaway-sample-${i}`,
        kind: "cutaway-wall-trim",
        axis: "horizontal",
        midpointGlobalX: i * 3,
        midpointGlobalY: 0.5,
      }),
    );

    const placements = computeInteriorWallPlacements(transitions, metrics, 3);
    const wallPlacements = placements.filter((p) => p.kind !== "corner");
    assert.equal(wallPlacements.length, sampleCount);

    const windowCount = wallPlacements.filter((p) => p.kind === "window").length;
    const straightCount = wallPlacements.filter((p) => p.kind === "straight").length;
    assert.equal(windowCount + straightCount, sampleCount);
    assert.ok(
      windowCount >= 35 && windowCount <= 85,
      `Esperado ~30% de janelas em ${sampleCount} amostras, obtido ${windowCount}`,
    );
  });
});
