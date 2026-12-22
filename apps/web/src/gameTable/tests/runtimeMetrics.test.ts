import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  measureFrameTimings,
  measureWebGlFrameProfile,
  registerWebGlRendererForPerf,
  sampleJsHeapMemory,
  sampleRuntimeResources,
  sampleSceneMeshBreakdown,
  sampleWebGlMemory,
  type WebGl2ContextLike,
} from "../../perf/runtimeMetrics.ts";

function noopDrawElements(): void {
  // noop stub for WebGL2 profiling test
}

function noopDrawArrays(): void {
  // noop stub for WebGL2 profiling test
}

function noopDrawElementsInstanced(): void {
  // noop stub for WebGL2 profiling test
}

function noopDrawArraysInstanced(): void {
  // noop stub for WebGL2 profiling test
}

function noopUseProgram(): void {
  // noop stub for WebGL2 profiling test
}

function noopBindFramebuffer(): void {
  // noop stub for WebGL2 profiling test
}

function setGlobalRequestAnimationFrame(
  value: ((cb: (ts: number) => void) => number) | undefined,
): void {
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    value,
    configurable: true,
    writable: true,
  });
}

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

  it("measureFrameTimings retorna fallback seguro em Node e calcula jankFramesOver8ms/16ms/50ms com RAF mockado", async () => {
    const prevRafDescriptor = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
    const prevNow = performance.now.bind(performance);

    try {
      setGlobalRequestAnimationFrame(undefined);
      const fallback = await measureFrameTimings(100);
      assert.equal(fallback.frameCount, 0);
      assert.equal(fallback.jankFramesOver8ms, 0);
      assert.equal(fallback.jankFramesOver16ms, 0);
      assert.equal(fallback.jankFramesOver50ms, 0);

      // Frame deltas: 6ms (ok 120fps), 10ms (>8.34ms), 20ms (>16.7ms), 60ms (>50ms)
      const frameTimes = [100, 106, 116, 136, 196];
      let cursor = 0;
      performance.now = () => frameTimes[Math.min(cursor, frameTimes.length - 1)];
      setGlobalRequestAnimationFrame((cb) => {
        cursor += 1;
        queueMicrotask(() => {
          cb(frameTimes[Math.min(cursor, frameTimes.length - 1)]);
        });
        return cursor;
      });

      const report = await measureFrameTimings(90);
      assert.equal(report.frameCount, 4);
      assert.equal(report.jankFramesOver8ms, 3);
      assert.equal(report.jankFramesOver16ms, 2);
      assert.equal(report.jankFramesOver50ms, 1);
      assert.equal(report.frameTimeMs.max, 60);
    } finally {
      if (prevRafDescriptor) {
        Object.defineProperty(globalThis, "requestAnimationFrame", prevRafDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "requestAnimationFrame");
      }
      performance.now = prevNow;
    }
  });

  it("measureWebGlFrameProfile retorna available=false em Node sem WebGL/RAF", async () => {
    registerWebGlRendererForPerf(null);
    const report = await measureWebGlFrameProfile(100);
    assert.equal(report.available, false);
    assert.equal(report.activeRenderedFrames, 0);
    assert.equal(report.drawCalls.avg, 0);
    assert.equal(report.cpuDrawSpanMs.p95, 0);
  });

  it("measureWebGlFrameProfile intercepta WebGL2 real, contabiliza métricas e restaura métodos em finally", async () => {
    const prevRafDescriptor = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
    const prevNow = performance.now.bind(performance);

    let mockNow = 1000;
    const mockGl: WebGl2ContextLike = {
      TRIANGLES: 4,
      TRIANGLE_STRIP: 5,
      TRIANGLE_FAN: 6,
      drawElements: noopDrawElements,
      drawArrays: noopDrawArrays,
      drawElementsInstanced: noopDrawElementsInstanced,
      drawArraysInstanced: noopDrawArraysInstanced,
      useProgram: noopUseProgram,
      bindFramebuffer: noopBindFramebuffer,
    };

    try {
      registerWebGlRendererForPerf({
        getContext: () => mockGl,
      });

      performance.now = () => mockNow;

      let frameIndex = 0;
      setGlobalRequestAnimationFrame((cb) => {
        frameIndex += 1;
        const currentFrame = frameIndex;
        queueMicrotask(() => {
          if (currentFrame === 1) {
            // Frame 1: 2 draws (1 regular 30 tris + 1 instanced 12 tris * 10 = 120 tris)
            mockNow = 1010;
            mockGl.useProgram({ id: "p1" });
            mockGl.bindFramebuffer(36160, { id: "fbo1" });
            mockGl.drawElements(4, 90, 5123, 0);
            mockNow = 1013.5;
            mockGl.drawElementsInstanced?.(4, 36, 5123, 0, 10);
            cb(1016);
          } else if (currentFrame === 2) {
            // Frame 2: 2 draws (1 drawArrays strip 5 verts = 3 tris + 1 drawArraysInstanced 6 verts * 4 = 8 tris)
            mockNow = 1020;
            mockGl.useProgram({ id: "p1" });
            mockGl.useProgram({ id: "p2" });
            mockGl.bindFramebuffer(36160, null);
            mockGl.drawArrays(5, 0, 5);
            mockNow = 1022;
            mockGl.drawArraysInstanced?.(4, 0, 6, 4);
            cb(1060);
          }
        });
        return currentFrame;
      });

      const report = await measureWebGlFrameProfile(50);
      assert.equal(report.available, true);
      assert.equal(report.activeRenderedFrames, 2);
      assert.equal(report.drawCalls.avg, 2);
      assert.equal(report.drawCalls.max, 2);
      assert.equal(report.instancedDrawCalls.avg, 1);
      assert.equal(report.instancedDrawCalls.max, 1);
      // Frame 1: 30 + 120 = 150 tris; Frame 2: 3 + 8 = 11 tris -> avg 80.5, max 150
      assert.equal(report.triangles.avg, 80.5);
      assert.equal(report.triangles.max, 150);
      // Program switches: frame 1 = 1, frame 2 = 2 -> avg 1.5, max 2
      assert.equal(report.programSwitches.avg, 1.5);
      assert.equal(report.programSwitches.max, 2);
      // FBO switches: frame 1 = 1, frame 2 = 1 -> avg 1, max 1
      assert.equal(report.fboSwitches.avg, 1);
      assert.equal(report.fboSwitches.max, 1);
      // CPU draw span: frame 1 = 3.5ms, frame 2 = 2.0ms -> avg 2.75, p95 3.5, max 3.5
      assert.equal(report.cpuDrawSpanMs.avg, 2.75);
      assert.equal(report.cpuDrawSpanMs.p95, 3.5);
      assert.equal(report.cpuDrawSpanMs.max, 3.5);

      // Métodos originais estritamente restaurados
      assert.equal(mockGl.drawElements, noopDrawElements);
      assert.equal(mockGl.drawArrays, noopDrawArrays);
      assert.equal(mockGl.drawElementsInstanced, noopDrawElementsInstanced);
      assert.equal(mockGl.drawArraysInstanced, noopDrawArraysInstanced);
      assert.equal(mockGl.useProgram, noopUseProgram);
      assert.equal(mockGl.bindFramebuffer, noopBindFramebuffer);
    } finally {
      registerWebGlRendererForPerf(null);
      if (prevRafDescriptor) {
        Object.defineProperty(globalThis, "requestAnimationFrame", prevRafDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "requestAnimationFrame");
      }
      performance.now = prevNow;
    }
  });

  it("sampleSceneMeshBreakdown agrupa drawables visíveis em até 3 níveis e ignora materiais invisíveis", () => {
    registerWebGlRendererForPerf(null, null);
    assert.equal(sampleSceneMeshBreakdown().available, false);

    const root = { type: "Scene", name: "", visible: true, parent: null };
    const board = { type: "Group", name: "board-root", visible: true, parent: root };
    const walls = { type: "Group", name: "walls", visible: true, parent: board };
    const visibleInstanced = {
      type: "InstancedMesh",
      name: "wall-a",
      visible: true,
      isMesh: true,
      isInstancedMesh: true,
      castShadow: true,
      material: { visible: true },
      parent: walls,
    };
    const invisibleHitbox = {
      type: "Mesh",
      name: "hitbox",
      visible: true,
      isMesh: true,
      isInstancedMesh: false,
      castShadow: false,
      material: { visible: false },
      parent: walls,
    };
    const hiddenMesh = {
      type: "Mesh",
      name: "hidden",
      visible: false,
      isMesh: true,
      isInstancedMesh: false,
      castShadow: false,
      material: { visible: true },
      parent: walls,
    };

    const nodes = [root, board, walls, visibleInstanced, invisibleHitbox, hiddenMesh];
    registerWebGlRendererForPerf(null, {
      traverse(cb) {
        for (const n of nodes) cb(n);
      },
    });

    const report = sampleSceneMeshBreakdown(10);
    assert.equal(report.available, true);
    assert.equal(report.totalVisibleDrawables, 1);
    assert.equal(report.totalVisibleInstanced, 1);
    assert.equal(report.totalCastShadow, 1);
    assert.equal(report.topGroups[0]?.group, "board-root > walls > wall-a");
    registerWebGlRendererForPerf(null, null);
  });
});
