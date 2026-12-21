import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_TILE_SIZE, computeBoardBounds } from "../coordinates.ts";
import { createBoardFixture2x3 } from "../fixtures.ts";
import { createBoardTextureCache } from "../textureCache.ts";
import type { DisposableTexture, LoadedTextureAsset } from "../types.ts";

interface FakeTexture extends DisposableTexture {
  readonly id: string;
  disposed: boolean;
  disposeCalls: number;
}

function createFakeTexture(id: string): FakeTexture {
  return {
    id,
    disposed: false,
    disposeCalls: 0,
    dispose() {
      this.disposed = true;
      this.disposeCalls += 1;
    },
  };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe("Board Renderer — Cache de Texturas, Troca de Configuração e Dispose", () => {
  it("deduplica entradas ao compartilhar a mesma textureRef e faz dispose ao trocar configuração", async () => {
    const createdTextures = new Map<string, FakeTexture>();
    const loadCalls: string[] = [];

    const cache = createBoardTextureCache<FakeTexture>({
      loader: (ref) => {
        loadCalls.push(ref);
        const texture = createFakeTexture(ref);
        createdTextures.set(ref, texture);
        return Promise.resolve({ texture, naturalWidth: 500, naturalHeight: 500 });
      },
    });

    cache.acquire("/tex/1R.webp");
    cache.acquire("/tex/1R.webp");
    cache.acquire("/tex/3R.jpg");
    cache.acquire("/tex/5R.jpg");

    await flushMicrotasks();

    assert.equal(loadCalls.length, 3, "Não deve duplicar carregamento para /tex/1R.webp");
    assert.equal(cache.getStats().entryCount, 3);
    assert.equal(cache.getStats().loadedCount, 3);
    assert.equal(cache.get("/tex/1R.webp")?.refCount, 2);

    const removed = cache.syncActiveRefs(["/tex/1R.webp", "/tex/5R.jpg", "/tex/6R.webp"]);
    assert.deepEqual(removed, ["/tex/3R.jpg"]);
    assert.equal(createdTextures.get("/tex/3R.jpg")?.disposeCalls, 1);
    assert.equal(createdTextures.get("/tex/1R.webp")?.disposeCalls, 0);
    assert.equal(createdTextures.get("/tex/5R.jpg")?.disposeCalls, 0);

    cache.acquire("/tex/6R.webp");
    await flushMicrotasks();

    assert.equal(cache.getStats().entryCount, 3);
    assert.equal(cache.has("/tex/3R.jpg"), false);
    assert.equal(cache.has("/tex/6R.webp"), true);

    cache.disposeAll();
    assert.equal(cache.getStats().entryCount, 0);
    assert.equal(createdTextures.get("/tex/1R.webp")?.disposeCalls, 1);
    assert.equal(createdTextures.get("/tex/5R.jpg")?.disposeCalls, 1);
    assert.equal(createdTextures.get("/tex/6R.webp")?.disposeCalls, 1);
    assert.equal(cache.getStats().disposedCount, 4);
  });

  it("descarta automaticamente textura que resolve após disposeAll sem vazar recursos", async () => {
    const deferred: {
      resolve: ((asset: LoadedTextureAsset<FakeTexture>) => void) | null;
    } = { resolve: null };
    const lateTexture = createFakeTexture("late");

    const cache = createBoardTextureCache<FakeTexture>({
      loader: () =>
        new Promise<LoadedTextureAsset<FakeTexture>>((resolve) => {
          deferred.resolve = resolve;
        }),
    });

    const initial = cache.acquire("/tex/slow.webp");
    assert.equal(initial.state, "loading");

    cache.disposeAll();

    assert.ok(deferred.resolve !== null);
    deferred.resolve({
      texture: lateTexture,
      naturalWidth: 1200,
      naturalHeight: 1200,
    });
    await flushMicrotasks();

    assert.equal(lateTexture.disposeCalls, 1);
    assert.equal(cache.getStats().entryCount, 0);
  });
});

describe("Board Renderer — Tratamento de Textura Ausente e Erro", () => {
  it("trata textureRef ausente (null/vazio) e erro de carregamento sem quebrar o layout", async () => {
    let shouldFail = true;
    const observedStates: string[] = [];

    const cache = createBoardTextureCache<FakeTexture>({
      loader: (ref) => {
        if (shouldFail) {
          return Promise.reject(new Error(`HTTP 404 para ${ref}`));
        }
        return Promise.resolve({
          texture: createFakeTexture(ref),
          naturalWidth: 500,
          naturalHeight: 500,
        });
      },
    });

    const unsubscribe = cache.subscribe((entry) => {
      observedStates.push(`${entry.ref}:${entry.state}`);
    });

    const missingNull = cache.acquire(null);
    const missingBlank = cache.acquire("   ");
    assert.equal(missingNull.state, "missing");
    assert.equal(missingBlank.state, "missing");
    assert.equal(cache.getStats().entryCount, 0);
    assert.equal(cache.getStats().missingCount, 2);

    const failed = cache.acquire("/tex/broken.webp");
    assert.equal(failed.state, "loading");
    await flushMicrotasks();

    const afterFailure = cache.get("/tex/broken.webp");
    assert.equal(afterFailure?.state, "error");
    assert.match(afterFailure?.error ?? "", /HTTP 404/);
    assert.equal(cache.getStats().errorCount, 1);
    assert.deepEqual(observedStates, ["/tex/broken.webp:error"]);

    shouldFail = false;
    cache.retry("/tex/broken.webp");
    await flushMicrotasks();

    const afterRetry = cache.get("/tex/broken.webp");
    assert.equal(afterRetry?.state, "loaded");
    assert.equal(afterRetry?.error, null);
    assert.equal(cache.getStats().loadedCount, 1);

    unsubscribe();
    cache.disposeAll();

    const mission4 = createBoardFixture2x3({
      "1R": "/1R.webp",
      "2R": "/2R.webp",
      "3R": "/3R.jpg",
      "5R": "/5R.jpg",
      "6R": "/6R.webp",
    });
    const missingTile = mission4.find((t) => t.face === "8R");
    assert.equal(missingTile?.loadingState, "missing");
    assert.equal(missingTile?.textureRef, null);

    const bounds = computeBoardBounds(mission4);
    assert.equal(bounds.cols, 2);
    assert.equal(bounds.rows, 3);
    assert.equal(bounds.width, 2 * DEFAULT_TILE_SIZE);
    assert.equal(bounds.depth, 3 * DEFAULT_TILE_SIZE);
    assert.deepEqual(bounds.center, [0, 0, 0]);
  });
});
