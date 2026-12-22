# Task 03 — Atmosphere, Outskirts Materials, Puddles & Outskirts Particles in TSL

## Context

- **Repository:** `/Volumes/SSD/Projects/zombicide`
- **Dedicated Git Worktree & Branch:** Create and work inside a dedicated git worktree with branch `feat/webgpu-03-atmosphere-tsl` (e.g. `git worktree add ../zombicide-wt-webgpu-03 -b feat/webgpu-03-atmosphere-tsl`). Never run `git checkout` on the main worktree.
- **Mandatory Reading Before Coding:** Read `AGENTS.md`, `docs/MASTER_PROMPT.md`, and all 8 files listed under Exclusive File Ownership below.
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
- `apps/web/src/visual/effects/atmosphereShaders.ts`
- `apps/web/src/visual/effects/Atmosphere.tsx`
- `apps/web/src/visual/effects/outskirtsMaterials.ts`
- `apps/web/src/visual/effects/OutskirtsRing.tsx`
- `apps/web/src/visual/effects/OutskirtsWindowGlows.tsx`
- `apps/web/src/visual/effects/weatherPuddlesMath.ts`
- `apps/web/src/visual/effects/OutskirtsQuarksVfx.tsx`
- `apps/web/src/visual/effects/outskirtsQuarksBuilder.ts`
- `apps/web/src/visual/effects/atmosphereShaders.test.ts` (NEW)

