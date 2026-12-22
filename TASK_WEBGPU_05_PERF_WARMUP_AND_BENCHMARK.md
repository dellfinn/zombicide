# Task 05 — WebGPU Shader Warmup, Dual-Backend Telemetry & 120 FPS Benchmark Suite

## Context

- **Repository:** `/Volumes/SSD/Projects/zombicide`
- **Dedicated Git Worktree & Branch:** Create and work inside a dedicated git worktree with branch `feat/webgpu-05-perf-and-benchmark` (e.g. `git worktree add ../zombicide-wt-webgpu-05 -b feat/webgpu-05-perf-and-benchmark`). Never run `git checkout` on the main worktree.
- **Mandatory Reading Before Coding:** Read `AGENTS.md`, `docs/MASTER_PROMPT.md`, and all 5 files listed under Exclusive File Ownership below.
- **MCPs & Environment:**
  - Use `@Git` for local Git operations, `@codebase-memory-mcp` to locate symbols and impact, `@desktop-commander` for shell/files, and `@Playwright` (always opening your own tab via `browser_tabs`) when running benchmarks.
  - Prefix shell commands with `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
  - Validate with `npm run build`, `node --test`, and `npx oxlint --deny-warnings --format=agent`.
  - Never add `oxlint-disable`, `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, or `any`.
  - Commit with Conventional Commits via `@Git`, preserving unrelated local changes, with no auto-merge to `main` and no force push.

---

## Shared Contract (Identical Across Tasks 01–05)

1. **Installed Stack (`three@0.180.0`, `@react-three/fiber@^9.4.0`, `vite@^7.1.0`):**
   - Import `WebGPURenderer`, `PostProcessing`, `PMREMGenerator`, `MeshBasicNodeMaterial`, `MeshStandardNodeMaterial`, `PointsNodeMaterial`, `SpriteNodeMaterial` from `"three/webgpu"`.
   - Import TSL nodes (`Fn`, `uniform`, `attribute`, `uv`, `positionLocal`, `positionWorld`, `modelWorldMatrix`, `texture`, `texture3D`, `float`, `vec2`, `vec3`, `vec4`, `color`, `mix`, `smoothstep`, `clamp`, `Discard`, `sin`, `cos`, `pow`, `exp`, `length`, `abs`, `fract`, `floor`, `dot`, `atan`, `pass`, `mrt`, `output`, `normalView`, etc.) from `"three/tsl"`.
   - Import TSL post-processing nodes from `"three/examples/jsm/tsl/display/BloomNode.js"` (`bloom`) and `"three/examples/jsm/tsl/display/GTAONode.js"` (`ao`).
2. **Renderer Architecture & Backend Detection:**
   - Primary renderer is `THREE.WebGPURenderer` initialized asynchronously via `await renderer.init()` inside R3F v9's `gl` factory prop.
   - `WebGPURenderer` natively supports **both** WebGPU (default when `navigator.gpu` is available) and WebGL2 fallback (`forceWebGL: true`), executing the exact same TSL `NodeMaterial` and `THREE.PostProcessing` graph on both backends.
   - URL query override: `?renderer=webgpu` (prefer WebGPU), `?renderer=webgl` (`forceWebGL: true`), default `"auto"` (WebGPU with automatic WebGL2 fallback on init error or missing `navigator.gpu`).
   - Backend detection duck-type: `(gl as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend === true` -> `"webgpu"`, else `"webgl2"`.
3. **Shader, Particle & Material Rules (TSL-First):**
   - Zero `THREE.ShaderMaterial` and zero `material.onBeforeCompile` in runtime scene components.
   - Zero `three.quarks` `BatchedRenderer` (uses WebGL-only `ShaderMaterial`) in runtime scene components — replace with TSL-compatible `InstancedMesh` / `SpriteNodeMaterial` billboard particle systems.
   - **WebGPU 1px Point Size Limit:** WGSL fixes `point-list` primitives to 1px (`gl_PointSize` does not exist). Any particle system with size > 1px must use camera-facing `InstancedMesh` quads or `SpriteNodeMaterial` billboards.
   - Update TSL time uniforms via `useFrame` (`uTime.value = ...`), never `material.onBeforeRender`.
4. **Preserved Public Interfaces Across Tasks:**
   - `Atmosphere.tsx` preserves exports: `Atmosphere`, `FOG_LAYER_SPECS`, `useReducedMotion`, `useShaderClock`.
   - `SceneEnvironmentAndPost.tsx` preserves `SceneEnvironmentAndPostProps` (`quality`, `environmentIntensity`, `enableBloom`, `enableAO`, `enableFilmGrain`).
   - `runtimeMetrics.ts` preserves all existing exported functions and adds `getRendererBackend(): "webgpu" | "webgl2" | "unknown"`.
   - `shaderWarmup.ts` preserves `warmupBoardShaders(gl, scene, camera, options)`.
5. **Visual & Performance Non-Regression:**
   - Preserve 100% of the dark-fantasy aesthetic: shadows, AO, selective bloom, AgX tone mapping, vignette, film grain, fog, puddles, torches, runes, sparks, and lighting mood.
   - Maintain or beat the WebGL2 120 FPS baseline on `main` (`7d00beb`): 385 draw calls avg, 2.24 ms CPU draw span avg, 3 PointLights, 0 jank frames >16ms/>50ms.

---

## Exclusive File Ownership

### Allowed to Create / Modify
- `apps/web/src/perf/shaderWarmup.ts`
- `apps/web/src/perf/runtimeMetrics.ts`
- `apps/web/src/perf/runtimeMetrics.test.ts`
- `apps/web/src/perf/renderProfiler.ts`
- `tests/perf-120fps-benchmark.spec.ts`

