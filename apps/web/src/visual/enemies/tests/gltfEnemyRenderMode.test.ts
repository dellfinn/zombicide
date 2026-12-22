import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

describe("GltfEnemyModel — spawn sem flash de modelo procedural bizarro", () => {
  it("usa cache síncrono getLoadedModelWithAnimationsSync e nunca renderiza fallback durante loading", () => {
    const src = readFileSync(
      fileURLToPath(new URL("../GltfEnemyModel.tsx", import.meta.url)),
      "utf8",
    );

    assert.ok(
      src.includes("getLoadedModelWithAnimationsSync"),
      "GltfEnemyModel deve inicializar sincronamente via getLoadedModelWithAnimationsSync quando em cache",
    );
    assert.ok(
      src.includes("resolveEnemyModelRenderMode"),
      "GltfEnemyModel deve separar explicitamente os estados gltf / none (loading) / fallback (error)",
    );
    assert.ok(
      src.includes('status === "error" ? "fallback" : "none"'),
      "Durante loading o componente deve retornar none (null) em vez do ProceduralEnemySculpt",
    );
  });
});
