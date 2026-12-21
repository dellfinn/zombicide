import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBoardGridMetrics } from "../../coordinates.ts";
import type {
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
} from "../contractTypes.ts";
import { INTERIOR_WALL_MODELS, computeInteriorWallPlacements } from "../interiorWallLayout.ts";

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

interface GltfAccessor {
  readonly bufferView?: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly count: number;
  readonly type: string;
  readonly max?: readonly number[];
}

interface GltfBufferView {
  readonly byteOffset?: number;
  readonly byteStride?: number;
}

interface GltfJson {
  readonly accessors?: readonly GltfAccessor[];
  readonly bufferViews?: readonly GltfBufferView[];
  readonly meshes?: readonly {
    readonly primitives: readonly { readonly attributes?: { readonly POSITION?: number } }[];
  }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFsReadModule(value: unknown): value is { readFileSync: (path: URL) => Uint8Array } {
  return isRecord(value) && typeof value["readFileSync"] === "function";
}

function isGltfJson(value: unknown): value is GltfJson {
  return isRecord(value);
}

describe("Interior Wall Layout — Detecção de Cantos em L e Escala", () => {
  it("detecta os 4 cantos em L de uma sala fechada 1×1 com rotações ortogonais exatas", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: "room-north",
        kind: "interior-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "room-south",
        kind: "cutaway-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 1,
        midpointGlobalY: 1.5,
      }),
      makeTransition({
        edgeKey: "room-west",
        kind: "door-threshold-step",
        axis: "vertical",
        midpointGlobalX: 0.5,
        midpointGlobalY: 1,
      }),
      makeTransition({
        edgeKey: "room-east",
        kind: "interior-arch",
        axis: "vertical",
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ];

    const placements = computeInteriorWallPlacements(transitions, metrics, 3);
    const corners = placements.filter((p) => p.kind === "corner");
    assert.equal(corners.length, 4);

    const byId = new Map(corners.map((c) => [c.id, c]));

    const nw = byId.get("corner:1,1");
    assert.ok(nw);
    assert.ok(Math.abs(nw.rotationY - -Math.PI / 2) < 1e-12);
    assert.equal(nw.position[1], 0);
    assert.equal(nw.modelUrl, INTERIOR_WALL_MODELS.corner);

    const ne = byId.get("corner:3,1");
    assert.ok(ne);
    assert.ok(Math.abs(ne.rotationY - Math.PI) < 1e-12);
    assert.equal(ne.position[1], 0);

    const sw = byId.get("corner:1,3");
    assert.ok(sw);
    assert.equal(sw.rotationY, 0);
    assert.equal(sw.position[1], 0);

    const se = byId.get("corner:3,3");
    assert.ok(se);
    assert.ok(Math.abs(se.rotationY - Math.PI / 2) < 1e-12);
    assert.equal(se.position[1], 0);
  });

  it("não emite canto em continuação reta colinear nem em junção T (grau 3)", () => {
    const metrics = computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]);

