import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { PIECE_MANIFEST } from "../../assets/assetManifest.ts";
import { getSpecialObjectivePieceAsset } from "../../assets/assetRegistry.ts";
import {
  OBJECTIVE_SEAL_BASE_DIAMETER,
  OBJECTIVE_SEAL_SPARK_COUNT,
  OBJECTIVE_SEAL_SVG_FILES,
  OBJECTIVE_SEAL_TEXTURE_URLS,
  computeObjectiveSealMetrics,
  generateObjectiveSparkSeeds,
  getObjectiveSealPalette,
  type ObjectiveSealKind,
} from "../objectiveSealConfig.ts";
import { DEFAULT_TILE_SIZE, REFERENCE_TILE_SIZE } from "../types.ts";

const ALL_SEAL_KINDS: readonly ObjectiveSealKind[] = [
  "red",
  "blue",
  "green",
  "exit",
  "vault_yellow",
  "vault_violet",
  "black_book",
  "beacon",
];

describe("objectiveSealConfig — selos rúnicos SVG, paletas, métricas e faíscas", () => {
  it("mantém os 5 arquivos SVG válidos presentes em apps/web/public/assets/effects/", () => {
    assert.equal(OBJECTIVE_SEAL_SVG_FILES.length, 5);
    for (const urlPath of OBJECTIVE_SEAL_SVG_FILES) {
      const fullPath = fileURLToPath(new URL(`../../../../public${urlPath}`, import.meta.url));
      assert.ok(existsSync(fullPath), `SVG do selo ausente em ${fullPath}`);
      assert.ok(
        statSync(fullPath).size > 2048,
        `SVG ${urlPath} deve ter conteúdo vetorial completo`,
      );
      const content = readFileSync(fullPath, "utf8");
      assert.ok(content.includes("<svg"), `SVG ${urlPath} deve conter elemento <svg>`);
      assert.ok(
        content.includes('viewBox="0 0 1024 1024"'),
        `SVG ${urlPath} deve usar viewBox 1024x1024`,
      );
    }
  });

  it("mapeia paletas distintas para todos os 8 tipos de objetivo e respeita estado inativo", () => {
    const palettes = ALL_SEAL_KINDS.map((kind) => getObjectiveSealPalette(kind, true));

    // Selos coloridos nativos vs. anel neutro tingido via shader
    for (const kind of ["red", "blue", "green", "exit"] as const) {
      const p = getObjectiveSealPalette(kind, true);
      assert.equal(p.useNativeSealColors, true, `${kind} deve usar cores nativas do SVG`);
      assert.equal(p.textureUrl, OBJECTIVE_SEAL_TEXTURE_URLS[kind]);
      assert.ok(p.lightIntensity > 0);
    }

    for (const kind of ["vault_yellow", "vault_violet", "black_book", "beacon"] as const) {
      const p = getObjectiveSealPalette(kind, true);
      assert.equal(
        p.useNativeSealColors,
        false,
        `${kind} deve tingir objective-seal-ring-only.svg via shader`,
      );
      assert.equal(p.textureUrl, "/assets/effects/objective-seal-ring-only.svg");
      assert.ok(p.lightIntensity > 0);
    }

    // Cores distintas entre objetivos primários e vaults
    const byKind = new Map(palettes.map((p) => [p.kind, p]));
    assert.notEqual(byKind.get("red")?.sealTint, byKind.get("blue")?.sealTint);
    assert.notEqual(byKind.get("blue")?.sealTint, byKind.get("green")?.sealTint);
    assert.notEqual(byKind.get("green")?.sealTint, byKind.get("exit")?.sealTint);
    assert.notEqual(byKind.get("vault_yellow")?.sealTint, byKind.get("vault_violet")?.sealTint);

    // Estado inativo apaga luz e desativa cor nativa
    const inactive = getObjectiveSealPalette("beacon", false);
    assert.equal(inactive.lightIntensity, 0);
    assert.equal(inactive.useNativeSealColors, false);
  });

  it("calcula métricas determinísticas com wallClearance, tamanho compacto e escala proporcional ao tileSize", () => {
    const base = computeObjectiveSealMetrics(REFERENCE_TILE_SIZE);
    assert.equal(base.scaleFactor, 1);
    assert.equal(base.sealDiameter, OBJECTIVE_SEAL_BASE_DIAMETER);
    assert.ok(
      base.sealDiameter <= 0.95,
      `Selo de objetivo (${base.sealDiameter}) deve permanecer compacto no mapa`,
    );

    for (const tileSize of [3.5, 5, 7.5, 10]) {
      const m = computeObjectiveSealMetrics(tileSize);
      const ratio = tileSize / REFERENCE_TILE_SIZE;
      assert.ok(Math.abs(m.scaleFactor - ratio) < 1e-6);
      assert.ok(Math.abs(m.sealDiameter - base.sealDiameter * ratio) < 1e-6);
      assert.ok(Math.abs(m.sparkRiseHeight - base.sparkRiseHeight * ratio) < 1e-6);
      assert.ok(Math.abs(m.hitboxRadius - base.hitboxRadius * ratio) < 1e-6);
    }

    // Zona estreita deve respeitar wallClearance = 0.44 * scaleFactor
    const narrowZone = computeObjectiveSealMetrics(REFERENCE_TILE_SIZE, { width: 1.4, depth: 3.0 });
    assert.ok(
      narrowZone.sealDiameter <= 1.4 - 0.44 + 1e-6,
      `Selo (${narrowZone.sealDiameter}) excedeu folga segura da parede em zona estreita`,
    );
    assert.ok(narrowZone.sealDiameter >= 0.45);

    // Zona muito pequena mantém piso mínimo de 0.45 * scaleFactor
    const tinyZone = computeObjectiveSealMetrics(REFERENCE_TILE_SIZE, { width: 0.5, depth: 0.5 });
    assert.equal(tinyZone.sealDiameter, 0.45);
  });

  it("gera faíscas ascendentes determinísticas sem Math.random() dentro dos limites esperados", () => {
    const passA = generateObjectiveSparkSeeds(OBJECTIVE_SEAL_SPARK_COUNT);
    const passB = generateObjectiveSparkSeeds(OBJECTIVE_SEAL_SPARK_COUNT);

    assert.equal(passA.length, OBJECTIVE_SEAL_SPARK_COUNT * 3);
    assert.deepEqual(Array.from(passA), Array.from(passB));

    for (let i = 0; i < OBJECTIVE_SEAL_SPARK_COUNT; i++) {
      const phase = passA[i * 3 + 1];
      const radial = passA[i * 3 + 2];
      assert.ok(phase >= 0 && phase < 1, `fase fora de [0,1): ${phase}`);
      assert.ok(radial >= 0 && radial < 1, `raio relativo fora de [0,1): ${radial}`);
    }
  });

  it("registra contrato compartilhado de Livro Negro e Farol de Vigília no manifest", () => {
    assert.equal(PIECE_MANIFEST["objetivo-livro-negro"]?.path, "pecas/objetivo-livro-negro.glb");
    assert.equal(PIECE_MANIFEST["objetivo-livro-negro"]?.scale, 0.9);
    assert.equal(PIECE_MANIFEST["objetivo-livro-negro"]?.yOffset, 0.14);

    assert.equal(PIECE_MANIFEST["farol-vigilia"]?.path, "pecas/farol-vigilia.glb");
    assert.equal(PIECE_MANIFEST["farol-vigilia"]?.scale, 0.9);
    assert.equal(PIECE_MANIFEST["farol-vigilia"]?.yOffset, 0.02);

    assert.equal(getSpecialObjectivePieceAsset("black_book").id, "objetivo-livro-negro");
    assert.equal(getSpecialObjectivePieceAsset("beacon").id, "farol-vigilia");
  });

  it("regressão: todos os objetivos, saída e criptas ficam centralizados no quadrado sem invadir paredes", () => {
    const cellSize = DEFAULT_TILE_SIZE / 3;
    const compactMetrics = computeObjectiveSealMetrics(DEFAULT_TILE_SIZE, {
      width: cellSize,
      depth: cellSize,
    });
    assert.ok(
      compactMetrics.sealDiameter <= cellSize - 0.5 + 1e-6,
      `Selo (${compactMetrics.sealDiameter}) deve deixar >= 0.25m de folga até cada parede/porta`,
    );

    const gameBoardCanvasSource = readFileSync(
      fileURLToPath(new URL("../../../gameTable/GameBoardCanvas.tsx", import.meta.url)),
      "utf8",
    );
    const objectiveBlocks = gameBoardCanvasSource.match(/<ObjectiveBeacon3D[\s\S]*?\/>/g) ?? [];
    assert.ok(
      objectiveBlocks.length >= 3,
      "Esperados blocos ObjectiveBeacon3D para farol, tokens e saída",
    );
    for (const block of objectiveBlocks) {
      const slotMatch = block.match(/\bslot="([^"]+)"/);
      if (slotMatch) {
        assert.equal(
          slotMatch[1],
          "center",
          `ObjectiveBeacon3D não pode usar slot deslocado ("${slotMatch[1]}")`,
        );
      }
    }

    const vaultBlockMatch = gameBoardCanvasSource.match(
      /<BoardToken3D[\s\S]*?key=\{`vault-\$\{vault\.id\}-\$\{entryZoneId\}`\}[\s\S]*?\/>/,
    );
    assert.ok(vaultBlockMatch, "Esperado bloco BoardToken3D para criptas/vaults");
    assert.match(vaultBlockMatch[0], /\bslot="center"/);

    const cryptSource = readFileSync(
      fileURLToPath(new URL("../CryptMarker3D.tsx", import.meta.url)),
      "utf8",
    );
    assert.match(cryptSource, /\bslot\s*=\s*(?:props\.slot\s*\?\?\s*)?["']center["']/);
  });
});
