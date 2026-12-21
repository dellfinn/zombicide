import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { GRIMOIRE_CATALOG_COUNTS } from "../catalogCounts.ts";
import {
  clearGrimoireCatalogCache,
  getCachedEnemyCatalog,
  getCachedExpansionCatalog,
  getCachedSurvivorCatalog,
  loadEnemyCatalog,
  loadExpansionCatalog,
  loadSurvivorCatalog,
} from "../catalogLoader.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const grimoireDir = path.resolve(__dirname, "..");
const webSrcDir = path.resolve(__dirname, "../../..");

test("loadEnemyCatalog carrega sob demanda os 122 inimigos com 105 artes e faz cache em memória", async () => {
  clearGrimoireCatalogCache();
  assert.equal(getCachedEnemyCatalog("/"), null);

  const [first, concurrent] = await Promise.all([loadEnemyCatalog("/"), loadEnemyCatalog("/")]);

  assert.equal(
    first,
    concurrent,
    "chamadas concorrentes devem compartilhar o mesmo resultado em cache",
  );
  assert.equal(first.length, GRIMOIRE_CATALOG_COUNTS.enemies);
  assert.equal(first.filter((e) => e.hasArt).length, GRIMOIRE_CATALOG_COUNTS.enemiesWithArt);
  assert.equal(first[0]?.isBlackPlague, true);
  assert.equal(getCachedEnemyCatalog("/"), first);

  const second = await loadEnemyCatalog("/");
  assert.equal(second, first, "chamada subsequente deve retornar referência em cache");

  const customBase = await loadEnemyCatalog("/vigilia/");
  assert.notEqual(customBase, first, "baseUrl distinto deve manter entrada separada no cache");
  const walker = customBase.find((e) => e.id === "walker");
  assert.equal(walker?.imageUrl, "/vigilia/cards/enemies/walkers/walker.webp");
});

test("loadSurvivorCatalog carrega sob demanda os 374 sobreviventes com 324 artes e aplica overlay jogável", async () => {
  clearGrimoireCatalogCache();
  assert.equal(getCachedSurvivorCatalog("/", false), null);

  const [rawFirst, rawConcurrent] = await Promise.all([
    loadSurvivorCatalog("/"),
    loadSurvivorCatalog("/"),
  ]);

  assert.equal(rawFirst, rawConcurrent);
  assert.equal(rawFirst.length, GRIMOIRE_CATALOG_COUNTS.survivors);
  assert.equal(rawFirst.filter((s) => s.hasArt).length, GRIMOIRE_CATALOG_COUNTS.survivorsWithArt);
  assert.equal(getCachedSurvivorCatalog("/", false), rawFirst);

  const withPlayable = await loadSurvivorCatalog("/", [
    {
      id: "clovis",
      name: "Clovis",
      role: "Cavaleiro",
      summary: "Resumo de teste",
      portraitUrl: "/portrait-clovis.webp",
      idCardUrl: "/id-clovis.webp",
      bodySpecialization: "Armadura",
      startingWeapons: "Espada",
      skills: [{ unlockAt: "blue", name: "+1 Ação de Combate", description: "Teste" }],
    },
  ]);

  assert.notEqual(withPlayable, rawFirst);
  assert.equal(getCachedSurvivorCatalog("/", true), withPlayable);
  const clovis = withPlayable.find((s) => s.id === "clovis");
  assert.ok(clovis);
  assert.equal(clovis.isPlayable, true);
  assert.equal(clovis.role, "Cavaleiro");
  assert.equal(clovis.startingWeapons, "Espada");
  assert.equal(clovis.playableSkills.length, 1);
});

test("loadExpansionCatalog carrega sob demanda as 71 caixas, 11 PDFs e 29 guias PT-BR com cache", async () => {
  clearGrimoireCatalogCache();
  assert.equal(getCachedExpansionCatalog(), null);

  const [first, concurrent] = await Promise.all([loadExpansionCatalog(), loadExpansionCatalog()]);

  assert.equal(first, concurrent);
  assert.equal(first.entries.length, GRIMOIRE_CATALOG_COUNTS.expansions);
  assert.equal(first.meta.summary.uniquePdfFiles, GRIMOIRE_CATALOG_COUNTS.uniquePdfFiles);
  assert.equal(first.meta.summary.boxesWithPtBrGuide, GRIMOIRE_CATALOG_COUNTS.boxesWithPtBrGuide);
  assert.equal(getCachedExpansionCatalog(), first);

  const cached = await loadExpansionCatalog();
  assert.equal(cached, first);
});

test("clearGrimoireCatalogCache limpa todos os caches de catálogos", async () => {
  await Promise.all([loadEnemyCatalog("/"), loadSurvivorCatalog("/"), loadExpansionCatalog()]);
  assert.ok(getCachedEnemyCatalog("/"));
  assert.ok(getCachedSurvivorCatalog("/", false));
  assert.ok(getCachedExpansionCatalog());

  clearGrimoireCatalogCache();
  assert.equal(getCachedEnemyCatalog("/"), null);
  assert.equal(getCachedSurvivorCatalog("/", false), null);
  assert.equal(getCachedExpansionCatalog(), null);
});

test("main.tsx e GrimoireScreen.tsx não importam estaticamente os catálogos pesados do Grimório", () => {
  const mainSource = readFileSync(path.join(webSrcDir, "main.tsx"), "utf8");
  const grimoireScreenSource = readFileSync(path.join(grimoireDir, "GrimoireScreen.tsx"), "utf8");
  const lightweightSource = readFileSync(path.join(grimoireDir, "lightweightData.ts"), "utf8");

  // main.tsx deve usar lazy() para GrimoireScreen e DebugStudio
  assert.equal(
    /import\s+\{[^}]*GrimoireScreen[^}]*\}\s+from\s+['"]\.\/visual\/grimoire['"]/.test(mainSource),
    false,
    "main.tsx não deve importar GrimoireScreen estaticamente",
  );
  assert.match(
    mainSource,
    /lazy\(\s*\(\)\s*=>\s*import\(['"]\.\/visual\/grimoire\/GrimoireScreen['"]\)/,
  );
  assert.match(
    mainSource,
    /lazy\(\s*\(\)\s*=>\s*import\(['"]\.\/visual\/studio\/DebugStudio['"]\)/,
  );

  // GrimoireScreen.tsx e lightweightData.ts não podem importar estaticamente os catálogos gigantes
  for (const heavyModule of [
    "survivorCardCatalog",
    "enemyCardCatalog",
    "unifiedExpansionCatalog",
    "grimoireData",
  ]) {
    const staticImportRe = new RegExp(
      `import\\s+(?!type\\b)[^;]*from\\s+['"][^'"]*${heavyModule}['"]`,
    );
    assert.equal(
      staticImportRe.test(grimoireScreenSource),
      false,
      `GrimoireScreen.tsx não deve importar estaticamente ${heavyModule}`,
    );
    assert.equal(
      staticImportRe.test(lightweightSource),
      false,
      `lightweightData.ts não deve importar estaticamente ${heavyModule}`,
    );
  }
});
