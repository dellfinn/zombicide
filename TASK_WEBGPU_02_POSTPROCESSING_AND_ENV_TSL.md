# Task 02 — Native THREE.PostProcessing TSL Pipeline & WebGPU-Safe IBL Environment

## Context

- **Repository:** `/Volumes/SSD/Projects/zombicide`
- **Dedicated Git Worktree & Branch:** Create and work inside a dedicated git worktree with branch `feat/webgpu-02-postprocessing-tsl` (e.g. `git worktree add ../zombicide-wt-webgpu-02 -b feat/webgpu-02-postprocessing-tsl`). Never run `git checkout` on the main worktree.
- **Mandatory Reading Before Coding:** Read `AGENTS.md`, `docs/MASTER_PROMPT.md`, and `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`.
- **MCPs & Environment:**
  - Use `@Git` for local Git operations, `@codebase-memory-mcp` to locate symbols and impact, `@desktop-commander` for shell/files, and `@Playwright` (always opening your own tab via `browser_tabs`) when visually verifying.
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
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`
- `apps/web/src/visual/effects/tslPostPipeline.ts` (NEW)
- `apps/web/src/visual/effects/tslPostPipeline.test.ts` (NEW)

### Do NOT Touch
- `apps/web/src/visual/renderer/*`, `apps/web/src/gameTable/GameBoardCanvas.tsx`, `apps/web/vite.config.ts` (Task 01)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `atmosphereShaders.ts`, `Outskirts*.tsx`, `outskirts*.ts`, `weatherPuddlesMath.ts` (Task 03)
- `apps/web/src/visual/effects/RoomShadows.tsx`, `BoardDecalsLayer.tsx`, `DoorGlowDecals.tsx`, `PortalAura.tsx`, `ObjectiveSealAura.tsx`, `EventEffects.tsx`, `CombatQuarksEffects.tsx` (Task 04)
- `apps/web/src/perf/*`, `tests/perf-120fps-benchmark.spec.ts` (Task 05)

---

## Detailed Requirements

1. **Create `apps/web/src/visual/effects/tslPostPipeline.ts`:**
   - Export pure configuration resolver `resolveTslPostConfig(options: { quality: GraphicsQuality; enableAO: boolean; enableBloom: boolean; enableFilmGrain: boolean })` returning exact parameters matching the current dark-fantasy look:
     - `high`: AO enabled (half-res `resolutionScale: 0.5`, `radius: 0.65`, `samples: 8`, `scale: 1.6`, `distanceFallOff: 0.8`), selective Bloom enabled (`threshold: 1.12`, `strength: 0.62`, `radius: 0.58`), Vignette (`offset: 0.22`, `darkness: 0.58`), Film Grain (`opacity: 0.022`).
     - `medium`: AO disabled, Bloom enabled, Vignette enabled, Film Grain disabled.
     - `low`: Post-processing bypassed (`enabled: false`).
   - Export `createTslPostProcessing(renderer: WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera, config: TslPostConfig): { postProcessing: PostProcessing; dispose: () => void }`:
     - Uses `pass(scene, camera)` from `"three/tsl"`.
     - When `config.enableAO`: configures MRT (`scenePass.setMRT(mrt({ output, normal: normalView }))`), extracts `scenePassColor`, `scenePassDepth`, `scenePassNormal`, computes `ao(scenePassDepth, scenePassNormal, camera)` from `"three/examples/jsm/tsl/display/GTAONode.js"` (with `resolutionScale = 0.5` for 120 FPS performance), and multiplies AO into `scenePassColor`.
     - When `config.enableBloom`: adds selective `bloom(scenePassColor, config.bloomStrength, config.bloomRadius, config.bloomThreshold)` from `"three/examples/jsm/tsl/display/BloomNode.js"`.
     - Applies smooth TSL vignette (`screenUV` radial falloff matching `offset: 0.22, darkness: 0.58`) and optional subtle TSL film grain (`opacity: 0.022`) so dark fog has zero banding.
     - Sets `postProcessing.outputColorTransform = true` (which applies `renderer.toneMapping = THREE.AgXToneMapping` + sRGB output automatically).
   - Export `createProceduralEnvironmentMap(renderer: WebGPURenderer): { envMap: THREE.Texture; dispose: () => void }`:
     - Builds a temporary studio scene containing the exact 4 emissive Lightformer panels currently in `SceneEnvironmentRig` (`#728eb2` top, `#94baf0` cool moon key, `#d9823b` warm torch rim, `#2c241e` ground bounce) using `MeshBasicNodeMaterial` (toneMapped: false) so it renders cleanly on **both** WebGPU and WebGL2 backends of `WebGPURenderer`.
     - Generates the PMREM texture using `PMREMGenerator` from `"three/webgpu"` (`pmrem.fromScene(envScene, 0.04)`), disposes the temporary scene/geometries/materials, and returns `{ envMap, dispose }`.
2. **Refactor `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`:**
   - Remove `@react-three/postprocessing`, `postprocessing`, and `@react-three/drei`'s `<Environment>` / `<Lightformer>` (which rely on WebGL-only `WebGLCubeRenderTarget` and `EffectComposer`).
   - Keep `SceneEnvironmentAndPostProps` and `AdaptiveDprGuard` **100% intact**.
   - Detect whether `gl` is a `WebGPURenderer` (`"isWebGPURenderer" in gl && gl.isWebGPURenderer === true`):
     - On `WebGPURenderer`: mount `WebGpuEnvironmentRig` (sets `scene.environment = envMap` and `scene.environmentIntensity = environmentIntensity` with clean disposal) and `WebGpuPostProcessing` (drives `postProcessing.render()` via `useFrame(..., 1)` taking over R3F's render pass when `config.enabled` is true; when `quality === "low"`, leaves default R3F rendering active with zero overhead).
     - If a legacy `WebGLRenderer` is detected (e.g., before Task 01 is merged), safely no-op the TSL post pass and set a clean hemisphere/PMREM fallback so the branch never crashes during isolated testing.
3. **Unit Tests (`apps/web/src/visual/effects/tslPostPipeline.test.ts`):**
   - Test `resolveTslPostConfig` across `"high"`, `"medium"`, `"low"` and flag overrides (`enableAO: false`, `enableBloom: false`, `enableFilmGrain: false`).
   - Verify exact threshold/intensity parity with the previous `N8AO`/`Bloom`/`Vignette`/`Noise` calibration.

---

## Verification Steps

1. Run:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/effects/tslPostPipeline.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx apps/web/src/visual/effects/tslPostPipeline.ts apps/web/src/visual/effects/tslPostPipeline.test.ts
   npm run build
   ```
2. Confirm zero TypeScript errors, zero `oxlint` warnings, and zero references to `@react-three/postprocessing` or `EffectComposer` remaining in `SceneEnvironmentAndPost.tsx`.
3. Commit all changes on branch `feat/webgpu-02-postprocessing-tsl` via `@Git` using Conventional Commits (e.g. `feat(webgpu): migrate post-processing and IBL environment to TSL`). Do NOT merge into `main`.
