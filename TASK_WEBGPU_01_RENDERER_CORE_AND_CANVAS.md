# Task 01 — Core WebGPURenderer Factory, R3F v9 Async Integration & Canvases

## Context

- **Repository:** `/Volumes/SSD/Projects/zombicide`
- **Dedicated Git Worktree & Branch:** Create and work inside a dedicated git worktree with branch `feat/webgpu-01-renderer-core` (e.g. `git worktree add ../zombicide-wt-webgpu-01 -b feat/webgpu-01-renderer-core`). Never run `git checkout` on the main worktree.
- **Mandatory Reading Before Coding:** Read `AGENTS.md`, `docs/MASTER_PROMPT.md`, and `apps/web/README.md` (if present).
- **MCPs & Environment:**
  - Use `@Git` for local Git operations, `@codebase-memory-mcp` to locate symbols and impact, `@desktop-commander` for shell/files, and `@Playwright` (always opening your own tab via `browser_tabs`) to visually verify `http://localhost:5173`.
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
- `apps/web/src/visual/renderer/webgpuRenderer.ts` (NEW)
- `apps/web/src/visual/renderer/webgpuRenderer.test.ts` (NEW)
- `apps/web/src/gameTable/GameBoardCanvas.tsx`
- `apps/web/src/Board.tsx`
- `apps/web/src/visual/studio/StudioViewport3D.tsx`
- `apps/web/src/visual/effects/Dice3DCanvas.tsx`
- `apps/web/src/visual/survivors/CharacterPreview.tsx`
- `apps/web/vite.config.ts` (only if `build.target` / `optimizeDeps` adjustments are required for `three/webgpu` bundling)

