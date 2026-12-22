import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectRendererBackend, resolveRendererPreference } from "./webgpuRenderer.ts";

describe("resolveRendererPreference", () => {
  it("defaults to auto for empty or missing query parameters", () => {
    assert.equal(resolveRendererPreference(""), "auto");
    assert.equal(resolveRendererPreference("?"), "auto");
    assert.equal(resolveRendererPreference("?foo=bar"), "auto");
  });

  it("parses webgpu and webgl preferences case-insensitively", () => {
    assert.equal(resolveRendererPreference("?renderer=webgpu"), "webgpu");
    assert.equal(resolveRendererPreference("?renderer=webgl"), "webgl");
    assert.equal(resolveRendererPreference("?renderer=WEBGL"), "webgl");
    assert.equal(resolveRendererPreference("?renderer=WebGPU"), "webgpu");
    assert.equal(resolveRendererPreference("?foo=bar&renderer=webgpu"), "webgpu");
  });

  it("falls back to auto for invalid renderer query values", () => {
    assert.equal(resolveRendererPreference("?renderer=auto"), "auto");
    assert.equal(resolveRendererPreference("?renderer=vulkan"), "auto");
    assert.equal(resolveRendererPreference("?renderer="), "auto");
  });
});

describe("detectRendererBackend", () => {
  it("detects WebGPU backend", () => {
    assert.equal(detectRendererBackend({ backend: { isWebGPUBackend: true } }), "webgpu");
  });

  it("detects WebGPURenderer running in WebGL2 fallback mode", () => {
    assert.equal(detectRendererBackend({ backend: { isWebGLBackend: true } }), "webgl2");
  });

  it("detects legacy WebGLRenderer", () => {
    assert.equal(detectRendererBackend({ isWebGLRenderer: true }), "webgl2");
  });

  it("returns unknown for null, undefined, or unrecognized values", () => {
    assert.equal(detectRendererBackend(null), "unknown");
    assert.equal(detectRendererBackend(Reflect.get({}, "missing")), "unknown");
    assert.equal(detectRendererBackend({}), "unknown");
    assert.equal(detectRendererBackend("webgl2"), "unknown");
  });
});
