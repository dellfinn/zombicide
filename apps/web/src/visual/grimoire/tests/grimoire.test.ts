import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ENEMY_CARD_CATALOG,
  ENEMY_CATEGORY_LABELS,
  resolveEnemyCardImageUrl,
} from "../enemyCardCatalog.ts";
import {
  SURVIVOR_CARD_CATALOG,
  formatSurvivorSkillId,
  resolveSurvivorCardImageUrl,
} from "../survivorCardCatalog.ts";
import { UNIFIED_CATALOG_SUMMARY, UNIFIED_EXPANSION_CATALOG } from "../unifiedExpansionCatalog.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const webPublicDir = path.resolve(__dirname, "../../../../public");
const repoRoot = path.resolve(__dirname, "../../../../../..");

test("catálogo de zumbis contém todos os 122 inimigos e os 5 base de Black Plague primeiro", () => {
  assert.equal(ENEMY_CARD_CATALOG.length, 122);

  const blackPlague = ENEMY_CARD_CATALOG.filter((e) => e.isBlackPlague);
  assert.equal(blackPlague.length, 5);

  const bpIds = new Set(blackPlague.map((e) => e.id));
  for (const requiredId of [
    "walker",
    "runner",
    "brute",
    "standard_necromancer",
    "standard_abomination",
  ]) {
    assert.ok(bpIds.has(requiredId), `Inimigo base Black Plague ausente: ${requiredId}`);
  }

  for (let i = 0; i < 5; i += 1) {
    assert.equal(ENEMY_CARD_CATALOG[i]?.isBlackPlague, true);
  }
});

test("todas as 105 artes de inimigos catalogadas existem fisicamente em apps/web/public/cards/enemies/", () => {
  const withArt = ENEMY_CARD_CATALOG.filter((e) => e.imagePath !== null);
  const withoutArt = ENEMY_CARD_CATALOG.filter((e) => e.imagePath === null);

  assert.equal(withArt.length, 105);
  assert.equal(withoutArt.length, 17);

  const missingFiles: string[] = [];
  for (const enemy of withArt) {
    const resolved = resolveEnemyCardImageUrl(enemy, "/");
    assert.ok(
      resolved?.startsWith("/cards/enemies/") === true,
      `Caminho inesperado para ${enemy.id}: ${resolved}`,
    );
    const diskPath = path.join(webPublicDir, enemy.imagePath!.replace(/^\/+/, ""));
    if (!existsSync(diskPath)) {
      missingFiles.push(enemy.imagePath!);
    }
  }

  assert.deepEqual(
    missingFiles,
    [],
    `Arquivos ausentes em public/cards/enemies/: ${missingFiles.join(", ")}`,
  );
});

test("resolveEnemyCardImageUrl respeita baseUrl customizado e retorna null para entradas sem arte", () => {
  const walker = ENEMY_CARD_CATALOG.find((e) => e.id === "walker");
  assert.ok(walker);
  assert.equal(resolveEnemyCardImageUrl(walker, "/"), "/cards/enemies/walkers/walker.webp");
  assert.equal(
    resolveEnemyCardImageUrl(walker, "/vigilia/"),
    "/vigilia/cards/enemies/walkers/walker.webp",
  );

  const noArt = ENEMY_CARD_CATALOG.find((e) => e.imagePath === null);
  assert.ok(noArt);
  assert.equal(resolveEnemyCardImageUrl(noArt, "/"), null);
});

test("todas as categorias presentes no catálogo de inimigos possuem rótulo em português", () => {
  const categories = new Set(ENEMY_CARD_CATALOG.map((e) => e.category));
  for (const cat of categories) {
    assert.ok(ENEMY_CATEGORY_LABELS[cat], `Categoria sem rótulo PT-BR: ${cat}`);
  }
});