### Do NOT Touch
- `apps/web/src/visual/renderer/*`, `apps/web/src/gameTable/GameBoardCanvas.tsx`, `apps/web/vite.config.ts` (Task 01)
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`, `tslPostPipeline.*` (Task 02)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `atmosphereShaders.ts`, `Outskirts*.tsx`, `outskirts*.ts`, `weatherPuddlesMath.ts` (Task 03)
- `apps/web/src/visual/effects/RoomShadows.tsx`, `BoardDecalsLayer.tsx`, `DoorGlowDecals.tsx`, `PortalAura.tsx`, `ObjectiveSealAura.tsx`, `EventEffects.tsx`, `CombatQuarksEffects.tsx` (Task 04)

---

## Detailed Requirements

1. **`apps/web/src/perf/shaderWarmup.ts`:**
   - Remove the GLSL `THREE.ShaderMaterial` warmup dummy mesh. Replace with a lightweight `MeshBasicNodeMaterial` from `"three/webgpu"` when running on `WebGPURenderer` (or `MeshBasicMaterial` fallback on legacy `WebGLRenderer`).
   - Support async pipeline compilation: if `typeof gl.compileAsync === "function"`, await `gl.compileAsync(scene, camera)` (guarded with `isCancelled()` and `try/catch`); otherwise call `gl.compile(scene, camera)`.
   - Keep the exact `warmupBoardShaders(gl, scene, camera, options)` export and return type (`ShaderWarmupResult`).
2. **`apps/web/src/perf/runtimeMetrics.ts`:**
   - Extend `WebGlRendererLike` to also accept `WebGPURenderer` shape (`isWebGPURenderer?: boolean`, `backend?: { isWebGPUBackend?: boolean; isWebGLBackend?: boolean }`, `info?: { render?: { drawCalls?: number; calls?: number; triangles?: number; lines?: number; points?: number; frame?: number }; memory?: { geometries?: number; textures?: number } }`).
   - Export `type RendererBackendKind = "webgpu" | "webgl2" | "unknown"` and `getRendererBackend(): RendererBackendKind`.
   - Update `sampleWebGlMemory()` to read `info.render.drawCalls ?? info.render.calls ?? 0` so both `WebGPURenderer` (`info.render.drawCalls`) and `WebGLRenderer` (`info.render.calls`) report accurately.
   - Update `measureWebGlFrameProfile(durationMs = 1500)`:
     - When a WebGL2 context is available (legacy `WebGLRenderer` or `WebGPURenderer` in `forceWebGL` mode), keep the exact WebGL2 call interception.
     - When running on `WebGPURenderer` with WebGPU backend (`getRendererBackend() === "webgpu"`), sample per-frame `renderer.info.render` (`drawCalls`, `triangles`, `frame`) and measure per-frame CPU render span cleanly across `requestAnimationFrame` ticks for `durationMs` so `profile.available` is `true` and reports real WebGPU draw calls, triangles, active rendered frames, and CPU span!
     - Add optional `backend?: RendererBackendKind` field to `WebGlFrameProfileReport`.
3. **`apps/web/src/perf/renderProfiler.ts`:**
   - Expose `getRendererBackend: () => RendererBackendKind` on `VigiliaPerfApi` and `window.__vigiliaPerf`.
4. **`apps/web/src/perf/runtimeMetrics.test.ts`:**
   - Add unit tests verifying:
     - `getRendererBackend()` returns `"webgpu"`, `"webgl2"`, and `"unknown"` correctly for mock `WebGPURenderer`, WebGL2 fallback `WebGPURenderer`, legacy `WebGLRenderer`, and `null`.
     - `sampleWebGlMemory()` reads `drawCalls` on `WebGPURenderer` and `calls` on `WebGLRenderer`.
     - `measureWebGlFrameProfile()` produces valid `available: true` stats on a mock `WebGPURenderer` (with simulated `requestAnimationFrame` & `performance.now`).
5. **`tests/perf-120fps-benchmark.spec.ts`:**
   - Record the consolidated WebGL2 `main` (`7d00beb`) baseline alongside the original pre-optimization baseline so the benchmark table compares **WebGPU vs. WebGL2 optimized (`385 draw calls`, `2.24 ms CPU span`, `3 PointLights`)**.
   - Collect console errors (`page.on("console", ...)` filtering `type === "error"` for WGSL/WebGPU/shader errors) and assert zero WGSL/shader errors.
   - Read and log `perf.getRendererBackend()` in the benchmark output and JSON attachment.
   - Support `PERF_ASSERT_WEBGPU=1` (asserts `backend === "webgpu"` on WebGPU-capable hosts like Mac M4 Chrome) and preserve `PERF_ASSERT_120_TARGETS=1` (draw calls < 600, PointLights <= 5, CPU draw span < 5.0 ms, jank >50ms === 0).
   - Ensure Chrome launch flags on macOS include `--enable-unsafe-webgpu` only if needed (Chrome on macOS Apple Silicon enables WebGPU by default; keep `--use-gl=angle --use-angle=metal --ignore-gpu-blocklist`).

---

## Verification Steps

1. Run:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/perf/runtimeMetrics.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/perf/shaderWarmup.ts apps/web/src/perf/runtimeMetrics.ts apps/web/src/perf/runtimeMetrics.test.ts apps/web/src/perf/renderProfiler.ts tests/perf-120fps-benchmark.spec.ts
   npm run build
   ```
2. Verify all unit tests pass, zero `oxlint` warnings, and `npm run build` succeeds cleanly.
3. Commit all changes on branch `feat/webgpu-05-perf-and-benchmark` via `@Git` using Conventional Commits (e.g. `feat(webgpu): adapt shader warmup, perf telemetry, and 120fps benchmark for WebGPU`). Do NOT merge into `main`.
