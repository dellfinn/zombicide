import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ZoneWorldBounds } from "../types";

import { assignEntitiesToZoneSlots, computeZoneSlotOffsets } from "../zoneLayout.ts";

const STANDARD_ZONE: ZoneWorldBounds = {
  zoneId: "tile-2:z0",
  tileId: "tile-2",
  center: [0, 0, 0],
  width: 5,
  depth: 5,
};

const COMPACT_ZONE: ZoneWorldBounds = {
  zoneId: "tile-3:z0",
  tileId: "tile-3",
  center: [5, 0, -5],
  width: 2.5,
  depth: 2.5,
};

function assertAllVisibleWithinBoundsAndNonOverlapping(
  bounds: ZoneWorldBounds,
  slots: readonly {
    readonly worldPosition: readonly [number, number, number];
    readonly visible: boolean;
  }[],
  effectiveRadius: number,
): void {
  const visible = slots.filter((slot) => slot.visible);
  const minX = bounds.center[0] - bounds.width * 0.5 + effectiveRadius - 1e-3;
  const maxX = bounds.center[0] + bounds.width * 0.5 - effectiveRadius + 1e-3;
  const minZ = bounds.center[2] - bounds.depth * 0.5 + effectiveRadius - 1e-3;
  const maxZ = bounds.center[2] + bounds.depth * 0.5 - effectiveRadius + 1e-3;

  for (const slot of visible) {
    const [x, y, z] = slot.worldPosition;
    assert.equal(y, 0, "Base da miniatura deve apoiar exatamente em Y = 0");
    assert.ok(
      x >= minX && x <= maxX,
      `Posição X=${x} fora dos limites [${minX}, ${maxX}] da zona ${bounds.zoneId}`,
    );
    assert.ok(
      z >= minZ && z <= maxZ,
      `Posição Z=${z} fora dos limites [${minZ}, ${maxZ}] da zona ${bounds.zoneId}`,
    );
  }

  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const a = visible[i].worldPosition;
      const b = visible[j].worldPosition;
      const dist = Math.hypot(a[0] - b[0], a[2] - b[2]);
      assert.ok(
        dist + 1e-3 >= 2 * effectiveRadius,
        `Sobreposição detectada entre slots ${i} e ${j}: dist=${dist}, diâmetro=${2 * effectiveRadius}`,
      );
    }
  }
}

describe("computeZoneSlotOffsets (C02 anti-sobreposição e aglomeração)", () => {
  for (const count of [1, 2, 4, 6, 10]) {
    it(`distribui ${count} entidades na zona padrão sem sobreposição e dentro de ZoneWorldBounds`, () => {
      const result = computeZoneSlotOffsets(count, STANDARD_ZONE, 0.42);
      assert.equal(result.slots.length, count);
      assert.equal(result.summary.zoneId, STANDARD_ZONE.zoneId);
      assert.equal(result.summary.totalCount, count);
      assert.ok(result.summary.visibleCount >= 1);
      assert.equal(result.summary.visibleCount + result.summary.overflowCount, count);
      assertAllVisibleWithinBoundsAndNonOverlapping(
        STANDARD_ZONE,
        result.slots,
        result.summary.effectiveBaseRadius,
      );

      if (count === 1) {
        assert.deepEqual(result.slots[0].offset, [0, 0, 0]);
        assert.equal(result.summary.isCrowded, false);
        assert.equal(result.summary.badgeText, null);
      }
      if (count >= 6) {
        assert.equal(result.summary.isCrowded, true);
        assert.equal(result.summary.badgeText, String(count));
      }
      if (count === 10) {
        assert.equal(result.summary.overflowCount, 2);
        assert.equal(result.summary.visibleCount, 8);
        assert.equal(result.summary.badgeText, "10");
      }
    });
  }

  it("aciona resumo de aglomeração em zona compacta (2.5x2.5) mantendo visíveis sem sobreposição", () => {
    const result = computeZoneSlotOffsets(10, COMPACT_ZONE, 0.42);
    assert.equal(result.summary.totalCount, 10);
    assert.equal(result.summary.isCrowded, true);
    assert.equal(result.summary.badgeText, "10");
    assert.ok(result.summary.overflowCount > 0);
    assertAllVisibleWithinBoundsAndNonOverlapping(
      COMPACT_ZONE,
      result.slots,
      result.summary.effectiveBaseRadius,
    );
  });

  it("retorna layout vazio para 0 entidades", () => {
    const result = computeZoneSlotOffsets(0, STANDARD_ZONE);
    assert.equal(result.slots.length, 0);
    assert.equal(result.summary.totalCount, 0);
    assert.equal(result.summary.isCrowded, false);
    assert.equal(result.summary.badgeText, null);
  });

  it("mantém posições dentro de polígono customizado quando polygon é informado", () => {
    const diamondZone: ZoneWorldBounds = {
      zoneId: "poly:z0",
      tileId: "poly",
      center: [0, 0, 0],
      width: 4,
      depth: 4,
      polygon: [
        [0, 0, -2],
        [2, 0, 0],
        [0, 0, 2],
        [-2, 0, 0],
      ],
    };
    const result = computeZoneSlotOffsets(4, diamondZone, 0.35);
    assert.equal(result.summary.visibleCount, 4);
    for (const slot of result.slots) {
      const [x, y, z] = slot.worldPosition;
      assert.equal(y, 0);
      assert.ok(Math.abs(x) + Math.abs(z) <= 2 + 1e-3, `Ponto (${x}, ${z}) excedeu o losango`);
    }
  });
});

describe("assignEntitiesToZoneSlots (determinismo por entityId)", () => {
  it("mantém exatamente os mesmos slots e posições independente da ordem de entrada", () => {
    const orderA = ["surv-samson", "surv-ann", "surv-clovis", "surv-baldric", "surv-nelly"];
    const orderB = ["surv-nelly", "surv-clovis", "surv-samson", "surv-baldric", "surv-ann"];
    const orderC = ["surv-ann", "surv-baldric", "surv-clovis", "surv-nelly", "surv-samson"];
    const layoutA = assignEntitiesToZoneSlots(orderA, STANDARD_ZONE, 0.42);
    const layoutB = assignEntitiesToZoneSlots(orderB, STANDARD_ZONE, 0.42);
    const layoutC = assignEntitiesToZoneSlots(orderC, STANDARD_ZONE, 0.42);

    assert.deepEqual(layoutA.assignments, layoutB.assignments);
    assert.deepEqual(layoutA.assignments, layoutC.assignments);
    assert.deepEqual(layoutA.byEntityId, layoutB.byEntityId);
    assert.deepEqual(
      layoutA.assignments.map((item) => item.entityId),
      ["surv-ann", "surv-baldric", "surv-clovis", "surv-nelly", "surv-samson"],
    );
  });

  it("deduplica entityIds repetidos de forma determinística", () => {
    const layout = assignEntitiesToZoneSlots(
      ["surv-clovis", "surv-ann", "surv-clovis"],
      STANDARD_ZONE,
    );
    assert.equal(layout.summary.totalCount, 2);
    assert.equal(layout.assignments.length, 2);
  });
});
