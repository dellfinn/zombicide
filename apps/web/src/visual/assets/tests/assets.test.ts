import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  ALL_ASSET_MANIFEST_ENTRIES,
  ENEMY_MANIFEST,
  HERO_MANIFEST,
  resolveAssetUrl,
} from "../assetManifest.ts";
import {
  getCryptPieceAsset,
  getDoorPieceAsset,
  getEquipmentAsset,
  getNecromancerPortalAsset,
  getPieceAsset,
  listAllManifestPaths,
  resolveEnemyVariantAsset,
} from "../assetRegistry.ts";
import { resolveDracoDecoderPath } from "../assetLoader.ts";

const repoRoot = fileURLToPath(new URL("../../../../../../", import.meta.url));
const previewsRoot = path.join(repoRoot, "previews");

describe("visual/assets manifest & deterministic registry", () => {
  it("valida que 100% dos caminhos GLB do manifesto existem fisicamente em previews/ (zero 404)", () => {
    const paths = listAllManifestPaths();
    assert.equal(paths.length, 127, "Esperado exatamente 127 GLBs ativos no manifesto");

    for (const relPath of paths) {
      assert.equal(
        relPath.startsWith("silas/"),
        false,
        `Não deve duplicar previews/silas/: ${relPath}`,
      );
      const fullPath = path.join(previewsRoot, relPath);
      assert.equal(
        fs.existsSync(fullPath),
        true,
        `GLB ausente no disco (retornaria 404): ${relPath}`,
      );
    }
  });

  it("garante que todos os 6 heróis têm GLB e animação pareada", () => {
    const heroIds = Object.keys(HERO_MANIFEST);
    assert.deepEqual(
      new Set(heroIds),
      new Set(["ann", "baldric", "clovis", "nelly", "samson", "silas"]),
    );
    assert.equal(heroIds.length, 6);
    for (const entry of Object.values(HERO_MANIFEST)) {
      const animPath = entry.animationPath ?? "";
      assert.ok(animPath.length > 0, `Herói ${entry.id} deve ter animationPath`);
      assert.equal(
        fs.existsSync(path.join(previewsRoot, animPath)),
        true,
        `Animação ausente para ${entry.id}`,
      );
    }
  });

  it("seleciona variantes de zumbis de forma determinística e randomizada cobrindo 8 Lerdos, 10 Corredores, 10 Balofos e 6 Abominações", () => {
    assert.equal(ENEMY_MANIFEST.lerdo.variants?.length, 8);
    assert.equal(ENEMY_MANIFEST.corredor.variants?.length, 10);
    assert.equal(ENEMY_MANIFEST.balofo.variants?.length, 10);
    assert.equal(ENEMY_MANIFEST.abominacao.variants?.length, 6);

    const removedLegacyIds = [
      "lerdo-guarda",
      "lerda-touca",
      "lerda-vestido",
      "lerdo-tunica",
      "corredor-esguio",
      "balofo-monge",
      "aberracao",
    ];
    for (const legacyId of removedLegacyIds) {
      assert.equal(
        ENEMY_MANIFEST[legacyId],
        undefined,
        `Modelo antigo não deve permanecer no manifesto: ${legacyId}`,
      );
    }

    const a = resolveEnemyVariantAsset("walker", "z-17", "room-ABC");
    const b = resolveEnemyVariantAsset("walker", "z-17", "room-ABC");
    assert.equal(a?.id, b?.id);
    assert.equal(a?.path, b?.path);

    const expectedCounts: readonly [string, number][] = [
      ["walker", 8],
      ["runner", 10],
      ["fatty", 10],
      ["abomination", 6],
    ];
    for (const [enemyType, expectedUnique] of expectedCounts) {
      const seen = new Set<string>();
      for (let i = 0; i < 160; i += 1) {
        const resolved = resolveEnemyVariantAsset(enemyType, `${enemyType}-${i}`, "seed-42");
        if (resolved) seen.add(resolved.id);
      }
      assert.equal(
        seen.size,
        expectedUnique,
        `Esperava cobrir todas as ${expectedUnique} variantes de ${enemyType}, obtido ${seen.size}`,
      );
    }

    const acrossSeeds = new Set<string>();
    for (let s = 0; s < 30; s += 1) {
      const resolved = resolveEnemyVariantAsset("fatty", "fatty-1", `solo-m0:${s}`);
      if (resolved) acrossSeeds.add(resolved.id);
    }
    assert.ok(
      acrossSeeds.size >= 5,
      `Esperava variação entre seeds de partida diferentes, obtido ${acrossSeeds.size}`,
    );
  });

  it("resolve portas, criptas, portais do Necromante, equipamentos e BASE_URL configurável", () => {
    assert.equal(getDoorPieceAsset("blue", false).path, "pecas/porta-azul-fechada.glb");
    assert.equal(getCryptPieceAsset("violet", true).path, "pecas/cripta-violeta-aberta.glb");
    assert.equal(getPieceAsset("camara-cripta")?.path, "pecas/camara-cripta.glb");
    assert.equal(getEquipmentAsset("short_sword")?.path, "equipamentos/espada-curta.glb");
    assert.equal(getEquipmentAsset("plate_armor")?.path, "equipamentos/armadura-de-placas.glb");

    const portal1 = getNecromancerPortalAsset("portal-1", "match-7");
    const portal2 = getNecromancerPortalAsset("portal-1", "match-7");
    assert.equal(portal1.id, portal2.id);

    assert.equal(
      resolveAssetUrl("herois/silas.glb", "/vigilia/"),
      "/vigilia/previews/herois/silas.glb",
    );
    assert.equal(ALL_ASSET_MANIFEST_ENTRIES.length, 127);
  });

  it("mantém escalas de heróis, inimigos e portas proporcionais ao tabuleiro (DEFAULT_TILE_SIZE = 5)", () => {
    for (const hero of Object.values(HERO_MANIFEST)) {
      assert.ok(
        hero.scale > 0.35 && hero.scale <= 0.48,
        `Escala fora da proporção para ${hero.id}: ${hero.scale}`,
      );
    }
    for (const enemy of Object.values(ENEMY_MANIFEST)) {
      assert.ok(
        enemy.scale > 0.34 && enemy.scale <= 0.46,
        `Escala fora da proporção para ${enemy.id}: ${enemy.scale}`,
      );
    }
    const door = getDoorPieceAsset("neutral", false);
    assert.ok(
      door.scale > 0.38 && door.scale <= 0.52,
      `Escala de porta fora da proporção: ${door.scale}`,
    );
  });

  it("configura DRACOLoader com caminho local /draco/ e garante os arquivos do decoder no Three.js", () => {
    assert.equal(resolveDracoDecoderPath("/"), "/draco/");
    assert.equal(resolveDracoDecoderPath("/vigilia"), "/vigilia/draco/");
    assert.equal(resolveDracoDecoderPath("/vigilia/"), "/vigilia/draco/");

    const dracoDir = path.join(repoRoot, "node_modules/three/examples/jsm/libs/draco/gltf");
    for (const file of ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]) {
      assert.equal(
        fs.existsSync(path.join(dracoDir, file)),
        true,
        `Arquivo de decoder Draco ausente: ${file}`,
      );
    }
  });
});
