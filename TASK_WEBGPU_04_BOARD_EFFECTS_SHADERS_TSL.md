# Task 04 — Board Gameplay VFX, Seals, Decals & Combat Particles in TSL

## Context

- **Repository:** `/Volumes/SSD/Projects/zombicide`
- **Dedicated Git Worktree & Branch:** Create and work inside a dedicated git worktree with branch `feat/webgpu-04-board-vfx-tsl` (e.g. `git worktree add ../zombicide-wt-webgpu-04 -b feat/webgpu-04-board-vfx-tsl`). Never run `git checkout` on the main worktree.
- **Mandatory Reading Before Coding:** Read `AGENTS.md`, `docs/MASTER_PROMPT.md`, and all files listed under Exclusive File Ownership below.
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
- `apps/web/src/visual/effects/RoomShadows.tsx`
- `apps/web/src/visual/effects/BoardDecalsLayer.tsx`
- `apps/web/src/visual/effects/DoorGlowDecals.tsx`
- `apps/web/src/visual/effects/PortalAura.tsx`
- `apps/web/src/visual/effects/portalAuraShaders.ts`
- `apps/web/src/visual/effects/ObjectiveSealAura.tsx`
- `apps/web/src/visual/effects/objectiveSealShaders.ts`
- `apps/web/src/visual/effects/EventEffects.tsx`
- `apps/web/src/visual/effects/eventTrailShaders.ts`
- `apps/web/src/visual/effects/CombatQuarksEffects.tsx`
- `apps/web/src/visual/effects/combatQuarksBuilder.ts`
- `apps/web/src/visual/effects/boardVfxTsl.test.ts` (NEW)

### Do NOT Touch
- `apps/web/src/visual/renderer/*`, `apps/web/src/gameTable/GameBoardCanvas.tsx`, `apps/web/vite.config.ts` (Task 01)
- `apps/web/src/visual/effects/SceneEnvironmentAndPost.tsx`, `tslPostPipeline.*` (Task 02)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `atmosphereShaders.ts`, `Outskirts*.tsx`, `outskirts*.ts`, `weatherPuddlesMath.ts` (Task 03)
- `apps/web/src/perf/*`, `tests/perf-120fps-benchmark.spec.ts` (Task 05)

---

## Detailed Requirements

1. **`RoomShadows.tsx`:**
   - Replace `ShaderMaterial` with `MeshBasicNodeMaterial` using TSL `attribute("aDarkness", "float")`, `attribute("aLocalRect", "vec4")`, `positionLocal`, and `uTime = uniform(0)`.
   - Replicate the exact wisps/cloud shading (`cool = mix(vec3(0.004, 0.005, 0.009), vec3(0.020, 0.028, 0.040), cloud * 0.72)` and `opacity = aDarkness * (0.82 + 0.08 * wisp)`), discarding when `aDarkness <= 0.002`.
   - Keep the single `InstancedMesh` draw call and `THREE.MathUtils.damp` fade animation intact.
2. **`BoardDecalsLayer.tsx`:**
   - Replace `createBoardDecalInstancedMaterial`'s `MeshStandardMaterial` + `onBeforeCompile` with `MeshStandardNodeMaterial` using TSL `attribute("aDecalOpacity", "float")` multiplied into `opacityNode` (alongside the decal `map` alpha).
   - Keep `receiveShadow = true`, `castShadow = false`, `polygonOffset`, and 1 `InstancedMesh` per decal kind.
3. **`DoorGlowDecals.tsx`:**
   - Replace `ShaderMaterial` with `MeshBasicNodeMaterial` using TSL `attribute("aIntensity", "float")`, `attribute("aPhase", "float")`, `uv()`, `uColor = uniform(new THREE.Color(DOOR_GLOW_COLOR))`, `uTime = uniform(0)`, and `uFlickerEnabled = uniform(1)`.
   - Keep `AdditiveBlending`, `transparent: true`, `depthWrite: false`, `toneMapped: false`, `side: THREE.DoubleSide`, and 1 `InstancedMesh` draw call.
