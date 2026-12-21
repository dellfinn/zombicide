import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  registerWebGlRendererForPerf,
  sampleJsHeapMemory,
  sampleRuntimeResources,
  sampleWebGlMemory,
} from "../../perf/runtimeMetrics.ts";

describe("perf/runtimeMetrics", () => {
  it("sampleWebGlMemory retorna disponível=false quando nenhum renderer está registrado e lê info quando registrado", () => {
    registerWebGlRendererForPerf(null);
    const empty = sampleWebGlMemory();
    assert.equal(empty.available, false);
    assert.equal(empty.geometries, 0);

    registerWebGlRendererForPerf({
      info: {
        memory: { geometries: 42, textures: 19 },
        render: { calls: 118, triangles: 64200, lines: 12, points: 0 },
        programs: [{}, {}, {}],
      },
    });
    const populated = sampleWebGlMemory();
    assert.equal(populated.available, true);
    assert.equal(populated.geometries, 42);
    assert.equal(populated.textures, 19);
    assert.equal(populated.programs, 3);
    assert.equal(populated.drawCalls, 118);
    assert.equal(populated.triangles, 64200);
    registerWebGlRendererForPerf(null);
  });

  it("sampleRuntimeResources e sampleJsHeapMemory funcionam em ambiente Node sem crash", () => {
    const heap = sampleJsHeapMemory();
    assert.equal(typeof heap.supported, "boolean");
    const snap = sampleRuntimeResources();
    assert.ok(snap.capturedAt.length > 0);
    assert.equal(snap.webgl.available, false);
  });
});
