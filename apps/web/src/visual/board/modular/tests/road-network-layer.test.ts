import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NAVIGATION_OVERLAY_MIN_Y, computeBoardGridMetrics } from "../../coordinates.ts";
import {
  FLOOR_DECAL_Y,
  FLOOR_SURFACE_Y,
  type BoardFloorPlan,
  type EdgeTransitionSpec,
  type FloorCategory,
  type ZoneFloorSpec,
} from "../contractTypes.ts";
import { globalZoneCoordToWorldXZ } from "../layoutMath.ts";
import {
  ROAD_MASK_EAST,
  ROAD_MASK_NORTH,
  ROAD_MASK_SOUTH,
  ROAD_MASK_WEST,
  ROAD_NETWORK_Y,
  ROAD_TEXTURE_BASE_URL,
  ROAD_VARIANT_IDS,
  computeRoadNetworkPlacements,
  getRoadVariantPbrUrls,
  resolveRoadVariantAndRotation,
} from "../roadOverlayMath.ts";

function makeZone(
  globalX: number,
  globalY: number,
  category: FloorCategory = "street",
  variantId = "street_cobble_dry",
): ZoneFloorSpec {
  return {
    zoneId: `t0:z_${globalX}_${globalY}`,
    tileInstanceId: "t0",
    globalX,
    globalY,
    category,
    roomGroupId: category === "building" ? "room-1" : null,
    materialFamily: category === "building" ? "wood-planks" : "cobblestone",
    variantId,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    surfaceY: 0,
  };
}

function makePlan(
  zones: readonly ZoneFloorSpec[],
  transitions: readonly EdgeTransitionSpec[] = [],
  seed = 42,
): BoardFloorPlan {
  return {
    missionId: "test-mission",
    seed,
    zones,
    transitions,
    decals: [],
    doorExclusions: [],
  };
}

function stepCCW(m: number): number {
  let out = 0;
  if ((m & ROAD_MASK_NORTH) !== 0) out |= ROAD_MASK_WEST;
  if ((m & ROAD_MASK_WEST) !== 0) out |= ROAD_MASK_SOUTH;
  if ((m & ROAD_MASK_SOUTH) !== 0) out |= ROAD_MASK_EAST;
  if ((m & ROAD_MASK_EAST) !== 0) out |= ROAD_MASK_NORTH;
  return out;
}

function rotateMaskByPlaneRotationZ(baseMask: number, rotationZ: number): number {
  const quarterCCW = ((Math.round(rotationZ / (Math.PI / 2)) % 4) + 4) % 4;
  let result = baseMask & 0b1111;
  for (let i = 0; i < quarterCCW; i++) {
    result = stepCCW(result);
  }
  return result;
}

describe("Road Network Layer — Contrato Vertical e URLs PBR", () => {
  it("define ROAD_NETWORK_Y === 0.0015 estritamente entre FLOOR_SURFACE_Y (0) e FLOOR_DECAL_Y (0.004)", () => {
    assert.equal(ROAD_NETWORK_Y, 0.0015);
    assert.ok(ROAD_NETWORK_Y > FLOOR_SURFACE_Y);
    assert.ok(ROAD_NETWORK_Y < FLOOR_DECAL_Y);
    assert.ok(ROAD_NETWORK_Y < NAVIGATION_OVERLAY_MIN_Y);
  });

  it("exporta os 6 ROAD_VARIANT_IDS reservados e gera URLs válidas sob /textures/floor/roads/road_", () => {
    assert.equal(ROAD_TEXTURE_BASE_URL, "/textures/floor/roads");
    assert.deepEqual(ROAD_VARIANT_IDS, [
      "road_cobble_straight",
      "road_cobble_curve",
      "road_cobble_tee",
      "road_cobble_cross",
      "road_cobble_to_dirt",
      "road_cobble_moss_alley",
    ]);

    for (const variantId of ROAD_VARIANT_IDS) {
      const urls = getRoadVariantPbrUrls(variantId);
      assert.equal(urls.albedo, `/textures/floor/roads/${variantId}_albedo.webp`);
      assert.equal(urls.normal, `/textures/floor/roads/${variantId}_normal.webp`);
      assert.equal(urls.roughness, `/textures/floor/roads/${variantId}_roughness.webp`);
    }
  });
});

