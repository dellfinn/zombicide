import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  STUDIO_EQUIPMENT_OPTIONS,
  STUDIO_MODELS,
  STUDIO_VISUAL_STATES,
  buildStudioUrl,
  evaluateClipCoverage,
  filterStudioModels,
  formatTimeSec,
  getStudioModelById,
  isDebugStudioPath,
  parseStudioModelIdFromSearch,
  parseStudioTabFromSearch,
} from "../studioCatalog.ts";

describe("Debug Studio 3D — Catálogo, validação de animações e rotas", () => {
  it("cataloga todos os 6 heróis e 43 inimigos/variantes com paths GLB e animações", () => {
    const heroes = STUDIO_MODELS.filter((m) => m.kind === "hero");
    const enemies = STUDIO_MODELS.filter((m) => m.kind === "enemy");

    assert.equal(heroes.length, 6);
    assert.equal(enemies.length, 43);
    assert.ok(heroes.some((h) => h.id === "ann"));
    assert.ok(heroes.some((h) => h.id === "baldric"));
    assert.ok(enemies.some((e) => e.id === "lerdo"));
    assert.ok(enemies.some((e) => e.id === "lerdo-01"));
    assert.ok(enemies.some((e) => e.id === "lerdo-v3"));
    assert.ok(enemies.some((e) => e.id === "corredor-05"));
    assert.ok(enemies.some((e) => e.id === "corredor-v5"));
    assert.ok(enemies.some((e) => e.id === "balofo-05"));
    assert.ok(enemies.some((e) => e.id === "balofo-v4"));
    assert.ok(enemies.some((e) => e.id === "abominacao-05"));
    assert.ok(enemies.some((e) => e.id === "necromante"));
    assert.ok(STUDIO_EQUIPMENT_OPTIONS.length >= 20);
    assert.equal(STUDIO_VISUAL_STATES.length, 9);

    for (const entry of STUDIO_MODELS) {
      assert.ok(entry.manifest.path.endsWith(".glb"), `${entry.id} precisa apontar para um .glb`);
      assert.ok(
        entry.manifest.animationPath?.endsWith(".glb") === true,
        `${entry.id} precisa apontar para um arquivo de animações .glb`,
      );
    }
  });

  it("filtra modelos por categoria (all/hero/enemy) e busca textual", () => {
    assert.equal(filterStudioModels(STUDIO_MODELS, "all", "").length, 49);
    assert.equal(filterStudioModels(STUDIO_MODELS, "hero", "").length, 6);
    assert.equal(filterStudioModels(STUDIO_MODELS, "enemy", "").length, 43);

    const annResults = filterStudioModels(STUDIO_MODELS, "all", "ann");
    assert.equal(annResults.length, 1);
    assert.equal(annResults[0].id, "ann");

    const walkerVariants = filterStudioModels(STUDIO_MODELS, "enemy", "lerd");
    assert.equal(walkerVariants.length, 12);
    assert.equal(filterStudioModels(STUDIO_MODELS, "enemy", "corredor").length, 12);
    assert.equal(filterStudioModels(STUDIO_MODELS, "enemy", "balofo").length, 11);
    assert.equal(filterStudioModels(STUDIO_MODELS, "enemy", "abomination").length, 7);
  });

  it("avalia cobertura de clipes esperados (presentes, ausentes e extras) sem sensibilidade a maiúsculas", () => {
    const ann = getStudioModelById("ann");
    const report = evaluateClipCoverage(ann.expectedClips, [
      "Repouso",
      "andar",
      "atacar",
      "morrer",
      "emote_custom",
    ]);

    assert.deepEqual(report.present, ["repouso", "andar", "atacar", "morrer"]);
    assert.deepEqual(report.missing, ["correr", "dano", "abrir", "magia"]);
    assert.deepEqual(report.extra, ["emote_custom"]);
    assert.equal(report.coverageRatio, 0.5);
  });

  it("reconhece rotas do Debug Studio e serializa/lê o modelo pela query string", () => {
    assert.equal(isDebugStudioPath("/debug/studio"), true);
    assert.equal(isDebugStudioPath("/studio/"), true);
    assert.equal(isDebugStudioPath("/", "?studio=1"), true);
    assert.equal(isDebugStudioPath("/partida/solo/cenario/0/rodada/1"), false);

    assert.equal(buildStudioUrl(), "/debug/studio");
    assert.equal(buildStudioUrl("baldric"), "/debug/studio?modelo=baldric");
    assert.equal(buildStudioUrl("samson", "pipeline"), "/debug/studio?modelo=samson&aba=pipeline");
    assert.equal(buildStudioUrl(undefined, "pipeline"), "/debug/studio?aba=pipeline");
    assert.equal(buildStudioUrl(undefined, "simulator"), "/debug/studio?aba=simulator");
    assert.equal(parseStudioModelIdFromSearch("?modelo=ann"), "ann");
    assert.equal(parseStudioModelIdFromSearch("?model=necromante"), "necromante");
    assert.equal(parseStudioModelIdFromSearch("?modelo=inexistente"), null);
    assert.equal(parseStudioTabFromSearch("?modelo=samson&aba=pipeline"), "pipeline");
    assert.equal(parseStudioTabFromSearch("?tab=qa"), "pipeline");
    assert.equal(parseStudioTabFromSearch("?aba=simulator"), "simulator");
    assert.equal(parseStudioTabFromSearch("?aba=loop"), "simulator");
    assert.equal(parseStudioTabFromSearch("?modelo=samson"), "inspector");
    assert.equal(formatTimeSec(1.234), "1.23s");
    assert.equal(formatTimeSec(-1), "0.00s");
  });
});
