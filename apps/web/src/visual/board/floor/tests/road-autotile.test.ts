import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleBoardGraph } from "../../../../../../../packages/engine/board/index.ts";
import { SCENARIO_CATALOG } from "../../../../../../../packages/engine/scenarios/catalog.ts";
import { TILE_DEFINITIONS } from "../../../../../../../packages/engine/scenarios/tiles.ts";
import { resolveBoardFloorPlan } from "../resolver.ts";
import {
  MASK_EAST,
  MASK_NORTH,
  MASK_SOUTH,
  MASK_WEST,
  ROAD_TEXTURE_BASE_URL,
  ROAD_VARIANT_IDS,
  computeRoadAutoTiles,
  resolveRoadTileFromMask,
  type RoadVariantId,
} from "../roadAutoTile.ts";
import type { FloorCategory } from "../types.ts";

describe("Road Auto-Tiling — Contrato e Máscaras 0..15", () => {
  it("expõe exatamente os identificadores, base URL e bits cardinais do contrato compartilhado", () => {
    assert.equal(ROAD_TEXTURE_BASE_URL, "/textures/floor/roads");
    assert.deepEqual(ROAD_VARIANT_IDS, [
      "road_cobble_straight",
      "road_cobble_curve",
      "road_cobble_tee",
      "road_cobble_cross",
      "road_cobble_to_dirt",
      "road_cobble_moss_alley",
    ]);
    assert.equal(MASK_NORTH, 1);
    assert.equal(MASK_EAST, 2);
    assert.equal(MASK_SOUTH, 4);
    assert.equal(MASK_WEST, 8);
  });

  it("mapeia todos os 16 valores de máscara (0..15) para variantes válidas e rotações ortogonais exatas", () => {
    const validIds = new Set<string>(ROAD_VARIANT_IDS);
    const validRotations = new Set<number>([0, 90, 180, 270]);

    const expectedTable: Record<
      number,
      { readonly variants: readonly RoadVariantId[]; readonly rotationDeg: 0 | 90 | 180 | 270 }
    > = {
      0: { variants: ["road_cobble_cross"], rotationDeg: 0 },
      [MASK_NORTH]: { variants: ["road_cobble_to_dirt"], rotationDeg: 0 },
      [MASK_EAST]: { variants: ["road_cobble_to_dirt"], rotationDeg: 90 },
      [MASK_SOUTH]: { variants: ["road_cobble_to_dirt"], rotationDeg: 180 },
      [MASK_WEST]: { variants: ["road_cobble_to_dirt"], rotationDeg: 270 },
      [MASK_NORTH | MASK_SOUTH]: {
        variants: ["road_cobble_straight", "road_cobble_moss_alley"],
        rotationDeg: 0,
      },
      [MASK_EAST | MASK_WEST]: {
        variants: ["road_cobble_straight", "road_cobble_moss_alley"],
        rotationDeg: 90,
      },
      [MASK_EAST | MASK_SOUTH]: { variants: ["road_cobble_curve"], rotationDeg: 0 },
      [MASK_SOUTH | MASK_WEST]: { variants: ["road_cobble_curve"], rotationDeg: 90 },
      [MASK_WEST | MASK_NORTH]: { variants: ["road_cobble_curve"], rotationDeg: 180 },
      [MASK_NORTH | MASK_EAST]: { variants: ["road_cobble_curve"], rotationDeg: 270 },
      [MASK_EAST | MASK_SOUTH | MASK_WEST]: { variants: ["road_cobble_tee"], rotationDeg: 0 },
      [MASK_SOUTH | MASK_WEST | MASK_NORTH]: { variants: ["road_cobble_tee"], rotationDeg: 90 },
      [MASK_WEST | MASK_NORTH | MASK_EAST]: { variants: ["road_cobble_tee"], rotationDeg: 180 },
      [MASK_NORTH | MASK_EAST | MASK_SOUTH]: { variants: ["road_cobble_tee"], rotationDeg: 270 },
      [MASK_NORTH | MASK_EAST | MASK_SOUTH | MASK_WEST]: {
        variants: ["road_cobble_cross"],
        rotationDeg: 0,
      },
    };

    assert.equal(Object.keys(expectedTable).length, 16);

    for (let mask = 0; mask < 16; mask++) {
      const result = resolveRoadTileFromMask(mask, `zone_${mask}`, 1337);
      const expected = expectedTable[mask];

      assert.ok(validIds.has(result.variantId), `Variant inválida para máscara ${mask}`);
      assert.ok(validRotations.has(result.rotationDeg), `Rotação inválida para máscara ${mask}`);
      assert.ok(
        expected.variants.includes(result.variantId),
        `Máscara ${mask}: esperado ${expected.variants.join("|")}, recebido ${result.variantId}`,
      );
      assert.equal(
        result.rotationDeg,
        expected.rotationDeg,
        `Máscara ${mask}: rotação esperada ${expected.rotationDeg}, recebida ${result.rotationDeg}`,
      );
    }
  });

  it("mantém determinismo estrito em chamadas repetidas e distribuição ~80/20 entre straight e moss_alley", () => {
    const sampleSize = 1000;
    let mossCountNS = 0;
    let straightCountNS = 0;
    let mossCountEW = 0;
    let straightCountEW = 0;

    for (let i = 0; i < sampleSize; i++) {
      const key = `street:${i % 25},${Math.floor(i / 25)}`;

      const nsA = resolveRoadTileFromMask(MASK_NORTH | MASK_SOUTH, key, 2026);
      const nsB = resolveRoadTileFromMask(MASK_NORTH | MASK_SOUTH, key, 2026);
      assert.deepEqual(nsA, nsB);
      assert.equal(nsA.rotationDeg, 0);

      if (nsA.variantId === "road_cobble_moss_alley") mossCountNS++;
      else if (nsA.variantId === "road_cobble_straight") straightCountNS++;
      else assert.ok(false, `Variante inesperada para N|S: ${nsA.variantId}`);

      const ewA = resolveRoadTileFromMask(MASK_EAST | MASK_WEST, key, 2026);
      const ewB = resolveRoadTileFromMask(MASK_EAST | MASK_WEST, key, 2026);
      assert.deepEqual(ewA, ewB);
      assert.equal(ewA.rotationDeg, 90);

      if (ewA.variantId === "road_cobble_moss_alley") mossCountEW++;
      else if (ewA.variantId === "road_cobble_straight") straightCountEW++;
      else assert.ok(false, `Variante inesperada para E|W: ${ewA.variantId}`);
    }

    assert.equal(mossCountNS + straightCountNS, sampleSize);
    assert.equal(mossCountEW + straightCountEW, sampleSize);

    const mossRatioNS = mossCountNS / sampleSize;
    const mossRatioEW = mossCountEW / sampleSize;

    assert.ok(
      mossRatioNS >= 0.14 && mossRatioNS <= 0.26,
      `Proporção de moss_alley (N|S) fora da faixa ~20%: ${(mossRatioNS * 100).toFixed(1)}%`,
    );
    assert.ok(
      mossRatioEW >= 0.14 && mossRatioEW <= 0.26,
      `Proporção de moss_alley (E|W) fora da faixa ~20%: ${(mossRatioEW * 100).toFixed(1)}%`,
    );
  });
});

