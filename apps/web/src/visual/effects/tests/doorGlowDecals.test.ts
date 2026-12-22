import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { DEFAULT_TILE_SIZE, getTileScaleRatio } from "../../boardScale.ts";

interface NodeModuleLoaderApi {
  registerHooks(hooks: {
    resolve(
      specifier: string,
      context: unknown,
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
const nodeModule = rawNodeModule;

nodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@react-three/fiber") {
      return {
        url: "data:text/javascript,export const useFrame=()=>{};",
        shortCircuit: true,
      };
    }
    if (specifier === "./types") {
      return nextResolve("./types.ts", context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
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

const {
  DOOR_GLOW_CLOSED_INTENSITY,
  DOOR_GLOW_CLOSED_RADIUS,
  DOOR_GLOW_COLOR,
  DOOR_GLOW_LOCKED_INTENSITY,
  DOOR_GLOW_OPEN_INTENSITY,
  DOOR_GLOW_OPEN_RADIUS,
  DOOR_GLOW_SURFACE_Y,
  buildDoorGlowInstances,
  computeDoorGlowPhase,
} = await import("../DoorGlowDecals.tsx");

describe("DoorGlowDecals pure helpers & instancing invariants", () => {
  it("maps every door (not capped at 4) and preserves open/closed/locked intensity tiers", () => {
    const doors = [
      { doorId: "door-1", state: "open" as const, placement: { position: [1, 0, 2] as const } },
      { doorId: "door-2", state: "closed" as const, placement: { position: [3, 0, -1] as const } },
      { doorId: "door-3", state: "locked" as const, placement: { position: [-2, 0, 4] as const } },
      { doorId: "door-4", state: "open" as const, placement: { position: [5, 0, 5] as const } },
      { doorId: "door-5", state: "closed" as const, placement: { position: [-4, 0, -3] as const } },
      { doorId: "door-6", state: "open" as const, placement: { position: [0, 0, -6] as const } },
    ];

    const instances = buildDoorGlowInstances(doors, DEFAULT_TILE_SIZE);
    assert.equal(instances.length, 6, "all doors should receive glow decals without slicing to 4");

    const openInst = instances[0];
    const closedInst = instances[1];
    const lockedInst = instances[2];

    assert.equal(openInst.intensity, DOOR_GLOW_OPEN_INTENSITY);
    assert.equal(closedInst.intensity, DOOR_GLOW_CLOSED_INTENSITY);
    assert.equal(lockedInst.intensity, DOOR_GLOW_LOCKED_INTENSITY);
    assert.ok(
      openInst.intensity > closedInst.intensity,
      "open doors must glow brighter than closed doors",
    );
    assert.ok(
      closedInst.intensity > lockedInst.intensity,
      "closed doors should glow slightly brighter than locked doors",
    );
    assert.ok(openInst.radius > closedInst.radius, "open doors should cast a wider floor halo");
    assert.deepEqual(openInst.position, [1, DOOR_GLOW_SURFACE_Y, 2]);
  });

  it("scales glow radius proportionally to tileSize and falls back safely on invalid tileSize", () => {
    const doors = [
      { doorId: "door-scale", state: "open" as const, placement: { position: [0, 0, 0] as const } },
      {
        doorId: "door-scale-closed",
        state: "closed" as const,
        placement: { position: [2, 0, 2] as const },
      },
    ];

    const defaultInstances = buildDoorGlowInstances(doors, DEFAULT_TILE_SIZE);
    const doubleTileSize = DEFAULT_TILE_SIZE * 2;
    const doubleInstances = buildDoorGlowInstances(doors, doubleTileSize);

    const expectedOpenDefault = DOOR_GLOW_OPEN_RADIUS * getTileScaleRatio(DEFAULT_TILE_SIZE);
    const expectedClosedDefault = DOOR_GLOW_CLOSED_RADIUS * getTileScaleRatio(DEFAULT_TILE_SIZE);

    assert.ok(Math.abs(defaultInstances[0].radius - expectedOpenDefault) < 1e-6);
    assert.ok(Math.abs(defaultInstances[1].radius - expectedClosedDefault) < 1e-6);
    assert.ok(Math.abs(doubleInstances[0].radius - defaultInstances[0].radius * 2) < 1e-6);
    assert.ok(Math.abs(doubleInstances[1].radius - defaultInstances[1].radius * 2) < 1e-6);

    const fallbackInstances = buildDoorGlowInstances(doors, Number.NaN);
    assert.ok(Math.abs(fallbackInstances[0].radius - defaultInstances[0].radius) < 1e-6);
  });

  it("produces deterministic phases in [0, 2*PI) per doorId and skips non-finite positions", () => {
    const phaseA = computeDoorGlowPhase("door-alpha");
    const phaseA2 = computeDoorGlowPhase("door-alpha");
    const phaseB = computeDoorGlowPhase("door-beta");

    assert.equal(phaseA, phaseA2, "phase must be deterministic for the same doorId");
    assert.notEqual(phaseA, phaseB, "distinct doorIds should yield distinct phases");
    assert.ok(phaseA >= 0 && phaseA < Math.PI * 2);
    assert.ok(phaseB >= 0 && phaseB < Math.PI * 2);

    const filtered = buildDoorGlowInstances([
      {
        doorId: "bad-x",
        state: "open",
        placement: { position: [Number.NaN, 0, 1] },
      },
      {
        doorId: "bad-z",
        state: "closed",
        placement: { position: [1, 0, Number.POSITIVE_INFINITY] },
      },
      {
        doorId: "good",
        state: "closed",
        placement: { position: [2, 0, -2] },
      },
    ]);

    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].doorId, "good");
    assert.equal(DOOR_GLOW_COLOR, "#ff9340");
  });
});