    const collinearTransitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: "col-1",
        kind: "interior-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: "col-2",
        kind: "interior-wall-trim",
        axis: "horizontal",
        midpointGlobalX: 2,
        midpointGlobalY: 0.5,
      }),
    ];
    const collinearResult = computeInteriorWallPlacements(collinearTransitions, metrics, 3);
    assert.equal(collinearResult.filter((p) => p.kind === "corner").length, 0);

    const tJunctionTransitions: readonly EdgeTransitionSpec[] = [
      ...collinearTransitions,
      makeTransition({
        edgeKey: "t-stem",
        kind: "interior-wall-trim",
        axis: "vertical",
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ];
    const tResult = computeInteriorWallPlacements(tJunctionTransitions, metrics, 3);
    assert.equal(tResult.filter((p) => p.kind === "corner").length, 0);
  });

  it("calcula scaleX = cellSize / 1.6667 proporcionalmente para diferentes tileSize e gridSize", () => {
    const defaultMetrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }], 5.0);
    const customMetrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }], 6.0);
    const edge = makeTransition({
      edgeKey: "scale-test",
      kind: "interior-wall-trim",
      axis: "horizontal",
      midpointGlobalX: 0,
      midpointGlobalY: 0.5,
    });

    const defaultPlacements = computeInteriorWallPlacements([edge], defaultMetrics, 3);
    assert.equal(defaultPlacements.length, 1);
    assert.ok(Math.abs(defaultPlacements[0].scaleX - 5.0 / 3 / 1.6667) < 1e-12);
    assert.equal(defaultPlacements[0].scale[0], defaultPlacements[0].scaleX);
    assert.equal(defaultPlacements[0].scale[1], 1);
    assert.equal(defaultPlacements[0].scale[2], 1);

    const customPlacements = computeInteriorWallPlacements([edge], customMetrics, 2);
    assert.equal(customPlacements.length, 1);
    assert.ok(Math.abs(customPlacements[0].scaleX - 3.0 / 1.6667) < 1e-12);
  });
});

describe("Interior Wall Doorway GLB — Regressão contra porta/arco duplicados", () => {
  it("mantém o vão central livre acima da soleira para a porta interativa DoorMarker3D", async () => {
    const fsMod: unknown = await import(/* @vite-ignore */ "node:fs");
    assert.ok(isFsReadModule(fsMod), "Módulo node:fs deve expor readFileSync");
    const glbUrl = new URL(
      "../../../../../public/models/interior-walls/interior_wall_doorway.glb",
      import.meta.url,
    );
    const bytes = fsMod.readFileSync(glbUrl);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder("utf-8");
    assert.equal(
      decoder.decode(bytes.subarray(0, 4)),
      "glTF",
      "interior_wall_doorway.glb deve ser um arquivo GLB válido",
    );

    const jsonChunkLen = view.getUint32(12, true);
    const parsed: unknown = JSON.parse(decoder.decode(bytes.subarray(20, 20 + jsonChunkLen)));
    assert.ok(isGltfJson(parsed), "JSON chunk do GLB deve ser um objeto");
    const binDataOffset = 20 + jsonChunkLen + 8;

    const positionAccessors = new Set<number>();
    for (const mesh of parsed.meshes ?? []) {
      for (const prim of mesh.primitives) {
        if (typeof prim.attributes?.POSITION === "number") {
          positionAccessors.add(prim.attributes.POSITION);
        }
      }
    }
    assert.ok(
      positionAccessors.size > 0,
      "GLB deve conter ao menos um primitivo com atributo POSITION",
    );

    let maxY = -Infinity;
    let obstructingVertices = 0;
    for (const accIdx of positionAccessors) {
      const acc = parsed.accessors?.[accIdx];
      assert.ok(
        acc && acc.type === "VEC3" && acc.componentType === 5126,
        "POSITION deve ser VEC3 FLOAT",
      );
      if (acc.max && acc.max[1] > maxY) maxY = acc.max[1];
      const bv = parsed.bufferViews?.[acc.bufferView ?? -1];
      assert.ok(bv, "BufferView de POSITION deve existir");
      const baseOffset = binDataOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      const stride = bv.byteStride ?? 12;
      for (let i = 0; i < acc.count; i++) {
        const off = baseOffset + i * stride;
        const x = view.getFloat32(off, true);
        const y = view.getFloat32(off + 4, true);
        if (Math.abs(x) < 0.32 && y > 0.06) obstructingVertices++;
      }
    }

    assert.ok(
      maxY <= 0.65,
      `Altura do vão de porta (${maxY.toFixed(3)}m) excede a parede lateral (0.62m)`,
    );
    assert.equal(
      obstructingVertices,
      0,
      `Encontrados ${obstructingVertices} vértices obstruindo o vão central da porta`,
    );
  });
});