describe("Road Auto-Tiling — Regressão nas Missões Oficiais", () => {
  it("calcula auto-tiling determinístico e válido para todas as 11 missões do SCENARIO_CATALOG", () => {
    const validIds = new Set<string>(ROAD_VARIANT_IDS);
    const eligibleCategories = new Set<FloorCategory>(["street", "spawn", "exit"]);

    for (const scenario of SCENARIO_CATALOG) {
      const assembled = assembleBoardGraph(TILE_DEFINITIONS, scenario.board.placements);
      const plan = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      });

      const expectedCount = plan.zones.filter((z) => eligibleCategories.has(z.category)).length;
      const placementsA = computeRoadAutoTiles(plan);
      const placementsB = computeRoadAutoTiles(plan);

      assert.equal(placementsA.length, expectedCount);
      assert.deepEqual(placementsA, placementsB);

      for (const p of placementsA) {
        assert.ok(p.mask >= 0 && p.mask <= 15);
        assert.ok(validIds.has(p.variantId));
        assert.ok([0, 90, 180, 270].includes(p.rotationDeg));
        assert.equal(p.albedoUrl, `/textures/floor/roads/${p.variantId}_albedo.webp`);
        assert.equal(p.normalUrl, `/textures/floor/roads/${p.variantId}_normal.webp`);
        assert.equal(p.roughnessUrl, `/textures/floor/roads/${p.variantId}_roughness.webp`);
      }
    }
  });
});