### Do NOT Touch
- `apps/web/src/visual/renderer/*`, `apps/web/src/gameTable/GameBoardCanvas.tsx`, `apps/web/vite.config.ts` (Task 01)
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`, `tslPostPipeline.*` (Task 02)
- `apps/web/src/visual/effects/RoomShadows.tsx`, `BoardDecalsLayer.tsx`, `DoorGlowDecals.tsx`, `PortalAura.tsx`, `ObjectiveSealAura.tsx`, `EventEffects.tsx`, `CombatQuarksEffects.tsx` (Task 04)
- `apps/web/src/perf/*`, `tests/perf-120fps-benchmark.spec.ts` (Task 05)

---

## Detailed Requirements

1. **`atmosphereShaders.ts` + `Atmosphere.tsx`:**
   - **Outskirts Ground (`createOutskirtsGroundMaterial`):** Replace `MeshStandardMaterial` + `onBeforeCompile` (`patchOutskirtsGroundShader`) with `MeshStandardNodeMaterial` using TSL `positionWorld` for the exact radial vignette, macro noise variation, and dark step-down outside the board bounds.
   - **Fog Veil Layers (`FOG_LAYER_SPECS`):** Replace `<shaderMaterial>` (`VEIL_FRAGMENT_SHADER` with `sampler3D`) with `MeshBasicNodeMaterial` using TSL `texture3D(field, ...)` (or TSL procedural 3D noise `mx_noise_float` if cleaner/faster on WGSL) + `positionWorld` + `uniform(0)` for `uTime` + `layerSeed` + `layerOpacity`. Keep `transparent: true`, `depthWrite: false`, `renderOrder={12}`.
   - **Floating Dust / Embers:** Replace `<points>` + `<shaderMaterial>` (`DUST_VERTEX_SHADER` / `DUST_FRAGMENT_SHADER`, which used `gl_PointSize`) with a WebGPU-safe camera-facing instanced billboard system (`InstancedMesh` or `SpriteNodeMaterial`, 165 instances, 1 draw call, `AdditiveBlending`, `depthWrite: false`) so particles render at their intended size in WebGPU instead of 1px.
   - Preserve exported symbols `Atmosphere`, `FOG_LAYER_SPECS`, `useReducedMotion`, and `useShaderClock` in `Atmosphere.tsx`.
2. **`outskirtsMaterials.ts`:**
   - Replace `installHeightFogShader` (`onBeforeCompile`) by creating/converting to `MeshStandardNodeMaterial` (copying `color`, `roughness`, `metalness`, `bumpMap`, `bumpScale`, `roughnessMap`, `aoMap`, `aoMapIntensity`, `emissive`, `emissiveIntensity`, `toneMapped`, `name`) and applying the exact height-fog blend via TSL `colorNode` / `emissiveNode` using `positionWorld.y` and `OUTSKIRTS_GROUND_Y` (`_groundMist = pow(1.0 - clamp((y - groundY) / 2.2, 0, 1), 1.8) * 0.30` blended toward `vec3(0.018, 0.028, 0.040)`).
3. **`OutskirtsRing.tsx`:**
   - Replace `LIGHT_DECAL_VERTEX_SHADER` / `LIGHT_DECAL_FRAGMENT_SHADER` `ShaderMaterial` with `MeshBasicNodeMaterial` using TSL `attribute("aPhase", "float")`, `attribute("aIntensity", "float")`, `attribute("aColor", "vec3")`, `uv()`, and `uTime = uniform(0)`.
   - Keep `AdditiveBlending`, `transparent: true`, `depthWrite: false`, `toneMapped: false`, `polygonOffset`, and 1 single `InstancedMesh` draw call.
4. **`OutskirtsWindowGlows.tsx`:**
   - Replace `WINDOW_GLOW_VERTEX_SHADER` / `WINDOW_GLOW_FRAGMENT_SHADER` `ShaderMaterial` with `MeshBasicNodeMaterial` using TSL `attribute("aPhase")`, `attribute("aSpeedA")`, `attribute("aSpeedB")`, `texture(map, uv())`, and `uTime = uniform(0)`.
   - Keep `transparent: true`, `depthWrite: false`, `toneMapped: false`, `side: THREE.DoubleSide`, and 1 single `InstancedMesh` draw call.
5. **`weatherPuddlesMath.ts`:**
   - Replace `createPuddleMaterial`'s `MeshStandardMaterial` + `onBeforeCompile` with `MeshStandardNodeMaterial` using TSL `uv()`, `positionWorld.xz`, and `uTime = uniform(0)` for the exact organic puddle edge mask, 3-layer expanding raindrop ripples, `roughnessNode`, `emissiveNode`, and `opacityNode` (with `alphaTest` / `Discard` when mask < 0.01).
6. **`OutskirtsQuarksVfx.tsx` + `outskirtsQuarksBuilder.ts`:**
   - `three.quarks` (`BatchedRenderer`) internally uses WebGL-only `THREE.ShaderMaterial`, which breaks on `WebGPURenderer`.
   - Replace `three.quarks` with a self-contained, zero-allocation-per-frame WebGPU-native instanced billboard particle system using `SpriteNodeMaterial` (or camera-aligned `InstancedMesh` with `MeshBasicNodeMaterial`):
     - **2 draw calls total** (1 for all torch/brazier smoke puffs, 1 for all rising glowing embers).
     - Reuse the existing procedural `createSmokeTexture()` and `createEmberTexture()` canvas textures.
     - Match the exact visual feel: looping upward drift with subtle curl/noise wobble, size-over-life curve, color/alpha fade over life, normal blending for smoke (`renderOrder: 14`), additive un-tonemapped blending for embers (`renderOrder: 15`, triggers selective bloom).
     - Respect `reducedMotion` cleanly.
7. **Unit Tests (`apps/web/src/visual/effects/atmosphereShaders.test.ts`):**
   - Test that `createOutskirtsGroundMaterial`, `createPuddleMaterial`, and the new outskirts particle builder construct valid `NodeMaterial` instances (`isNodeMaterial === true`) without `onBeforeCompile` or `ShaderMaterial`.

---

## Verification Steps

1. Run:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/effects/atmosphereShaders.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects/atmosphereShaders.ts apps/web/src/visual/effects/Atmosphere.tsx apps/web/src/visual/effects/outskirtsMaterials.ts apps/web/src/visual/effects/OutskirtsRing.tsx apps/web/src/visual/effects/OutskirtsWindowGlows.tsx apps/web/src/visual/effects/weatherPuddlesMath.ts apps/web/src/visual/effects/OutskirtsQuarksVfx.tsx apps/web/src/visual/effects/outskirtsQuarksBuilder.ts apps/web/src/visual/effects/atmosphereShaders.test.ts
   npm run build
   ```
2. Confirm via grep that zero occurrences of `ShaderMaterial`, `onBeforeCompile`, or `three.quarks` remain in any of the 8 owned files.
3. Commit all changes on branch `feat/webgpu-03-atmosphere-tsl` via `@Git` using Conventional Commits (e.g. `feat(webgpu): migrate atmosphere, outskirts shaders, puddles, and particles to TSL`). Do NOT merge into `main`.
