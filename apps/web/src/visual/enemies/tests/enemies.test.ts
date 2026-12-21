import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CORE_DEFAULT_TILE_SIZE as DEFAULT_TILE_SIZE,
  CORE_MINIATURE_BASE_Y as MINIATURE_BASE_Y,
  DEFAULT_SLOT_PADDING,
  DEFAULT_ZONE_MARGIN,
  ENEMY_ARCHETYPE_SPECS,
  SAMPLE_ENEMY_DEFINITIONS,
  SAMPLE_SURVIVOR_SLOTS,
  SAMPLE_ZONE_BOUNDS,
  computeEnemySlotOffsets,
  createFixtureHorde,
  getEnemyVisualSpec,
  quarterTurnToRadians,
  resolveEnemyArchetype,
  sampleEnemyAnimation,
  summarizeEnemyCrowd,
} from "../core.ts";
import type { EnemyLayoutInput, OccupiedSlot, ZoneWorldBounds } from "../types";

function reverseCopy<T>(items: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = items.length - 1; i >= 0; i -= 1) out.push(items[i]);
  return out;
}

describe("Enemy visual archetypes & Shared 3D contract", () => {
  it("differentiates scale, baseRadius, bodyHeight and baseRing color across canonical archetypes", () => {
    const archetypes = ["walker", "runner", "fatty", "necromancer", "abomination"] as const;
    const specs = archetypes.map((a) => ENEMY_ARCHETYPE_SPECS[a]);

    assert.equal(new Set(specs.map((s) => s.palette.baseRing)).size, archetypes.length);
    assert.equal(new Set(specs.map((s) => s.baseRadius)).size, archetypes.length);
    assert.equal(new Set(specs.map((s) => s.scale)).size, archetypes.length);

    assert.ok(ENEMY_ARCHETYPE_SPECS.runner.baseRadius < ENEMY_ARCHETYPE_SPECS.walker.baseRadius);
    assert.ok(ENEMY_ARCHETYPE_SPECS.walker.baseRadius < ENEMY_ARCHETYPE_SPECS.fatty.baseRadius);
    assert.ok(
      ENEMY_ARCHETYPE_SPECS.fatty.baseRadius < ENEMY_ARCHETYPE_SPECS.abomination.baseRadius,
    );
    assert.ok(
      ENEMY_ARCHETYPE_SPECS.abomination.bodyHeight > ENEMY_ARCHETYPE_SPECS.necromancer.bodyHeight,
    );
  });

  it("resolves PT/EN aliases and falls back deterministically to generic for unknown types", () => {
    assert.equal(resolveEnemyArchetype("walker"), "walker");
    assert.equal(resolveEnemyArchetype("Caminhante"), "walker");
    assert.equal(resolveEnemyArchetype("CORREDOR_ELITE"), "runner");
    assert.equal(resolveEnemyArchetype("Balofo"), "fatty");
    assert.equal(resolveEnemyArchetype("Abominação"), "abomination");
    assert.equal(resolveEnemyArchetype("necromante"), "necromancer");
    assert.equal(resolveEnemyArchetype("spectral_dragon_xyz"), "generic");
    assert.equal(resolveEnemyArchetype(""), "generic");

    const fallbackSpec = getEnemyVisualSpec("unknown_cult_beast");
    assert.equal(fallbackSpec.archetype, "generic");
    assert.ok(fallbackSpec.scale > 0);
    assert.ok(fallbackSpec.baseRadius > 0);
    assert.equal(fallbackSpec.palette.baseRing, ENEMY_ARCHETYPE_SPECS.generic.palette.baseRing);
  });

  it("converts QuarterTurn clockwise degrees to Three.js rotationY radians", () => {
    assert.equal(quarterTurnToRadians(0), 0);
    assert.ok(Math.abs(quarterTurnToRadians(90) - -Math.PI / 2) < 1e-9);
    assert.ok(Math.abs(quarterTurnToRadians(180) - -Math.PI) < 1e-9);
    assert.ok(Math.abs(quarterTurnToRadians(270) - -(3 * Math.PI) / 2) < 1e-9);
  });
});

