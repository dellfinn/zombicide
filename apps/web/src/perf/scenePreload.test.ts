import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectCriticalBoardAssetUrls, preloadBoardSceneAssets } from "./scenePreload.ts";

describe("scenePreload — pré-carregamento de assets críticos antes de liberar o loading", () => {
  it("coleta todos os modelos/animações de inimigos, sobreviventes e peças críticas sem duplicatas", () => {
    const urls = collectCriticalBoardAssetUrls({
      baseUrl: "/",
      survivors: [
        { modelUrl: "/models/heroes/clovis.glb", animationUrl: "/models/anims/hero.glb" },
        { modelUrl: "/models/heroes/nelly.glb", animationUrl: "/models/anims/hero.glb" },
        { modelUrl: "  ", animationUrl: null },
      ],
    });

    assert.ok(urls.length >= 8, "Deve incluir inimigos, heróis e peças críticas");
    assert.equal(new Set(urls).size, urls.length, "Lista de URLs não deve conter duplicatas");
    assert.ok(urls.includes("/models/heroes/clovis.glb"));
    assert.ok(urls.includes("/models/heroes/nelly.glb"));
    assert.ok(urls.includes("/models/anims/hero.glb"));
    assert.ok(urls.some((url) => url.includes("cripta-amarela-fechada")));
  });

  it("reporta progresso monotônico até 100% e tolera falhas parciais de rede", async () => {
    const progressHistory: number[] = [];
    let callIndex = 0;

    const result = await preloadBoardSceneAssets({
      baseUrl: "/",
      survivors: [{ modelUrl: "/models/heroes/clovis.glb" }],
      loadAsset: (url) => {
        callIndex += 1;
        if (url.includes("clovis")) {
          return Promise.reject(new Error("network blip"));
        }
        return Promise.resolve({ url, callIndex });
      },
      onProgress: ({ percent }) => {
        progressHistory.push(percent);
      },
    });

    assert.equal(result.timedOut, false);
    assert.equal(result.failedCount, 1);
    assert.equal(result.loadedCount, result.totalUrls - 1);
    assert.ok(progressHistory.length >= 2);
    assert.equal(progressHistory.at(-1), 100);
    for (let i = 1; i < progressHistory.length; i += 1) {
      assert.ok(
        progressHistory[i] >= progressHistory[i - 1],
        `Progresso deve ser monotônico: ${progressHistory[i - 1]} -> ${progressHistory[i]}`,
      );
    }
  });

  it("respeita timeout de segurança para nunca travar o overlay de loading", async () => {
    const result = await preloadBoardSceneAssets({
      baseUrl: "/",
      timeoutMs: 30,
      loadAsset: () => new Promise(() => {}),
    });

    assert.equal(result.timedOut, true);
    assert.equal(result.loadedCount, 0);
  });
});
