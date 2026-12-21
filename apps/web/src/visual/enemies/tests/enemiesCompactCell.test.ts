import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SLOT_PADDING,
  SAMPLE_ENEMY_DEFINITIONS,
  computeEnemySlotOffsets,
} from "../core.ts";
import type { EnemyLayoutInput, ZoneWorldBounds } from "../types";
import { buildSurvivorOccupiedSlotsByZone } from "../../survivors/zoneLayout.ts";

describe("Célula real de tabuleiro (1.667×1.667) — anti-sobreposição herói×zumbi e zumbi×zumbi", () => {
  const streetCell: ZoneWorldBounds = {
    zoneId: "t0:street_mid",
    tileId: "tile-0",
    center: [0, 0, 0],
    width: 5 / 3,
    depth: 5 / 3,
  };

  it("separa 1 sobrevivente + 1 a 3 zumbis na mesma célula sem clipping nem sobreposição", () => {
    const contested = new Set([streetCell.zoneId]);
    const occupiedByZone = buildSurvivorOccupiedSlotsByZone(
      [{ state: { entityId: "clovis", zoneId: streetCell.zoneId } }],
      { [streetCell.zoneId]: streetCell },
      contested,
      0.28,
    );
    const survivorSlots = occupiedByZone[streetCell.zoneId];
    assert.equal(survivorSlots.length, 1);
    assert.ok(
      Math.hypot(survivorSlots[0].position[0], survivorSlots[0].position[2]) > 0.15,
      "Sobrevivente deve sair do centro em zona contestada para dar espaço aos zumbis",
    );

    for (const enemyCount of [1, 2, 3]) {
      const enemies: EnemyLayoutInput[] = Array.from({ length: enemyCount }, (_, i) => ({
        id: `walker-${i + 1}`,
        typeId: "walker",
      }));
      const layout = computeEnemySlotOffsets(streetCell, enemies, {
        occupiedSlots: survivorSlots,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      });

      assert.equal(layout.placements.length, enemyCount);
      assert.equal(layout.hiddenEnemyIds.length, 0);

      for (const p of layout.placements) {
        const distToHero = Math.hypot(
          p.worldPosition[0] - survivorSlots[0].position[0],
          p.worldPosition[2] - survivorSlots[0].position[2],
        );
        assert.ok(
          distToHero >= p.baseRadius + survivorSlots[0].radius + DEFAULT_SLOT_PADDING - 1e-3,
        );
      }

      for (let i = 0; i < layout.placements.length; i += 1) {
        for (let j = i + 1; j < layout.placements.length; j += 1) {
          const a = layout.placements[i];
          const b = layout.placements[j];
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          );
          assert.ok(dist >= a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING - 1e-3);
        }
      }
    }
  });

  it("espalha de 2 a 4 zumbis pela área disponível da célula sem aglomerar no centro", () => {
    for (const enemyCount of [2, 3, 4]) {
      const enemies: EnemyLayoutInput[] = Array.from({ length: enemyCount }, (_, i) => ({
        id: `z-${i + 1}`,
        typeId: "walker",
      }));
      const layout = computeEnemySlotOffsets(streetCell, enemies, {
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      });

      assert.equal(layout.placements.length, enemyCount);
      assert.equal(layout.hiddenEnemyIds.length, 0);

      let minPairDist = Infinity;
      for (let i = 0; i < layout.placements.length; i += 1) {
        for (let j = i + 1; j < layout.placements.length; j += 1) {
          const a = layout.placements[i];
          const b = layout.placements[j];
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          );
          if (dist < minPairDist) minPairDist = dist;
          assert.ok(dist >= a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING - 1e-3);
        }
      }

      if (enemyCount === 2) {
        assert.ok(minPairDist >= 0.75);
      }
    }
  });

  it("garante ao menos 1 zumbi visível mesmo com 4 a 6 sobreviventes lotando uma célula compacta", () => {
    const compactCell: ZoneWorldBounds = {
      zoneId: "t0:c",
      tileId: "t0",
      center: [0, 0, 0],
      width: 1.475,
      depth: 1.5,
    };
    const contested = new Set([compactCell.zoneId]);
    const sixHeroes = ["clovis", "nelly", "baldric", "ann", "samson", "silas"].map((id) => ({
      state: { entityId: id, zoneId: compactCell.zoneId },
    }));
    const occupiedByZone = buildSurvivorOccupiedSlotsByZone(
      sixHeroes,
      { [compactCell.zoneId]: compactCell },
      contested,
      0.28,
    );

    const layout = computeEnemySlotOffsets(compactCell, [{ id: "runner-1", typeId: "runner" }], {
      occupiedSlots: occupiedByZone[compactCell.zoneId],
      definitions: SAMPLE_ENEMY_DEFINITIONS,
    });

    assert.equal(layout.placements.length, 1);
    assert.equal(layout.hiddenEnemyIds.length, 0);
    assert.equal(layout.showCrowdBadge, false);
  });
});
