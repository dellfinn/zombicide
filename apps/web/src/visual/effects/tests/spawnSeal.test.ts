import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  SPAWN_SEAL_BASE_DIAMETER,
  SPAWN_SEAL_SPARK_COUNT,
  SPAWN_SEAL_TEXTURE_URL,
  computeSpawnSealMetrics,
  generateSpawnSparkSeeds,
  getSpawnSealPalette,
} from "../spawnSealConfig.ts";
import { REFERENCE_TILE_SIZE } from "../types.ts";

describe("spawnSealConfig — selo rúnico de spawn, fumaça e brasas", () => {
  it("mantém o ativo WebP do selo rúnico presente em apps/web/public/assets/effects/", () => {
    const fullPath = fileURLToPath(
      new URL(`../../../../public${SPAWN_SEAL_TEXTURE_URL}`, import.meta.url),
    );
    assert.ok(existsSync(fullPath), `Textura do selo ausente em ${fullPath}`);
    assert.ok(statSync(fullPath).size > 4096, "Textura do selo deve ter conteúdo válido");
  });

  it("preserva cores nativas quentes no spawn padrão e diferencia necromante, azul, verde e inativo", () => {
    const standard = getSpawnSealPalette("standard", "red", true);
    const breach = getSpawnSealPalette("breach", "red", true);
    const necro = getSpawnSealPalette("necromancer", "red", true);
    const blue = getSpawnSealPalette("standard", "blue", true);
    const green = getSpawnSealPalette("standard", "green", true);
    const inactive = getSpawnSealPalette("standard", "red", false);

    assert.equal(standard.useNativeSealColors, true);
    assert.equal(breach.useNativeSealColors, true);
    assert.ok(breach.lightIntensity > standard.lightIntensity);

    assert.equal(necro.useNativeSealColors, false);
    assert.notEqual(necro.sealTint, standard.sealTint);
    assert.notEqual(blue.sealTint, green.sealTint);

    assert.equal(inactive.lightIntensity, 0);
    assert.equal(inactive.useNativeSealColors, false);
  });

  it("escala selo, fumaça, partículas e luz proporcionalmente ao tileSize (resistente a resize)", () => {
    const base = computeSpawnSealMetrics(REFERENCE_TILE_SIZE);
    assert.equal(base.scaleFactor, 1);
    assert.equal(base.sealDiameter, SPAWN_SEAL_BASE_DIAMETER);

    for (const tileSize of [3.5, 5, 7.5, 10]) {
      const m = computeSpawnSealMetrics(tileSize);
      const ratio = tileSize / REFERENCE_TILE_SIZE;
      assert.ok(Math.abs(m.scaleFactor - ratio) < 1e-6);
      assert.ok(Math.abs(m.sealDiameter - base.sealDiameter * ratio) < 1e-6);
      assert.ok(Math.abs(m.smokeWidth - base.smokeWidth * ratio) < 1e-6);
      assert.ok(Math.abs(m.smokeHeight - base.smokeHeight * ratio) < 1e-6);
      assert.ok(Math.abs(m.sparkRiseHeight - base.sparkRiseHeight * ratio) < 1e-6);
      assert.ok(Math.abs(m.hitboxRadius - base.hitboxRadius * ratio) < 1e-6);
    }
  });

  it("gera sementes determinísticas de brasas sem Math.random() dentro dos limites esperados", () => {
    const passA = generateSpawnSparkSeeds(SPAWN_SEAL_SPARK_COUNT);
    const passB = generateSpawnSparkSeeds(SPAWN_SEAL_SPARK_COUNT);

    assert.equal(passA.length, SPAWN_SEAL_SPARK_COUNT * 3);
    assert.deepEqual(Array.from(passA), Array.from(passB));

    for (let i = 0; i < SPAWN_SEAL_SPARK_COUNT; i++) {
      const phase = passA[i * 3 + 1];
      const radial = passA[i * 3 + 2];
      assert.ok(phase >= 0 && phase < 1, `fase fora de [0,1): ${phase}`);
      assert.ok(radial >= 0 && radial < 1, `raio relativo fora de [0,1): ${radial}`);
    }
  });
});
