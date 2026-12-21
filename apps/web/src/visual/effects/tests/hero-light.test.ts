import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
  stripTypeScriptTypes(code: string): string;
}

function isNodeModuleLoaderApi(value: unknown): value is NodeModuleLoaderApi {
  return (
    typeof value === "object" &&
    value !== null &&
    "registerHooks" in value &&
    typeof value.registerHooks === "function" &&
    "stripTypeScriptTypes" in value &&
    typeof value.stripTypeScriptTypes === "function"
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
        url: "data:text/javascript,export const useFrame=()=>{};export const useThree=()=>()=>{};",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".tsx")) {
      const source = readFileSync(fileURLToPath(url), "utf8");
      return {
        format: "module",
        source: nodeModule.stripTypeScriptTypes(source),
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const {
  ACTIVE_HERO_LIGHT_DEFAULT_COLOR,
  ACTIVE_HERO_LIGHT_DEFAULT_DECAY,
  ACTIVE_HERO_LIGHT_DEFAULT_DISTANCE,
  ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET,
  ACTIVE_HERO_LIGHT_DEFAULT_INTENSITY,
  ACTIVE_HERO_LIGHT_FLICKER_MAX,
  ACTIVE_HERO_LIGHT_FLICKER_MIN,
  computeHeroLanternFlicker,
  resolveActiveHeroLightPosition,
} = await import("../ActiveHeroLight.tsx");

describe("ActiveHeroLight pure helpers & invariants", () => {
  it("resolveActiveHeroLightPosition returns null when position is null or non-finite", () => {
    assert.equal(resolveActiveHeroLightPosition(null), null);
    assert.equal(resolveActiveHeroLightPosition(null, 2.0), null);
    assert.equal(resolveActiveHeroLightPosition([Number.NaN, 0, 0]), null);
    assert.equal(resolveActiveHeroLightPosition([0, Number.POSITIVE_INFINITY, 0]), null);
    assert.equal(resolveActiveHeroLightPosition([0, 0, Number.NEGATIVE_INFINITY]), null);
  });

  it("resolveActiveHeroLightPosition applies default elevation (~1.35u) above the survivor", () => {
    const resolved = resolveActiveHeroLightPosition([2.5, 0, -4.0]);
    assert.deepEqual(resolved, [2.5, 1.35, -4.0]);

    const elevated = resolveActiveHeroLightPosition([-1.25, 0.25, 3.75]);
    assert.deepEqual(elevated, [-1.25, 1.6, 3.75]);
  });

  it("resolveActiveHeroLightPosition applies custom heightOffset and falls back on non-finite offset", () => {
    assert.deepEqual(resolveActiveHeroLightPosition([1, 0.5, -2], 2.1), [1, 2.6, -2]);
    assert.deepEqual(resolveActiveHeroLightPosition([1, 0.5, -2], 0), [1, 0.5, -2]);
    assert.deepEqual(resolveActiveHeroLightPosition([1, 0.5, -2], Number.NaN), [
      1,
      0.5 + ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET,
      -2,
    ]);
  });

  it("computeHeroLanternFlicker returns exactly 1.0 when reducedMotion is true", () => {
    const samples = [0, 0.1, 1.25, 7.8, 42.5, 999.9, -5];
    for (const t of samples) {
      assert.equal(computeHeroLanternFlicker(t, true), 1.0);
    }
    assert.equal(computeHeroLanternFlicker(Number.NaN, false), 1.0);
  });

  it("computeHeroLanternFlicker oscillates deterministically within safe [0.88, 1.12] bounds", () => {
    let minSeen = Number.POSITIVE_INFINITY;
    let maxSeen = Number.NEGATIVE_INFINITY;

    for (let i = 0; i <= 400; i += 1) {
      const t = i * 0.05;
      const value = computeHeroLanternFlicker(t, false);
      assert.equal(value, computeHeroLanternFlicker(t, false), "flicker must be deterministic");
      assert.ok(
        value >= ACTIVE_HERO_LIGHT_FLICKER_MIN && value <= ACTIVE_HERO_LIGHT_FLICKER_MAX,
        `flicker out of safe bounds at t=${t}: ${value}`,
      );
      if (value < minSeen) minSeen = value;
      if (value > maxSeen) maxSeen = value;
    }

    assert.ok(
      maxSeen - minSeen > 0.05,
      `expected visible organic lantern flicker range, got [${minSeen}, ${maxSeen}]`,
    );
  });

  it("preserves calibrated Path of Exile warm lantern configuration invariants", () => {
    assert.equal(ACTIVE_HERO_LIGHT_DEFAULT_COLOR, "#ffaa55");
    assert.equal(ACTIVE_HERO_LIGHT_DEFAULT_INTENSITY, 5.5);
    assert.equal(ACTIVE_HERO_LIGHT_DEFAULT_DISTANCE, 5.2);
    assert.equal(ACTIVE_HERO_LIGHT_DEFAULT_DECAY, 1.65);
    assert.equal(ACTIVE_HERO_LIGHT_DEFAULT_HEIGHT_OFFSET, 1.35);
    assert.equal(ACTIVE_HERO_LIGHT_FLICKER_MIN, 0.88);
    assert.equal(ACTIVE_HERO_LIGHT_FLICKER_MAX, 1.12);
  });
});
