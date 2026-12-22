import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import ts from "typescript";
import { DEFAULT_TILE_SIZE } from "./types.ts";

interface NodeModuleLoaderApi {
  registerHooks(hooks: {
    resolve(
      specifier: string,
      context: { parentURL?: string },
      nextResolve: (specifier: string, context: unknown) => unknown,
    ): unknown;
    load(
      url: string,
      context: unknown,
      nextLoad: (url: string, context: unknown) => unknown,
    ): unknown;
  }): void;
}

function isNodeModuleLoaderApi(value: unknown): value is NodeModuleLoaderApi {
  return (
    typeof value === "object" &&
    value !== null &&
    "registerHooks" in value &&
    typeof value.registerHooks === "function"
  );
}

const nodeModuleSpecifier = "node:module";
const rawNodeModule: unknown = await import(nodeModuleSpecifier);
if (!isNodeModuleLoaderApi(rawNodeModule)) {
  throw new Error("node:module loader API unavailable");
}

rawNodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@react-three/fiber") {
      return {
        url: "data:text/javascript,export const useFrame=()=>{};export const useThree=()=>()=>{};",
        shortCircuit: true,
      };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      typeof context.parentURL === "string" &&
      context.parentURL.startsWith("file://")
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      for (const ext of [".ts", ".tsx"]) {
        const candidate = resolve(parentDir, `${specifier}${ext}`);
        if (existsSync(candidate)) {
          return nextResolve(`${specifier}${ext}`, context);
        }
      }
      const indexTs = resolve(parentDir, specifier, "index.ts");
      if (existsSync(indexTs)) {
        return nextResolve(`${specifier}/index.ts`, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("data:text/javascript,")) {
      return {
        format: "module",
        source: url.slice("data:text/javascript,".length),
        shortCircuit: true,
      };
    }
    if (
      url.endsWith(".webp") ||
      url.endsWith(".png") ||
      url.endsWith(".svg") ||
      url.endsWith(".glsl") ||
      url.endsWith(".css")
    ) {
      return {
        format: "module",
        source: 'export default "";',
        shortCircuit: true,
      };
    }
    if (url.endsWith(".tsx")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      const transpiled = ts.transpileModule(source, {
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
        },
      });
      return {
        format: "module",
        source: transpiled.outputText,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { createRoomShadowsMaterial } = await import("./RoomShadows.tsx");
const { createBoardDecalInstancedMaterial } = await import("./BoardDecalsLayer.tsx");
const {
  DOOR_GLOW_COLOR,
  DOOR_GLOW_OPEN_INTENSITY,
  DOOR_GLOW_CLOSED_INTENSITY,
  buildDoorGlowInstances,
  computeDoorGlowPhase,
  createDoorGlowMaterial,
} = await import("./DoorGlowDecals.tsx");
const { createPortalSealMaterial, createPortalSmokeMaterial, createPortalSparksMaterial } =
  await import("./portalAuraShaders.ts");
const { createObjectiveSealMaterial, createObjectiveSparksMaterial } =
  await import("./objectiveSealShaders.ts");
const { createEventTrailMaterial } = await import("./eventTrailShaders.ts");
const { buildCombatBurstLayer, createCombatParticleMaterial } =
  await import("./combatQuarksBuilder.ts");
const { resolveCombatVfxPreset } = await import("./combatVfxPresets.ts");

describe("Board VFX TSL NodeMaterial factories", () => {
  it("constructs valid NodeMaterial instances for RoomShadows and BoardDecalsLayer", () => {
    const roomHandles = createRoomShadowsMaterial();
    assert.equal(roomHandles.material.isNodeMaterial, true);
    assert.equal(roomHandles.material.transparent, true);
    assert.equal(roomHandles.material.depthWrite, false);
    roomHandles.timeUniform.value = 1.5;
    assert.equal(roomHandles.timeUniform.value, 1.5);
    roomHandles.material.dispose();

    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const decalMat = createBoardDecalInstancedMaterial("blood_stain", tex);
    assert.equal(decalMat.isNodeMaterial, true);
    assert.equal(decalMat.transparent, true);
    assert.equal(decalMat.depthWrite, false);
    assert.equal(decalMat.polygonOffset, true);
    assert.ok(decalMat.opacityNode !== null);
    decalMat.dispose();
    tex.dispose();
  });

  it("constructs valid DoorGlowDecals NodeMaterial and preserves pure helper math", () => {
    const handles = createDoorGlowMaterial();
    assert.equal(handles.material.isNodeMaterial, true);
    assert.equal(handles.material.blending, THREE.AdditiveBlending);
    assert.equal(handles.material.transparent, true);
    assert.equal(handles.material.depthWrite, false);
    assert.equal(handles.material.toneMapped, false);
    assert.equal(handles.material.side, THREE.DoubleSide);
    handles.timeUniform.value = 2.25;
    handles.flickerEnabledUniform.value = 0;
    assert.equal(handles.timeUniform.value, 2.25);
    assert.equal(handles.flickerEnabledUniform.value, 0);
    handles.material.dispose();

    const phaseA = computeDoorGlowPhase("door-alpha");
    const phaseA2 = computeDoorGlowPhase("door-alpha");
    const phaseB = computeDoorGlowPhase("door-beta");
    assert.equal(phaseA, phaseA2);
    assert.notEqual(phaseA, phaseB);
    assert.ok(phaseA >= 0 && phaseA < Math.PI * 2);

    const instances = buildDoorGlowInstances(
      [
        { doorId: "d1", state: "open", placement: { position: [1, 0, 2] } },
        { doorId: "d2", state: "closed", placement: { position: [-2, 0, 3] } },
      ],
      DEFAULT_TILE_SIZE,
    );
    assert.equal(instances.length, 2);
    assert.equal(instances[0].intensity, DOOR_GLOW_OPEN_INTENSITY);
    assert.equal(instances[1].intensity, DOOR_GLOW_CLOSED_INTENSITY);
    assert.equal(DOOR_GLOW_COLOR, "#ff9340");
  });

  it("constructs valid PortalAura TSL NodeMaterials for seal, smoke, and SpriteNodeMaterial sparks", () => {
    const tex = new THREE.DataTexture(new Uint8Array([255, 128, 64, 255]), 1, 1);

    const sealActive = createPortalSealMaterial({
      sealMap: tex,
      active: true,
      useNative: true,
      sealTint: "#ff642c",
      glowColor: "#e83a14",
    });
    assert.equal(sealActive.material.isNodeMaterial, true);
    assert.equal(sealActive.material.blending, THREE.AdditiveBlending);

    const sealProcInactive = createPortalSealMaterial({
      sealMap: null,
      active: false,
      useNative: false,
      sealTint: "#6e6462",
      glowColor: "#261e1d",
    });
    assert.equal(sealProcInactive.material.isNodeMaterial, true);
    assert.equal(sealProcInactive.material.blending, THREE.NormalBlending);

    const smoke = createPortalSmokeMaterial({
      phase: 3.7,
      smokeBaseColor: "#ff5c33",
      smokeTipColor: "#9e261b",
    });
    assert.equal(smoke.material.isNodeMaterial, true);
    assert.equal(smoke.material.blending, THREE.AdditiveBlending);

    const sparks = createPortalSparksMaterial({
      radiusMin: 0.12,
      radiusMax: 0.54,
      riseHeight: 1.52,
      scaleFactor: 1,
      sparkCoreColor: "#ffd480",
      sparkEdgeColor: "#ff4b1f",
    });
    assert.equal(sparks.material.isNodeMaterial, true);
    assert.equal(sparks.material.isSpriteNodeMaterial, true);
    assert.equal(sparks.material.blending, THREE.AdditiveBlending);

    sealActive.material.dispose();
    sealProcInactive.material.dispose();
    smoke.material.dispose();
    sparks.material.dispose();
    tex.dispose();
  });

  it("constructs valid ObjectiveSealAura TSL NodeMaterials for seal and SpriteNodeMaterial sparks", () => {
    const tex = new THREE.DataTexture(new Uint8Array([80, 180, 255, 255]), 1, 1);

    const seal = createObjectiveSealMaterial({
      sealMap: tex,
      active: true,
      useNative: true,
      highlighted: true,
      sealTint: "#58b8ff",
      glowColor: "#2c6ec9",
    });
    assert.equal(seal.material.isNodeMaterial, true);
    assert.equal(seal.highlightUniform.value, 1);

    const sparks = createObjectiveSparksMaterial({
      radiusMin: 0.14,
      radiusMax: 0.52,
      riseHeight: 1.28,
      scaleFactor: 1,
      highlighted: false,
      sparkCoreColor: "#d9f4ff",
      sparkEdgeColor: "#3a95ff",
    });
    assert.equal(sparks.material.isNodeMaterial, true);
    assert.equal(sparks.material.isSpriteNodeMaterial, true);
    assert.equal(sparks.highlightUniform.value, 0);

    seal.material.dispose();
    sparks.material.dispose();
    tex.dispose();
  });

  it("constructs valid EventEffects trail NodeMaterial", () => {
    const trail = createEventTrailMaterial();
    assert.equal(trail.material.isNodeMaterial, true);
    assert.equal(trail.material.blending, THREE.AdditiveBlending);
    assert.equal(trail.material.toneMapped, false);
    assert.equal(trail.material.transparent, true);
    assert.equal(trail.material.depthWrite, false);
    trail.headUniform.value = 0.65;
    assert.equal(trail.headUniform.value, 0.65);
    trail.material.dispose();
  });

  it("constructs valid CombatQuarksEffects SpriteNodeMaterial, instanced burst layers, and preserves presets", () => {
    const killPreset = resolveCombatVfxPreset("kill");
    const wavePreset = resolveCombatVfxPreset("wave");
    assert.equal(killPreset.kind, "kill");
    assert.equal(killPreset.sparks.additive, true);
    assert.equal(wavePreset.sparks.emitterShape, "cone");

    const sparkMat = createCombatParticleMaterial({ map: null, additive: true });
    const cloudMat = createCombatParticleMaterial({ map: null, additive: false });
    assert.equal(sparkMat.isNodeMaterial, true);
    assert.equal(sparkMat.isSpriteNodeMaterial, true);
    assert.equal(sparkMat.blending, THREE.AdditiveBlending);
    assert.equal(sparkMat.toneMapped, false);

    assert.equal(cloudMat.isNodeMaterial, true);
    assert.equal(cloudMat.isSpriteNodeMaterial, true);
    assert.equal(cloudMat.blending, THREE.NormalBlending);
    assert.equal(cloudMat.toneMapped, true);

    const burst = buildCombatBurstLayer({
      layer: wavePreset.sparks,
      origins: [
        [0, 0, 0],
        [2, 0, -1],
      ],
      elevationY: wavePreset.elevationY,
      material: sparkMat,
      name: "test-wave-sparks",
    });
    assert.equal(burst.mesh.count, wavePreset.sparks.count * 2);
    burst.update(0.016);
    burst.update(2.0);
    burst.dispose();
    sparkMat.dispose();
    cloudMat.dispose();
  });
});
