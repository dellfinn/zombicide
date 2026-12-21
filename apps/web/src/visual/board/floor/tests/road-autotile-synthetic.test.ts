import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MASK_EAST,
  MASK_NORTH,
  MASK_SOUTH,
  MASK_WEST,
  ROAD_TEXTURE_BASE_URL,
  computeRoadAutoTiles,
} from "../roadAutoTile.ts";
import type { BoardFloorPlan, EdgeTransitionSpec, FloorCategory, ZoneFloorSpec } from "../types.ts";

function makeZone(
  zoneId: string,
  globalX: number,
  globalY: number,
  category: FloorCategory = "street",
): ZoneFloorSpec {
  return {
    zoneId,
    tileInstanceId: "t0",
    globalX,
    globalY,
    category,
    roomGroupId: null,
    materialFamily: "cobblestone",
    variantId: "street_cobble_clean",
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    surfaceY: 0,
  };
}

function makeWallTransition(fromZone: ZoneFloorSpec, toZone: ZoneFloorSpec): EdgeTransitionSpec {
  const isHorizontal = fromZone.globalX === toZone.globalX;
  const direction = isHorizontal
    ? toZone.globalY > fromZone.globalY
      ? "south"
      : "north"
    : toZone.globalX > fromZone.globalX
      ? "east"
      : "west";
  const canonicalPair =
    fromZone.zoneId < toZone.zoneId
      ? `${fromZone.zoneId}<->${toZone.zoneId}`
      : `${toZone.zoneId}<->${fromZone.zoneId}`;

  return {
    edgeKey: `edge:${canonicalPair}`,
    kind: "cutaway-wall-trim",
    fromZoneId: fromZone.zoneId,
    toZoneId: toZone.zoneId,
    axis: isHorizontal ? "horizontal" : "vertical",
    midpointGlobalX: (fromZone.globalX + toZone.globalX) / 2,
    midpointGlobalY: (fromZone.globalY + toZone.globalY) / 2,
    direction,
    hasStep: false,
    maxElevationY: 0.016,
  };
}

describe("Road Auto-Tiling — Tabuleiro Sintético e Bloqueio por Parede", () => {
  it("resolve reta, curva, T, cruzamento, fim de rua, zona isolada e bloqueia cutaway-wall-trim entre ruas", () => {
    const nEnd = makeZone("n_end", 1, 0, "spawn");
    const wEnd = makeZone("w_end", 0, 1, "street");
    const cross = makeZone("cross", 1, 1, "street");
    const eStraight = makeZone("e_straight", 2, 1, "street");
    const tee = makeZone("tee", 3, 1, "street");
    const curveSw = makeZone("curve_sw", 4, 1, "street");
    const sStraight = makeZone("s_straight", 1, 2, "street");
    const wallEnd = makeZone("wall_end", 3, 2, "street");
    const sEnd = makeZone("s_end", 4, 2, "exit");
    const isoStreet = makeZone("iso_street", 1, 3, "street");
    const building = makeZone("bld", 3, 3, "building");

    const plan: BoardFloorPlan = {
      missionId: "synthetic-roads",
      seed: 4242,
      zones: [
        nEnd,
        wEnd,
        cross,
        eStraight,
        tee,
        curveSw,
        sStraight,
        wallEnd,
        sEnd,
        isoStreet,
        building,
      ],
      transitions: [makeWallTransition(sStraight, isoStreet), makeWallTransition(wallEnd, sEnd)],
      decals: [],
      doorExclusions: [],
    };

    const placementsA = computeRoadAutoTiles(plan);
    const placementsB = computeRoadAutoTiles(plan);
    assert.deepEqual(placementsA, placementsB);

    assert.equal(placementsA.length, 10);
    const byId = new Map(placementsA.map((p) => [p.zoneId, p]));
    assert.equal(byId.has("bld"), false);

    assert.equal(byId.get("cross")?.mask, MASK_NORTH | MASK_EAST | MASK_SOUTH | MASK_WEST);
    assert.equal(byId.get("cross")?.variantId, "road_cobble_cross");
    assert.equal(byId.get("cross")?.rotationDeg, 0);

    assert.equal(byId.get("e_straight")?.mask, MASK_EAST | MASK_WEST);
    assert.ok(
      byId.get("e_straight")?.variantId === "road_cobble_straight" ||
        byId.get("e_straight")?.variantId === "road_cobble_moss_alley",
    );
    assert.equal(byId.get("e_straight")?.rotationDeg, 90);

    assert.equal(byId.get("tee")?.mask, MASK_EAST | MASK_SOUTH | MASK_WEST);
    assert.equal(byId.get("tee")?.variantId, "road_cobble_tee");
    assert.equal(byId.get("tee")?.rotationDeg, 0);

    assert.equal(byId.get("curve_sw")?.mask, MASK_SOUTH | MASK_WEST);
    assert.equal(byId.get("curve_sw")?.variantId, "road_cobble_curve");
    assert.equal(byId.get("curve_sw")?.rotationDeg, 90);

    assert.equal(byId.get("n_end")?.mask, MASK_SOUTH);
    assert.equal(byId.get("n_end")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("n_end")?.rotationDeg, 180);

    assert.equal(byId.get("w_end")?.mask, MASK_EAST);
    assert.equal(byId.get("w_end")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("w_end")?.rotationDeg, 90);

    assert.equal(byId.get("s_straight")?.mask, MASK_NORTH);
    assert.equal(byId.get("s_straight")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("s_straight")?.rotationDeg, 0);

    assert.equal(byId.get("wall_end")?.mask, MASK_NORTH);
    assert.equal(byId.get("wall_end")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("wall_end")?.rotationDeg, 0);

    assert.equal(byId.get("s_end")?.mask, MASK_NORTH);
    assert.equal(byId.get("s_end")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("s_end")?.rotationDeg, 0);

    assert.equal(byId.get("iso_street")?.mask, 0);
    assert.equal(byId.get("iso_street")?.variantId, "road_cobble_cross");
    assert.equal(byId.get("iso_street")?.rotationDeg, 0);

    for (const p of placementsA) {
      assert.equal(p.albedoUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_albedo.webp`);
      assert.equal(p.normalUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_normal.webp`);
      assert.equal(p.roughnessUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_roughness.webp`);
    }
  });
});