test("catálogo de sobreviventes contém todos os 374 heróis, com os 6 base e 6 ultimate de Black Plague no topo", () => {
  assert.equal(SURVIVOR_CARD_CATALOG.length, 374);

  const core = SURVIVOR_CARD_CATALOG.filter((s) => s.isBlackPlagueCore);
  const ultimate = SURVIVOR_CARD_CATALOG.filter((s) => s.isBlackPlagueUltimate);
  assert.equal(core.length, 6);
  assert.equal(ultimate.length, 6);

  for (let i = 0; i < 6; i += 1) {
    assert.equal(SURVIVOR_CARD_CATALOG[i]?.isBlackPlagueCore, true);
  }
  for (let i = 6; i < 12; i += 1) {
    assert.equal(SURVIVOR_CARD_CATALOG[i]?.isBlackPlagueUltimate, true);
  }

  assert.equal(formatSurvivorSkillId("plus_1_free_[action]_action"), "+1 Free (Ação) Action");
});

test("todas as 324 artes de sobreviventes catalogadas existem fisicamente em apps/web/public/cards/survivors/", () => {
  const withArt = SURVIVOR_CARD_CATALOG.filter((s) => s.imagePath !== null);
  const withoutArt = SURVIVOR_CARD_CATALOG.filter((s) => s.imagePath === null);

  assert.equal(withArt.length, 324);
  assert.equal(withoutArt.length, 50);

  const missingFiles: string[] = [];
  for (const hero of withArt) {
    const resolved = resolveSurvivorCardImageUrl(hero, "/");
    assert.ok(
      resolved?.startsWith("/cards/survivors/") === true,
      `Caminho inesperado para ${hero.id}: ${resolved}`,
    );
    const diskPath = path.join(webPublicDir, hero.imagePath!.replace(/^\/+/, ""));
    if (!existsSync(diskPath)) {
      missingFiles.push(hero.imagePath!);
    }
  }

  assert.deepEqual(
    missingFiles,
    [],
    `Arquivos ausentes em public/cards/survivors/: ${missingFiles.join(", ")}`,
  );
});

test("catálogo unificado normaliza as 72 linhas em 71 caixas, funde Sean A. Murray e valida os 11 PDFs + 29 guias PT-BR", () => {
  assert.equal(UNIFIED_EXPANSION_CATALOG.length, 71);
  assert.equal(UNIFIED_CATALOG_SUMMARY.totalImagesCounted, 528);
  assert.equal(UNIFIED_CATALOG_SUMMARY.uniquePdfFiles, 11);
  assert.equal(UNIFIED_CATALOG_SUMMARY.digitalTextPdfs, 10);
  assert.equal(UNIFIED_CATALOG_SUMMARY.scanPdfsNeedingOcr, 1);
  assert.equal(UNIFIED_CATALOG_SUMMARY.boxesWithPtBrGuide, 29);

  // Verifica fusão de Special Guest Sean A. Murray (3 sobreviventes + 1 inimigo = 4 imagens)
  const sean = UNIFIED_EXPANSION_CATALOG.find((b) => b.name === "Special Guest Sean A. Murray");
  assert.ok(sean, "Special Guest Sean A. Murray ausente");
  assert.equal(sean.counts.survivors, 3);
  assert.equal(sean.counts.enemies, 1);
  assert.equal(sean.counts.totalImages, 4);
  assert.ok(sean.aliases.includes("Special Guest Sean A Murray"));

  // Verifica existência física de todos os PDFs referenciados
  const missingPdfs: string[] = [];
  for (const box of UNIFIED_EXPANSION_CATALOG) {
    if (box.pdf) {
      assert.equal(box.pdf.exists, true, `PDF marcado como ausente: ${box.pdf.relPath}`);
      const diskPdf = path.join(repoRoot, box.pdf.relPath);
      if (!existsSync(diskPdf)) {
        missingPdfs.push(box.pdf.relPath);
      }
    }
  }
  assert.deepEqual(missingPdfs, [], `PDFs ausentes no disco: ${missingPdfs.join(", ")}`);

  // Verifica que o JSON validado em docs/ existe
  assert.ok(existsSync(path.join(repoRoot, "docs/catalogo-unificado-validado.json")));
});
