import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleBoardGraph } from "../../../../../../../packages/engine/board/index.ts";
import type { ConnectionInput } from "../../../../../../../packages/engine/navigation/types.ts";
import { SCENARIO_CATALOG } from "../../../../../../../packages/engine/scenarios/catalog.ts";
import { TILE_DEFINITIONS } from "../../../../../../../packages/engine/scenarios/tiles.ts";
import {
  DEFAULT_FLOOR_MANIFEST,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
  parseFloorManifest,
  resolveBoardFloorPlan,
  validateFloorPlan,
} from "../index.ts";
import { makeSyntheticBoard, type GridCellInput } from "./floorTestHelpers.ts";

describe("Floor Catalog & Manifest Validation", () => {
  it("expõe exatamente 12 variantes e 6 decalques canônicos no DEFAULT_FLOOR_MANIFEST", () => {
    assert.equal(DEFAULT_FLOOR_MANIFEST.variants.length, 12);
    assert.equal(DEFAULT_FLOOR_MANIFEST.decals.length, 6);

    assert.deepEqual(
      DEFAULT_FLOOR_MANIFEST.variants.map((v) => v.id),
      [...RESERVED_FLOOR_VARIANT_IDS],
    );
    assert.deepEqual(
      DEFAULT_FLOOR_MANIFEST.decals.map((d) => d.id),
      [...RESERVED_FLOOR_DECAL_IDS],
    );

    const parsed = parseFloorManifest(structuredClone(DEFAULT_FLOOR_MANIFEST));
    assert.deepEqual(parsed, DEFAULT_FLOOR_MANIFEST);
  });

  it("rejeita manifestos inválidos ou com IDs duplicados", () => {
    assert.throws(() => parseFloorManifest(null), /objeto JSON/);
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          variants: [DEFAULT_FLOOR_MANIFEST.variants[0], DEFAULT_FLOOR_MANIFEST.variants[0]],
        }),
      /duplicado/,
    );
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          decals: [DEFAULT_FLOOR_MANIFEST.decals[0], DEFAULT_FLOOR_MANIFEST.decals[0]],
        }),
      /duplicado/,
    );
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          variants: [
            {
              ...DEFAULT_FLOOR_MANIFEST.variants[0],
              category: "lava",
            },
          ],
        }),
      /categoria desconhecida/,
    );
  });
});

describe("Floor Resolver — Determinismo, Variação e Anti-Repetição", () => {
  it("gera resultado estritamente determinístico para a mesma entrada e varia entre missões", () => {
    const mission1 = SCENARIO_CATALOG[1];
    const assembled = assembleBoardGraph(TILE_DEFINITIONS, mission1.board.placements);

    const planA = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
    });
    const planB = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
    });

    assert.deepEqual(planA, planB);

    const planOtherMission = resolveBoardFloorPlan({
      missionId: "scenario-alt-mission",
      assembledBoard: assembled,
    });
    const planOtherOffset = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
      seedOffset: 7,
    });

    assert.notEqual(planA.seed, planOtherMission.seed);
    assert.notEqual(planA.seed, planOtherOffset.seed);
    assert.notDeepEqual(
      planA.zones.map((z) => `${z.variantId}:${z.rotationDeg}:${z.flipX}:${z.flipY}`),
      planOtherMission.zones.map((z) => `${z.variantId}:${z.rotationDeg}:${z.flipX}:${z.flipY}`),
    );
  });

  it("evita repetição ortogonal em grade 4×4 de ruas e aplica simetria D4", () => {
    const cells: GridCellInput[] = [];
    const connections: ConnectionInput[] = [];

    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const id = `s_${x}_${y}`;
        cells.push({ id, x, y, category: "street" });
        if (x > 0) {
          connections.push({
            id: `c_h_${x}_${y}`,
            from: `s_${x - 1}_${y}`,
            to: id,
            kind: "open",
            passage: "open",
            visibility: "clear",
            bidirectional: true,
          });
        }
        if (y > 0) {
          connections.push({
            id: `c_v_${x}_${y}`,
            from: `s_${x}_${y - 1}`,
            to: id,
            kind: "open",
            passage: "open",
            visibility: "clear",
            bidirectional: true,
          });
        }
      }
    }

    const board = makeSyntheticBoard({ cells, connections });
    const plan = resolveBoardFloorPlan({
      missionId: "grid-4x4-street",
      assembledBoard: board,
    });

    const validation = validateFloorPlan(plan, board);
    assert.equal(validation.valid, true, JSON.stringify(validation.violations));

    const byCoord = new Map(plan.zones.map((z) => [`${z.globalX},${z.globalY}`, z]));
    for (const z of plan.zones) {
      const west = byCoord.get(`${z.globalX - 1},${z.globalY}`);
      const north = byCoord.get(`${z.globalX},${z.globalY - 1}`);
      if (west) {
        assert.notEqual(z.variantId, west.variantId, `Repetição oeste em ${z.zoneId}`);
      }
      if (north) {
        assert.notEqual(z.variantId, north.variantId, `Repetição norte em ${z.zoneId}`);
      }
    }

    const distinctRotations = new Set(plan.zones.map((z) => z.rotationDeg));
    assert.ok(distinctRotations.size >= 2, "Deve variar rotações D4 na grade 4×4");
  });

  it("respeita allowMirror=false impedindo flipX e flipY", () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: "e0", x: 0, y: 0, category: "exit" },
        { id: "e1", x: 1, y: 0, category: "exit" },
        { id: "e2", x: 2, y: 0, category: "exit" },
        { id: "e3", x: 3, y: 0, category: "exit" },
      ],
    });

    const plan = resolveBoardFloorPlan({
      missionId: "no-mirror-exit",
      assembledBoard: board,
    });

    for (const zone of plan.zones) {
      assert.equal(zone.variantId, "exit_sanctum_stone");
      assert.equal(zone.flipX, false);
      assert.equal(zone.flipY, false);
    }
    assert.equal(validateFloorPlan(plan, board).valid, true);
  });
});
