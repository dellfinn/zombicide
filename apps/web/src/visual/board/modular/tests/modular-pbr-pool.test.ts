import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  DisposableTexture,
  FloorTextureManifest,
  ModularTextureStateEvent,
} from "../contractTypes.ts";
import {
  createPbrResourcePool,
  type DisposableMaterial,
  type FallbackMaterialStyle,
} from "../pbrMaterialPool.ts";

interface FakeTexture extends DisposableTexture {
  readonly url: string;
  readonly channel: string;
  disposed: boolean;
  disposeCalls: number;
}

interface FakeMaterial extends DisposableMaterial {
  readonly kind: "variant" | "decal";
  readonly style?: FallbackMaterialStyle;
  albedo: FakeTexture | null;
  normal: FakeTexture | null;
  roughness: FakeTexture | null;
  decalMap: FakeTexture | null;
  opacity: number;
  disposed: boolean;
  disposeCalls: number;
}

function createFakeTexture(url: string, channel: string): FakeTexture {
  return {
    url,
    channel,
    disposed: false,
    disposeCalls: 0,
    dispose() {
      this.disposed = true;
      this.disposeCalls += 1;
    },
  };
}

function createFakeMaterialFactory() {
  const createdMaterials: FakeMaterial[] = [];

  const factory = {
    createVariantMaterial(style: FallbackMaterialStyle): FakeMaterial {
      const mat: FakeMaterial = {
        kind: "variant",
        style,
        albedo: null,
        normal: null,
        roughness: null,
        decalMap: null,
        opacity: 1,
        disposed: false,
        disposeCalls: 0,
        dispose() {
          this.disposed = true;
          this.disposeCalls += 1;
        },
      };
      createdMaterials.push(mat);
      return mat;
    },
    createDecalMaterial(defaultOpacity: number): FakeMaterial {
      const mat: FakeMaterial = {
        kind: "decal",
        albedo: null,
        normal: null,
        roughness: null,
        decalMap: null,
        opacity: defaultOpacity,
        disposed: false,
        disposeCalls: 0,
        dispose() {
          this.disposed = true;
          this.disposeCalls += 1;
        },
      };
      createdMaterials.push(mat);
      return mat;
    },
    applyVariantTexture(
      material: FakeMaterial,
      channel: "albedo" | "normal" | "roughness",
      texture: FakeTexture,
    ) {
      material[channel] = texture;
    },
    applyDecalTexture(material: FakeMaterial, texture: FakeTexture, opacity: number) {
      material.decalMap = texture;
      material.opacity = opacity;
    },
  };

  return { factory, createdMaterials };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve();
    }, 0);
  });
}

function createTestManifest(): FloorTextureManifest {
  return {
    version: 1,
    resolution: 1024,
    decalResolution: 512,
    texelScaleMeters: 2.5,
    variants: [
      {
        id: "street_cobble_dry",
        category: "street",
        materialFamily: "cobblestone",
        weight: 1,
        allowMirror: true,
        albedo: "/textures/floor/street_cobble_dry_albedo.webp",
        normal: "/textures/floor/street_cobble_dry_normal.webp",
        roughness: "/textures/floor/street_cobble_dry_roughness.webp",
      },
      {
        id: "building_wood_dark",
        category: "building",
        materialFamily: "wood-planks",
        weight: 1,
        allowMirror: true,
        albedo: "/textures/floor/building_wood_dark_albedo.webp",
        normal: "/textures/floor/building_wood_dark_normal.webp",
        roughness: "/textures/floor/building_wood_dark_roughness.webp",
      },
    ],
    decals: [
      {
        id: "decal_puddle",
        allowedCategories: ["street", "corridor"],
        albedo: "/textures/floor/decals/decal_puddle.webp",
        minScale: 0.25,
        maxScale: 0.55,
        opacity: 0.65,
      },
    ],
  };
}

