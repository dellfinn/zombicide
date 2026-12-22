import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getRendererBackend,
  measureWebGlFrameProfile,
  registerWebGlRendererForPerf,
  sampleWebGlMemory,
  type WebGl2ContextLike,
  type WebGlRendererLike,
} from "./runtimeMetrics.ts";

function setGlobalRequestAnimationFrame(
  value: ((cb: (ts: number) => void) => number) | undefined,
): void {
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    value,
    configurable: true,
    writable: true,
  });
}

function noop(): void {
  // noop stub for mock WebGL2 context
}

function createNoopWebGl2Context(): WebGl2ContextLike {
  return {
    TRIANGLES: 4,
    TRIANGLE_STRIP: 5,
    TRIANGLE_FAN: 6,
    drawElements: noop,
    drawArrays: noop,
    drawElementsInstanced: noop,
    drawArraysInstanced: noop,
    useProgram: noop,
    bindFramebuffer: noop,
  };
}

describe("perf/runtimeMetrics (WebGPU + WebGL2 dual-backend)", () => {
  it("getRendererBackend detecta webgpu, webgl2 (fallback e legado) e unknown", () => {
    registerWebGlRendererForPerf(null);
    assert.equal(getRendererBackend(), "unknown");

    // Mock WebGPURenderer nativo (backend WebGPU)
    registerWebGlRendererForPerf({
      isWebGPURenderer: true,
      backend: { isWebGPUBackend: true, isWebGLBackend: false },
    });
    assert.equal(getRendererBackend(), "webgpu");

    // Mock WebGPURenderer em fallback WebGL2
    registerWebGlRendererForPerf({
      isWebGPURenderer: true,
      backend: { isWebGPUBackend: false, isWebGLBackend: true },
    });
    assert.equal(getRendererBackend(), "webgl2");

    // Mock WebGLRenderer legado (sem campo backend)
    registerWebGlRendererForPerf({
      getContext: createNoopWebGl2Context,
      info: { render: { calls: 42 } },
    });
    assert.equal(getRendererBackend(), "webgl2");

    // Renderer vazio/desconhecido
    registerWebGlRendererForPerf({});
    assert.equal(getRendererBackend(), "unknown");

    registerWebGlRendererForPerf(null);
  });

  it("sampleWebGlMemory lê drawCalls no WebGPURenderer e calls no WebGLRenderer", () => {
    registerWebGlRendererForPerf({
      isWebGPURenderer: true,
      backend: { isWebGPUBackend: true },
      info: {
        memory: { geometries: 30, textures: 12 },
        render: { drawCalls: 312, triangles: 245_000, lines: 4, points: 2, frame: 7 },
      },
    });
    const webgpuSample = sampleWebGlMemory();
    assert.equal(webgpuSample.available, true);
    assert.equal(webgpuSample.geometries, 30);
    assert.equal(webgpuSample.textures, 12);
    assert.equal(webgpuSample.drawCalls, 312);
    assert.equal(webgpuSample.triangles, 245_000);
    assert.equal(webgpuSample.lines, 4);
    assert.equal(webgpuSample.points, 2);

    registerWebGlRendererForPerf({
      info: {
        memory: { geometries: 18, textures: 9 },
        render: { calls: 184, triangles: 98_500, lines: 0, points: 16 },
        programs: [{}, {}],
      },
    });
    const webglSample = sampleWebGlMemory();
    assert.equal(webglSample.available, true);
    assert.equal(webglSample.drawCalls, 184);
    assert.equal(webglSample.triangles, 98_500);
    assert.equal(webglSample.programs, 2);

    registerWebGlRendererForPerf(null);
  });

  it("measureWebGlFrameProfile mede drawCalls, triangles, activeRenderedFrames e cpuDrawSpanMs em WebGPURenderer", async () => {
    const prevRafDescriptor = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
    const prevNow = performance.now.bind(performance);

    let mockNow = 2000;
    const renderInfo = {
      drawCalls: 0,
      triangles: 0,
      frame: 0,
    };

    const origRender = (): void => {
      // Simula tempo de CPU gasto na codificação do frame WebGPU
      mockNow += renderInfo.frame === 1 ? 1.8 : 2.6;
    };

    const mockWebGpuRenderer: WebGlRendererLike = {
      isWebGPURenderer: true,
      backend: { isWebGPUBackend: true, isWebGLBackend: false },
      info: { render: renderInfo },
      render: origRender,
    };

    try {
      registerWebGlRendererForPerf(mockWebGpuRenderer);
      performance.now = () => mockNow;

      let tickIndex = 0;
      setGlobalRequestAnimationFrame((cb) => {
        tickIndex += 1;
        const currentTick = tickIndex;
        queueMicrotask(() => {
          if (currentTick === 1) {
            renderInfo.frame = 1;
            renderInfo.drawCalls = 340;
            renderInfo.triangles = 410_000;
            mockNow = 2010;
            mockWebGpuRenderer.render?.();
            cb(2016);
          } else if (currentTick === 2) {
            // Frame ocioso (frameloop="demand" sem avançar frame nem chamar render)
            mockNow = 2028;
            cb(2032);
          } else if (currentTick === 3) {
            renderInfo.frame = 2;
            renderInfo.drawCalls = 360;
            renderInfo.triangles = 430_000;
            mockNow = 2048;
            mockWebGpuRenderer.render?.();
            cb(2060);
          }
        });
        return currentTick;
      });

      const report = await measureWebGlFrameProfile(50);
      assert.equal(report.available, true);
      assert.equal(report.backend, "webgpu");
      assert.equal(report.activeRenderedFrames, 2);
      assert.equal(report.drawCalls.avg, 350);
      assert.equal(report.drawCalls.max, 360);
      assert.equal(report.triangles.avg, 420_000);
      assert.equal(report.triangles.max, 430_000);
      assert.equal(report.cpuDrawSpanMs.avg, 2.2);
      assert.equal(report.cpuDrawSpanMs.p95, 2.6);
      assert.equal(report.cpuDrawSpanMs.max, 2.6);
      // Método original render deve ser estritamente restaurado
      assert.equal(mockWebGpuRenderer.render, origRender);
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
});
