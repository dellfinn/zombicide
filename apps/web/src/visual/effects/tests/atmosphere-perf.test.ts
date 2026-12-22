import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

interface NodeModuleLoaderApi {
  registerHooks(hooks: {
    resolve(
      specifier: string,
      context: unknown,
      nextResolve: (specifier: string, context: unknown) => unknown,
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
    if (specifier === "../boardScale") {
      return nextResolve("../boardScale.ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  DUST_FRAGMENT_SHADER,
  DUST_VERTEX_SHADER,
  FOG_LAYER_SPECS,
  VEIL_FRAGMENT_SHADER,
  WORLD_VERTEX_SHADER,
} = await import("../atmosphereShaders.ts");

describe("Atmosphere performance & consolidated fog shader", () => {
  it("uses a single unified fog plane at y = 0.55 instead of 3 stacked planes", () => {
    assert.equal(FOG_LAYER_SPECS.length, 1);
    const [layer] = FOG_LAYER_SPECS;
    assert.ok(layer !== undefined);
    assert.equal(layer.y, 0.55);
    assert.ok(layer.opacity > 0.4 && layer.opacity <= 0.8);
  });

  it("declares all expected uniforms and performs exactly 2 sampler3D fetches in VEIL_FRAGMENT_SHADER", () => {
    const requiredUniforms = [
      "uniform highp sampler3D field;",
      "uniform float time;",
      "uniform vec2 halfBoard;",
      "uniform vec2 boardCenter;",
      "uniform float layerSeed;",
      "uniform float layerOpacity;",
    ];
    for (const declaration of requiredUniforms) {
      assert.ok(
        VEIL_FRAGMENT_SHADER.includes(declaration),
        `missing uniform declaration: ${declaration}`,
      );
    }

    const textureFetches = VEIL_FRAGMENT_SHADER.match(/texture\s*\(\s*field\b/g) ?? [];
    assert.equal(
      textureFetches.length,
      2,
      `expected exactly 2 sampler3D fetches (low + high drift), found ${textureFetches.length}`,
    );

    assert.ok(VEIL_FRAGMENT_SHADER.includes("driftLow"));
    assert.ok(VEIL_FRAGMENT_SHADER.includes("driftHigh"));
    assert.ok(VEIL_FRAGMENT_SHADER.includes("gl_FragColor"));
    assert.ok(WORLD_VERTEX_SHADER.includes("varying vec3 world;"));
    assert.ok(DUST_VERTEX_SHADER.includes("uniform float time;"));
    assert.ok(DUST_FRAGMENT_SHADER.includes("gl_FragColor"));
  });

  it("eliminates the 24 Hz setInterval loop from Atmosphere.tsx in favor of useFrame", () => {
    const atmospherePath = fileURLToPath(new URL("../Atmosphere.tsx", import.meta.url));
    const source = readFileSync(atmospherePath, "utf8");
    assert.equal(
      source.includes("setInterval"),
      false,
      "Atmosphere.tsx must not use setInterval competing with rAF",
    );
    assert.ok(
      source.includes("useFrame"),
      "Atmosphere.tsx must update shader uniforms inside useFrame",
    );
  });
});