### Do NOT Touch
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx` (Task 02)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `atmosphereShaders.ts`, `Outskirts*.tsx`, `outskirts*.ts`, `weatherPuddlesMath.ts` (Task 03)
- `apps/web/src/visual/effects/RoomShadows.tsx`, `BoardDecalsLayer.tsx`, `DoorGlowDecals.tsx`, `PortalAura.tsx`, `portalAuraShaders.ts`, `ObjectiveSealAura.tsx`, `objectiveSealShaders.ts`, `EventEffects.tsx`, `eventTrailShaders.ts`, `CombatQuarksEffects.tsx`, `combatQuarksBuilder.ts` (Task 04)
- `apps/web/src/perf/*` and `tests/perf-120fps-benchmark.spec.ts` (Task 05)
- `packages/engine/*`, `apps/server/*`

---

## Detailed Requirements

1. **Create `apps/web/src/visual/renderer/webgpuRenderer.ts`:**
   - Export `type RendererPreference = "auto" | "webgpu" | "webgl"`.
   - Export `type ActiveRendererBackend = "webgpu" | "webgl2" | "unknown"`.
   - Export `resolveRendererPreference(search?: string): RendererPreference`: parses `?renderer=webgpu` or `?renderer=webgl` (case-insensitive), defaulting to `"auto"`.
   - Export `isWebGpuAvailable(): boolean`: safely checks `typeof navigator !== "undefined" && "gpu" in navigator && Boolean(navigator.gpu)`.
   - Export `detectRendererBackend(renderer: unknown): ActiveRendererBackend`: inspects `renderer.backend?.isWebGPUBackend` (returns `"webgpu"`), `renderer.backend?.isWebGLBackend` or `isWebGLRenderer` (returns `"webgl2"`), otherwise `"unknown"`.
   - Export `createVigiliaWebGpuRenderer(options: { canvas: HTMLCanvasElement | OffscreenCanvas; antialias: boolean; shadows?: boolean; toneMapping?: THREE.ToneMapping; toneMappingExposure?: number; preference?: RendererPreference }): Promise<WebGPURenderer>`:
     - Determines `forceWebGL = preference === "webgl" || !isWebGpuAvailable()`.
     - Instantiates `new WebGPURenderer({ canvas, antialias, powerPreference: "high-performance", forceWebGL })`.
     - Configures `toneMapping` (default `THREE.AgXToneMapping`), `toneMappingExposure` (default `1.02`), and `shadowMap.enabled = shadows ?? true`.
     - Calls `await renderer.init()`.
     - If `!forceWebGL` and `renderer.init()` throws (e.g., adapter unavailable or blocked GPU), disposes the failed instance cleanly, logs a single concise `console.warn`, and retries with `forceWebGL: true` so the game never crashes on non-WebGPU environments.
2. **Wire `apps/web/src/gameTable/GameBoardCanvas.tsx`:**
   - Replace the static `glConfig` object with a memoized async `gl` factory passed to R3F `<Canvas>`:
     `gl={async (defaultProps) => createVigiliaWebGpuRenderer({ canvas: defaultProps.canvas, antialias: graphicsQuality === "low", shadows: shadowsEnabled, toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1.02 })}`
   - Ensure `handleCreated` accepts the initialized renderer cleanly without TypeScript errors (R3F v9 types `state.gl` as `THREE.WebGLRenderer`; use a clean narrow type adapter — no `any` or `@ts-ignore`) and passes it to `registerWebGlRendererForPerf(state.gl, state.scene)`.
   - Preserve `frameloop`, `orthographic`, `shadows`, `dpr`, `camera`, `GameLoadingOverlay`, and all props/callbacks unchanged.
3. **Wire Secondary Canvases:**
   - Inspect `Board.tsx`, `StudioViewport3D.tsx`, `Dice3DCanvas.tsx`, and `CharacterPreview.tsx`.
   - Update their `<Canvas gl={...}>` to use `createVigiliaWebGpuRenderer` so the entire web app runs uniformly on `WebGPURenderer` (with automatic WebGL2 fallback).
4. **Verify `apps/web/vite.config.ts`:**
   - Test `npm run build` with `three/webgpu` and `three/tsl` imports. Only add `build: { target: "esnext" }` or `optimizeDeps: { esbuildOptions: { target: "esnext" } }` if Vite/Rollup emits a target/top-level-await warning or error.
5. **Unit Tests (`apps/web/src/visual/renderer/webgpuRenderer.test.ts`):**
   - Test `resolveRendererPreference` (`""`, `"?renderer=webgpu"`, `"?renderer=webgl"`, `"?renderer=WEBGL"`, `"?foo=bar&renderer=webgpu"`, invalid values).
   - Test `detectRendererBackend` with mock WebGPU renderer (`{ backend: { isWebGPUBackend: true } }`), mock WebGPURenderer in WebGL2 fallback (`{ backend: { isWebGLBackend: true } }`), legacy WebGLRenderer (`{ isWebGLRenderer: true }`), and `null`/`undefined`.

---

## Verification Steps

1. Run:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/renderer/webgpuRenderer.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/renderer apps/web/src/gameTable/GameBoardCanvas.tsx apps/web/src/Board.tsx apps/web/src/visual/studio/StudioViewport3D.tsx apps/web/src/visual/effects/Dice3DCanvas.tsx apps/web/src/visual/survivors/CharacterPreview.tsx
   npm run build
   ```
2. Verify there are zero TypeScript errors, zero `oxlint` warnings, and all unit tests pass.
3. Note on isolated runtime testing: Since Tasks 02–04 migrate `SceneEnvironmentAndPost` and custom `ShaderMaterial`s to TSL in parallel worktrees, full in-browser WebGPU gameplay rendering will be validated after consolidating Tasks 01–05; however, verify `npm run build` produces a clean bundle with `three/webgpu` and no missing exports.
4. Commit all changes on branch `feat/webgpu-01-renderer-core` via `@Git` using Conventional Commits (e.g. `feat(webgpu): add WebGPURenderer factory and wire R3F canvases`). Do NOT merge into `main`.