describe("Modular Floor Renderer — Ciclo de Vida e disposeAll() do Pool PBR", () => {
  it("carrega sob demanda com fallback imediato, chama invalidate() e libera todas as texturas e materiais em disposeAll()", async () => {
    const createdTextures: FakeTexture[] = [];
    const stateEvents: ModularTextureStateEvent[] = [];
    let invalidateCalls = 0;
    const { factory, createdMaterials } = createFakeMaterialFactory();

    const pool = createPbrResourcePool<FakeTexture, FakeMaterial>({
      manifest: createTestManifest(),
      loadTexture: (url, channel) => {
        const tex = createFakeTexture(url, channel);
        createdTextures.push(tex);
        return Promise.resolve(tex);
      },
      materialFactory: factory,
      onInvalidate: () => {
        invalidateCalls += 1;
      },
      onStateChange: (event) => {
        stateEvents.push(event);
      },
    });

    const matA = pool.getVariantMaterial("street_cobble_dry", "street", "cobblestone");
    const matASecond = pool.getVariantMaterial("street_cobble_dry", "street", "cobblestone");
    assert.equal(matA, matASecond, "Deve reutilizar o mesmo material em cache por variantId");
    assert.ok(matA.style !== undefined);

    const decalMat = pool.getDecalMaterial("decal_puddle", 0.65);
    const unknownMat = pool.getVariantMaterial("unknown_vault_tile", "vault", "carved-stone");
    assert.equal(pool.getAssetState("unknown_vault_tile"), "fallback");
    assert.ok(unknownMat.style !== undefined);

    await flushMicrotasks();

    assert.equal(pool.getAssetState("street_cobble_dry"), "loaded");
    assert.equal(pool.getAssetState("decal_puddle"), "loaded");
    assert.equal(pool.isDecalLoaded("decal_puddle"), true);
    assert.ok(matA.albedo !== null && matA.normal !== null && matA.roughness !== null);
    assert.ok(decalMat.decalMap !== null);
    assert.ok(invalidateCalls >= 4, 'Deve chamar invalidate() para frameloop="demand"');
    assert.ok(stateEvents.some((e) => e.assetKey === "street_cobble_dry" && e.state === "loaded"));

    pool.disposeAll();

    const stats = pool.getStats();
    assert.equal(stats.isDisposed, true);
    assert.equal(stats.variantCount, 0);
    assert.equal(stats.decalCount, 0);
    assert.equal(stats.disposedTextureCount, createdTextures.length);
    assert.equal(stats.disposedMaterialCount, createdMaterials.length);

    for (const tex of createdTextures) {
      assert.equal(tex.disposeCalls, 1, `Textura ${tex.url} deve ser descartada exatamente 1 vez`);
    }
    for (const mat of createdMaterials) {
      assert.equal(mat.disposeCalls, 1, "Material deve ser descartado exatamente 1 vez");
    }
  });

  it("mantém fallback sem crash em erro de rede e descarta texturas tardias resolvidas após disposeAll()", async () => {
    const deferred: { resolve: ((tex: FakeTexture) => void) | null } = { resolve: null };
    const lateTexture = createFakeTexture("/textures/floor/late.webp", "albedo");
    const { factory } = createFakeMaterialFactory();

    const pool = createPbrResourcePool<FakeTexture, FakeMaterial>({
      manifest: createTestManifest(),
      loadTexture: (url, channel) => {
        if (url.includes("building_wood_dark")) {
          return Promise.reject(new Error("HTTP 404"));
        }
        if (channel === "albedo") {
          return new Promise<FakeTexture>((resolve) => {
            deferred.resolve = resolve;
          });
        }
        return Promise.resolve(createFakeTexture(url, channel));
      },
      materialFactory: factory,
    });

    const failedMat = pool.getVariantMaterial("building_wood_dark", "building", "wood-planks");
    await flushMicrotasks();
    assert.equal(pool.getAssetState("building_wood_dark"), "error");
    assert.equal(failedMat.disposed, false);
    assert.equal(failedMat.albedo, null);

    pool.getVariantMaterial("street_cobble_dry", "street", "cobblestone");
    pool.disposeAll();

    assert.ok(deferred.resolve !== null);
    deferred.resolve(lateTexture);
    await flushMicrotasks();

    assert.equal(lateTexture.disposeCalls, 1);
  });
});