4. **`PortalAura.tsx` + `portalAuraShaders.ts`:**
   - Migrate all 4 `ShaderMaterial`s (ground seal, smoke billboard A, smoke billboard B, rising sparks) to TSL `NodeMaterial`:
     - Ground seal + smoke billboards -> `MeshBasicNodeMaterial` with `uTime = uniform(0)` updated in `useFrame` (replace `onBeforeRender={tick}`).
     - Rising sparks -> replace `<points>` + `gl_PointSize` with a WebGPU-safe instanced billboard / `SpriteNodeMaterial` system so sparks render at their proper glowing size on WebGPU.
   - Preserve `PortalAuraProps` and all visual palettes (`red`, `blue`, `green`, `necromancer`, `active`/`inactive`).
5. **`ObjectiveSealAura.tsx` + `objectiveSealShaders.ts`:**
   - Migrate both `ShaderMaterial`s (objective ground seal + rising sparks) to TSL `MeshBasicNodeMaterial` + WebGPU-safe instanced billboard / `SpriteNodeMaterial` sparks with `useFrame` time update.
   - Preserve `ObjectiveSealAuraProps`, texture loading cache, and highlight pulses.
6. **`EventEffects.tsx` + `eventTrailShaders.ts`:**
   - Migrate the projectile/wave `Arc` tube `ShaderMaterial` to `MeshBasicNodeMaterial` with `uHead = uniform(0)` updated in `useFrame`, `AdditiveBlending`, `toneMapped: false`, `transparent: true`, `depthWrite: false`.
   - Preserve `EVENT_LIGHT_POOL_SIZE`, `EventEffectsLayer`, and `useBoardEffects` exports.
7. **`CombatQuarksEffects.tsx` + `combatQuarksBuilder.ts`:**
   - `three.quarks` (`BatchedRenderer`) uses WebGL-only `THREE.ShaderMaterial` and will fail on `WebGPURenderer`.
   - Replace `three.quarks` with a lightweight WebGPU-native TSL instanced billboard particle burst system (2 `InstancedMesh` draw calls per active burst: 1 for sparks, 1 for smoke/dust cloud) reusing `createProceduralSparkTexture()` and `createProceduralCloudTexture()` and honoring every `CombatVfxPreset` (`resolveCombatVfxPreset`).
   - Preserve `CombatQuarksEffects`, `CombatQuarksEffectsProps`, and `resolveCombatVfxPreset` exports.
8. **Unit Tests (`apps/web/src/visual/effects/boardVfxTsl.test.ts`):**
   - Test that the TSL material factories for `DoorGlowDecals`, `PortalAura`, `ObjectiveSealAura`, `EventEffects` trail, and `CombatQuarksEffects` construct valid `NodeMaterial` instances (`isNodeMaterial === true`) and preserve pure helper math (`computeDoorGlowPhase`, `buildDoorGlowInstances`, `resolveCombatVfxPreset`).

---

## Verification Steps

1. Run:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   node --test apps/web/src/visual/effects/boardVfxTsl.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects/RoomShadows.tsx apps/web/src/visual/effects/BoardDecalsLayer.tsx apps/web/src/visual/effects/DoorGlowDecals.tsx apps/web/src/visual/effects/PortalAura.tsx apps/web/src/visual/effects/portalAuraShaders.ts apps/web/src/visual/effects/ObjectiveSealAura.tsx apps/web/src/visual/effects/objectiveSealShaders.ts apps/web/src/visual/effects/EventEffects.tsx apps/web/src/visual/effects/eventTrailShaders.ts apps/web/src/visual/effects/CombatQuarksEffects.tsx apps/web/src/visual/effects/combatQuarksBuilder.ts apps/web/src/visual/effects/boardVfxTsl.test.ts
   npm run build
   ```
2. Confirm via grep that zero occurrences of `ShaderMaterial`, `onBeforeCompile`, or `three.quarks` remain in any of the owned files.
3. Commit all changes on branch `feat/webgpu-04-board-vfx-tsl` via `@Git` using Conventional Commits (e.g. `feat(webgpu): migrate board VFX shaders, seals, decals, and combat particles to TSL`). Do NOT merge into `main`.