describe("computeEnemySlotOffsets (1, 5, 12, 25 enemies)", () => {
  const zoneBounds: ZoneWorldBounds = SAMPLE_ZONE_BOUNDS["zone-center"];
  const survivors: readonly OccupiedSlot[] = SAMPLE_SURVIVOR_SLOTS["zone-center"];

  for (const count of [1, 5, 12, 25]) {
    it(`distributes ${count} enemies deterministically without collisions and within ZoneWorldBounds`, () => {
      const horde = createFixtureHorde(zoneBounds.zoneId, count);
      const reversedHorde = reverseCopy(horde);

      const layoutA = computeEnemySlotOffsets(zoneBounds, horde, {
        occupiedSlots: survivors,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      });
      const layoutB = computeEnemySlotOffsets(zoneBounds, reversedHorde, {
        occupiedSlots: survivors,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      });

      assert.deepEqual(layoutA.placements, layoutB.placements);
      assert.deepEqual(layoutA.hiddenEnemyIds, layoutB.hiddenEnemyIds);
      assert.deepEqual(layoutA.crowdSummary, layoutB.crowdSummary);
      assert.equal(layoutA.placements.length + layoutA.hiddenEnemyIds.length, count);
      assert.equal(layoutA.crowdSummary.totalCount, count);

      for (const p of layoutA.placements) {
        assert.equal(p.worldPosition[1], MINIATURE_BASE_Y);
        const minX =
          zoneBounds.center[0] - zoneBounds.width / 2 + DEFAULT_ZONE_MARGIN + p.baseRadius;
        const maxX =
          zoneBounds.center[0] + zoneBounds.width / 2 - DEFAULT_ZONE_MARGIN - p.baseRadius;
        const minZ =
          zoneBounds.center[2] - zoneBounds.depth / 2 + DEFAULT_ZONE_MARGIN + p.baseRadius;
        const maxZ =
          zoneBounds.center[2] + zoneBounds.depth / 2 - DEFAULT_ZONE_MARGIN - p.baseRadius;
        assert.ok(p.worldPosition[0] >= minX - 1e-3 && p.worldPosition[0] <= maxX + 1e-3);
        assert.ok(p.worldPosition[2] >= minZ - 1e-3 && p.worldPosition[2] <= maxZ + 1e-3);

        for (const s of survivors) {
          const dist = Math.hypot(
            p.worldPosition[0] - s.position[0],
            p.worldPosition[2] - s.position[2],
          );
          const minDist = p.baseRadius + s.radius + DEFAULT_SLOT_PADDING;
          assert.ok(dist >= minDist - 1e-3);
        }
      }

      for (let i = 0; i < layoutA.placements.length; i += 1) {
        for (let j = i + 1; j < layoutA.placements.length; j += 1) {
          const a = layoutA.placements[i];
          const b = layoutA.placements[j];
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          );
          assert.ok(dist >= a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING - 1e-3);
        }
      }

      if (count >= 12) {
        assert.equal(layoutA.showCrowdBadge, true);
        assert.ok(layoutA.hiddenEnemyIds.length > 0);
        assert.ok(layoutA.placements.some((p) => p.archetype === "abomination"));
      }
    });
  }

  it("respects reservedAreas and polygon ZoneWorldBounds", () => {
    const polygonZone: ZoneWorldBounds = {
      zoneId: "zone-poly",
      tileId: "tile-4V",
      center: [DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE],
      width: 4,
      depth: 4,
      polygon: [
        [DEFAULT_TILE_SIZE - 2, 0, DEFAULT_TILE_SIZE - 2],
        [DEFAULT_TILE_SIZE + 2, 0, DEFAULT_TILE_SIZE - 2],
        [DEFAULT_TILE_SIZE + 2, 0, DEFAULT_TILE_SIZE + 2],
        [DEFAULT_TILE_SIZE - 2, 0, DEFAULT_TILE_SIZE + 2],
      ],
    };
    const enemies: EnemyLayoutInput[] = [
      { id: "e-1", typeId: "walker" },
      { id: "e-2", typeId: "runner" },
      { id: "e-3", typeId: "fatty" },
    ];
    const layout = computeEnemySlotOffsets(polygonZone, enemies, {
      reservedAreas: [
        { kind: "circle", center: [DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE], radius: 0.75 },
      ],
    });
    assert.equal(layout.placements.length, 3);
    for (const p of layout.placements) {
      const distFromCenter = Math.hypot(
        p.worldPosition[0] - DEFAULT_TILE_SIZE,
        p.worldPosition[2] - DEFAULT_TILE_SIZE,
      );
      assert.ok(distFromCenter >= 0.75 + p.baseRadius + DEFAULT_SLOT_PADDING - 1e-3);
    }
  });
});

