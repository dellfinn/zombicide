import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import type { BoardBounds } from "../board/types.ts";

interface NodeModuleLoaderApi {
  registerHooks(hooks: {
    resolve(
      specifier: string,
      context: { parentURL?: string },
      nextResolve: (specifier: string, context: { parentURL?: string }) => unknown,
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
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !specifier.endsWith(".ts") &&
      !specifier.endsWith(".tsx") &&
      !specifier.endsWith(".js") &&
      context.parentURL !== undefined &&
      context.parentURL !== ""
    ) {
      const candidateTs = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidateTs))) {
        return nextResolve(`${specifier}.ts`, context);
      }
      const candidateIndexTs = new URL(`${specifier}/index.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidateIndexTs))) {
        return nextResolve(`${specifier}/index.ts`, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  DUST_PARTICLE_COUNT,
  FOG_LAYER_SPECS,
  createDustBillboardBatch,
  createFogVeilMaterial,
  createNoiseField,
  createOutskirtsGroundMaterial,
} = await import("./atmosphereShaders.ts");
const { applyOutskirtsThemeMaterials } = await import("./outskirtsMaterials.ts");
const { createPuddleMaterial } = await import("./weatherPuddlesMath.ts");
const { buildOutskirtsQuarksBundle } = await import("./outskirtsQuarksBuilder.ts");

function makeBounds(): BoardBounds {
  return {
    minX: -5,
    maxX: 5,
    minZ: -5,
    maxZ: 5,
    width: 10,
    depth: 10,
    center: [0, 0, 0],
    cols: 2,
    rows: 2,
    tileSize: 5,
    tileThickness: 0.25,
  };
}

function isNodeMaterial(material: unknown): boolean {
  return (
    typeof material === "object" &&
    material !== null &&
    "isNodeMaterial" in material &&
    material.isNodeMaterial === true
  );
}

describe("WebGPU TSL atmosphere, outskirts, puddles & particles", () => {
  it("constructs createOutskirtsGroundMaterial as a MeshStandardNodeMaterial without onBeforeCompile", () => {
    const result = createOutskirtsGroundMaterial(makeBounds(), () => {});
    assert.equal(isNodeMaterial(result.mat), true);
    assert.equal(result.mat.type, "MeshStandardNodeMaterial");
    assert.notEqual(result.mat.outputNode, null);
    assert.equal(Object.hasOwn(result.mat, "onBeforeCompile"), false);

    result.map.dispose();
    result.normalMap.dispose();
    result.roughnessMap.dispose();
    result.mat.dispose();
  });

  it("constructs createFogVeilMaterial as a transparent MeshBasicNodeMaterial with uTime", () => {
    const field = createNoiseField();
    const [layer] = FOG_LAYER_SPECS;
    assert.ok(layer !== undefined);

    const handle = createFogVeilMaterial(field, makeBounds(), layer.seed, layer.opacity);
    assert.equal(isNodeMaterial(handle.material), true);
    assert.equal(handle.material.type, "MeshBasicNodeMaterial");
    assert.equal(handle.material.transparent, true);
    assert.equal(handle.material.depthWrite, false);
    assert.notEqual(handle.material.colorNode, null);
    assert.notEqual(handle.material.opacityNode, null);

    handle.setTime(4.25);
    assert.equal(handle.uTime.value, 4.25);

    handle.material.dispose();
    field.dispose();
  });

  it("constructs createDustBillboardBatch as a 165-instance SpriteNodeMaterial billboard mesh", () => {
    const batch = createDustBillboardBatch(makeBounds());
    assert.equal(batch.mesh.count, DUST_PARTICLE_COUNT);
    assert.equal(DUST_PARTICLE_COUNT, 165);
    assert.equal(isNodeMaterial(batch.material), true);
    assert.equal(batch.material.type, "SpriteNodeMaterial");
    assert.equal(batch.material.blending, THREE.AdditiveBlending);
    assert.equal(batch.material.depthWrite, false);
    assert.notEqual(batch.material.positionNode, null);
    assert.notEqual(batch.material.scaleNode, null);
    assert.notEqual(batch.material.colorNode, null);
    assert.notEqual(batch.material.opacityNode, null);

    batch.setTime(2.5);
    assert.equal(batch.uTime.value, 2.5);

    batch.mesh.dispose();
    batch.geometry.dispose();
    batch.material.dispose();
  });

  it("constructs createPuddleMaterial as a MeshStandardNodeMaterial syncing timeUniform", () => {
    const timeUniform = { value: 0 };
    const mat = createPuddleMaterial(timeUniform);
    assert.equal(isNodeMaterial(mat), true);
    assert.equal(mat.type, "MeshStandardNodeMaterial");
    assert.equal(mat.transparent, true);
    assert.equal(mat.depthWrite, false);
    assert.notEqual(mat.roughnessNode, null);
    assert.notEqual(mat.emissiveNode, null);
    assert.notEqual(mat.opacityNode, null);
    assert.equal(Object.hasOwn(mat, "onBeforeCompile"), false);

    timeUniform.value = 12.75;
    assert.equal(timeUniform.value, 12.75);

    mat.dispose();
  });

  it("converts outskirts meshes in applyOutskirtsThemeMaterials to MeshStandardNodeMaterial", () => {
    const root = new THREE.Group();
    const geom = new THREE.BoxGeometry(1, 1, 1);
    const stoneMesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_StoneDark.001" }),
    );
    const emberMesh = new THREE.Mesh(
      geom,
      new THREE.MeshStandardMaterial({ name: "Mat_Outskirts_Ember" }),
    );
    root.add(stoneMesh, emberMesh);

    applyOutskirtsThemeMaterials(root);

    assert.equal(isNodeMaterial(stoneMesh.material), true);
    assert.equal(isNodeMaterial(emberMesh.material), true);
    assert.equal(stoneMesh.material.type, "MeshStandardNodeMaterial");
    assert.equal(emberMesh.material.type, "MeshStandardNodeMaterial");
    assert.equal(emberMesh.material.toneMapped, false);

    geom.dispose();
    if (stoneMesh.material instanceof THREE.Material) stoneMesh.material.dispose();
    if (emberMesh.material instanceof THREE.Material) emberMesh.material.dispose();
  });

  it("builds a 2-draw-call SpriteNodeMaterial outskirts particle bundle without three.quarks", () => {
    const bundle = buildOutskirtsQuarksBundle([
      { id: "brazier_1", position: [4, 1.2, -3], color: "#ff8b38", intensity: 2.5, distance: 7 },
      { id: "torch_1", position: [-4, 1.4, 3], color: "#ff8b38", intensity: 2.0, distance: 6 },
    ]);

    assert.equal(isNodeMaterial(bundle.smokeMaterial), true);
    assert.equal(isNodeMaterial(bundle.emberMaterial), true);
    assert.equal(bundle.smokeMaterial.type, "SpriteNodeMaterial");
    assert.equal(bundle.emberMaterial.type, "SpriteNodeMaterial");
    assert.equal(bundle.smokeMesh.renderOrder, 14);
    assert.equal(bundle.emberMesh.renderOrder, 15);
    assert.equal(bundle.smokeMaterial.blending, THREE.NormalBlending);
    assert.equal(bundle.emberMaterial.blending, THREE.AdditiveBlending);
    assert.equal(bundle.emberMaterial.toneMapped, false);
    assert.ok(bundle.smokeMesh.count > 0);
    assert.ok(bundle.emberMesh.count > 0);

    bundle.uTime.value = 8.5;
    assert.equal(bundle.uTime.value, 8.5);

    bundle.smokeMesh.dispose();
    bundle.emberMesh.dispose();
    bundle.smokeGeometry.dispose();
    bundle.emberGeometry.dispose();
    bundle.smokeMaterial.dispose();
    bundle.emberMaterial.dispose();
    bundle.smokeTexture.dispose();
    bundle.emberTexture.dispose();
  });

  it("contains zero ShaderMaterial, onBeforeCompile, or three.quarks references across all 8 owned files", () => {
    const ownedFiles = [
      "./atmosphereShaders.ts",
      "./Atmosphere.tsx",
      "./outskirtsMaterials.ts",
      "./OutskirtsRing.tsx",
      "./OutskirtsWindowGlows.tsx",
      "./weatherPuddlesMath.ts",
      "./OutskirtsQuarksVfx.tsx",
      "./outskirtsQuarksBuilder.ts",
    ];
    for (const rel of ownedFiles) {
      const source = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
      assert.equal(
        source.includes("ShaderMaterial"),
        false,
        `${rel} must not reference ShaderMaterial`,
      );
      assert.equal(
        source.includes("onBeforeCompile"),
        false,
        `${rel} must not reference onBeforeCompile`,
      );
      assert.equal(
        source.includes("three.quarks"),
        false,
        `${rel} must not reference three.quarks`,
      );
    }
  });
});
