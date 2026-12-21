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
  listAllManifestPaths,
  resolveEnemyVariantAsset,
} from "../assetRegistry.ts";
import { resolveDracoDecoderPath } from "../assetLoader.ts";

const repoRoot = fileURLToPath(new URL("../../../../../../", import.meta.url));
const previewsRoot = path.join(repoRoot, "previews");

describe("visual/assets manifest & deterministic registry", () => {
  it("valida que 100% dos caminhos GLB do manifesto existem fisicamente em previews/ (zero 404)", () => {
    const paths = listAllManifestPaths();
    assert.equal(paths.length, 106, "Esperado exatamente 106 GLBs ativos no manifesto");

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

  it("seleciona variantes de zumbis de forma determinística respeitando 5 Lerdos, 2 Corredores, 2 Balofos e 2 Abominações", () => {
    assert.equal(ENEMY_MANIFEST.lerdo.variants?.length, 5);
    assert.equal(ENEMY_MANIFEST.corredor.variants?.length, 2);
    assert.equal(ENEMY_MANIFEST.balofo.variants?.length, 2);
    assert.equal(ENEMY_MANIFEST.abominacao.variants?.length, 2);

    const a = resolveEnemyVariantAsset("walker", "z-17", "room-ABC");
    const b = resolveEnemyVariantAsset("walker", "z-17", "room-ABC");
    assert.equal(a?.id, b?.id);
    assert.equal(a?.path, b?.path);

    const seenWalkers = new Set<string>();
    for (let i = 0; i < 60; i += 1) {
      const resolved = resolveEnemyVariantAsset("walker", `walker-${i}`, "seed-42");
      if (resolved) seenWalkers.add(resolved.id);
    }
    assert.equal(seenWalkers.size, 5);
  });

  it("resolve portas, criptas, portais do Necromante, equipamentos e BASE_URL configurável", () => {
    assert.equal(getDoorPieceAsset("blue", false).path, "pecas/porta-azul-fechada.glb");
    assert.equal(getCryptPieceAsset("violet", true).path, "pecas/cripta-violeta-aberta.glb");
    assert.equal(getEquipmentAsset("short_sword")?.path, "equipamentos/espada-curta.glb");
    assert.equal(getEquipmentAsset("plate_armor")?.path, "equipamentos/armadura-de-placas.glb");

    const portal1 = getNecromancerPortalAsset("portal-1", "match-7");
    const portal2 = getNecromancerPortalAsset("portal-1", "match-7");
    assert.equal(portal1.id, portal2.id);

    assert.equal(
      resolveAssetUrl("herois/silas.glb", "/vigilia/"),
      "/vigilia/previews/herois/silas.glb",
    );
    assert.equal(ALL_ASSET_MANIFEST_ENTRIES.length, 106);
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