describe("Road Network Layer — Alinhamento XZ e Filtragem de Categorias", () => {
  it("alinha posição XZ exatamente com globalZoneCoordToWorldXZ e ignora zonas internas (building, corridor, vault)", () => {
    const metrics = computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]);
    const gridSize = 3;
    const expectedCellSize = metrics.tileSize / gridSize;

    const plan = makePlan([
      makeZone(0, 0, "street"),
      makeZone(1, 0, "spawn"),
      makeZone(2, 0, "exit"),
      makeZone(0, 1, "building", "building_wood_dark"),
      makeZone(1, 1, "corridor", "corridor_worn_brick"),
      makeZone(2, 1, "vault", "vault_carved_slate"),
    ]);

    const placements = computeRoadNetworkPlacements(plan, metrics, gridSize, 42);
    assert.equal(placements.length, 3);
    assert.deepEqual(
      placements.map((p) => p.zoneId),
      ["t0:z_0_0", "t0:z_1_0", "t0:z_2_0"],
    );

    for (const p of placements) {
      const [expectedX, expectedZ] = globalZoneCoordToWorldXZ(
        p.globalX,
        p.globalY,
        metrics,
        gridSize,
      );
      assert.ok(Math.abs(p.position[0] - expectedX) < 1e-12);
      assert.equal(p.position[1], ROAD_NETWORK_Y);
      assert.ok(Math.abs(p.position[2] - expectedZ) < 1e-12);
      assert.ok(Math.abs(p.width - expectedCellSize) < 1e-12);
      assert.ok(Math.abs(p.depth - expectedCellSize) < 1e-12);
      assert.ok(p.textures.albedo.startsWith("/textures/floor/roads/road_"));
      assert.ok(p.textures.normal.startsWith("/textures/floor/roads/road_"));
      assert.ok(p.textures.roughness.startsWith("/textures/floor/roads/road_"));
    }
  });

  it("é 100% determinístico para o mesmo plano e seed", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const plan = makePlan([
      makeZone(0, 0, "street"),
      makeZone(1, 0, "street"),
      makeZone(2, 0, "street"),
      makeZone(1, 1, "street"),
      makeZone(1, 2, "spawn"),
    ]);

    assert.deepEqual(
      computeRoadNetworkPlacements(plan, metrics, 3, 99),
      computeRoadNetworkPlacements(plan, metrics, 3, 99),
    );
  });
});

describe("Road Network Layer — Todas as 15 Máscaras Não Vazias", () => {
  it("resolve com correspondência exata de conexões após rotação ortogonal", () => {
    const baseMaskByVariant: Record<string, number> = {
      road_cobble_straight: ROAD_MASK_NORTH | ROAD_MASK_SOUTH,
      road_cobble_moss_alley: ROAD_MASK_NORTH | ROAD_MASK_SOUTH,
      road_cobble_curve: ROAD_MASK_EAST | ROAD_MASK_SOUTH,
      road_cobble_tee: ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST,
      road_cobble_cross: ROAD_MASK_NORTH | ROAD_MASK_EAST | ROAD_MASK_SOUTH | ROAD_MASK_WEST,
      road_cobble_to_dirt: ROAD_MASK_NORTH,
    };

    for (let mask = 1; mask <= 15; mask++) {
      const { variantId, rotationY } = resolveRoadVariantAndRotation(mask, `zone-${mask}`, 7);
      const quarterTurns = rotationY / (Math.PI / 2);
      assert.ok(Math.abs(quarterTurns - Math.round(quarterTurns)) < 1e-12);
      assert.equal(rotateMaskByPlaneRotationZ(baseMaskByVariant[variantId], rotationY), mask);
    }
  });
});