describe("summarizeEnemyCrowd & sampleEnemyAnimation", () => {
  it("accurately counts mixed enemy types in crowded zones and formats deterministic badgeLabel", () => {
    const enemies: EnemyLayoutInput[] = [
      { id: "w1", typeId: "walker" },
      { id: "w2", typeId: "walker" },
      { id: "w3", typeId: "walker" },
      { id: "r1", typeId: "runner" },
      { id: "r2", typeId: "runner" },
      { id: "f1", typeId: "fatty" },
      { id: "a1", typeId: "abomination" },
      { id: "n1", typeId: "necromancer" },
      { id: "u1", typeId: "custom_ghoul" },
    ];
    const summary = summarizeEnemyCrowd(enemies, SAMPLE_ENEMY_DEFINITIONS, 6);
    assert.equal(summary.totalCount, 9);
    assert.equal(summary.isCrowded, true);
    assert.deepEqual(
      summary.byType.map((item) => [item.typeId, item.count]),
      [
        ["abomination", 1],
        ["necromancer", 1],
        ["fatty", 1],
        ["runner", 2],
        ["walker", 3],
        ["custom_ghoul", 1],
      ],
    );
    assert.ok(summary.badgeLabel.startsWith("×9"));
    assert.ok(summary.badgeLabel.includes("1Abo"));
    assert.ok(summary.badgeLabel.includes("3Cam"));
    assert.equal(summarizeEnemyCrowd([]).totalCount, 0);
  });

  it("idles with active=false when not targeted, and animates cleanly for damaged/eliminated/moving/attacking", () => {
    const idle = sampleEnemyAnimation({ state: "idle", elapsedSec: 0, toPosition: [1, 0, 2] });
    assert.equal(idle.active, false);
    assert.equal(idle.visible, true);

    const targeted = sampleEnemyAnimation({
      state: "targeted",
      elapsedSec: 0.35,
      toPosition: [1, 0, 2],
    });
    assert.equal(targeted.active, true);

    const damagedMid = sampleEnemyAnimation({
      state: "damaged",
      elapsedSec: 0.1,
      toPosition: [1, 0, 2],
    });
    assert.equal(damagedMid.active, true);
    assert.ok(damagedMid.emissiveIntensity > 0);
    assert.equal(
      sampleEnemyAnimation({ state: "damaged", elapsedSec: 1.0, toPosition: [1, 0, 2] }).active,
      false,
    );

    const eliminatedDone = sampleEnemyAnimation({
      state: "eliminated",
      elapsedSec: 1.0,
      toPosition: [1, 0, 2],
    });
    assert.equal(eliminatedDone.visible, false);
    assert.equal(eliminatedDone.scale, 0);

    const movingStart = sampleEnemyAnimation({
      state: "moving",
      elapsedSec: 0,
      fromPosition: [0, 0, 0],
      toPosition: [5, 0, 0],
    });
    assert.ok(Math.abs(movingStart.offsetX - -5) < 1e-6);
    const movingDone = sampleEnemyAnimation({
      state: "moving",
      elapsedSec: 1.0,
      fromPosition: [0, 0, 0],
      toPosition: [5, 0, 0],
    });
    assert.equal(movingDone.offsetX, 0);
    assert.equal(movingDone.active, false);

    const attackingMid = sampleEnemyAnimation({
      state: "attacking",
      elapsedSec: 0.19,
      toPosition: [0, 0, 0],
      targetPosition: [0, 0, 2],
    });
    assert.ok(attackingMid.offsetZ > 0);
    assert.equal(attackingMid.active, true);
  });
});
