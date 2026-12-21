import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeBoardGridMetrics } from "../../coordinates.ts";
import type {
  BoardFloorPlan,
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorCategory,
  ZoneFloorSpec,
} from "../contractTypes.ts";
import {
  ROAD_MASK_EAST,
  ROAD_MASK_NORTH,
  ROAD_MASK_SOUTH,
  ROAD_MASK_WEST,
  computeRoadNetworkPlacements,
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

function makeTransition(params: {
  readonly edgeKey: string;
  readonly kind: EdgeTransitionKind;
  readonly fromZoneId: string;
  readonly toZoneId: string | null;
  readonly axis: EdgeAxis;
  readonly midpointGlobalX: number;
  readonly midpointGlobalY: number;
  readonly direction?: EdgeCardinalDirection;
}): EdgeTransitionSpec {
  return {
    edgeKey: params.edgeKey,
    kind: params.kind,
    fromZoneId: params.fromZoneId,
    toZoneId: params.toZoneId,
    axis: params.axis,
    midpointGlobalX: params.midpointGlobalX,
    midpointGlobalY: params.midpointGlobalY,
    direction: params.direction ?? (params.axis === "horizontal" ? "south" : "east"),
    hasStep: false,
    maxElevationY: 0.014,
  };
}

describe("Road Network Layer — Casos Canônicos e Topologia", () => {
  it("resolve explicitamente casos canônicos (cross, curvas, T, dead-ends, moss e isolada)", () => {
    const N = ROAD_MASK_NORTH;
    const E = ROAD_MASK_EAST;
    const S = ROAD_MASK_SOUTH;
    const W = ROAD_MASK_WEST;

    assert.deepEqual(resolveRoadVariantAndRotation(N | E | S | W, "z", 0), {
      variantId: "road_cobble_cross",
      rotationY: 0,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(E | S, "z", 0), {
      variantId: "road_cobble_curve",
      rotationY: 0,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(N | E, "z", 0), {
      variantId: "road_cobble_curve",
      rotationY: Math.PI / 2,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(N | W, "z", 0), {
      variantId: "road_cobble_curve",
      rotationY: Math.PI,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(S | W, "z", 0), {
      variantId: "road_cobble_curve",
      rotationY: -Math.PI / 2,
    });

    assert.deepEqual(resolveRoadVariantAndRotation(E | S | W, "z", 0), {
      variantId: "road_cobble_tee",
      rotationY: 0,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(N | S | W, "z", 0), {
      variantId: "road_cobble_tee",
      rotationY: -Math.PI / 2,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(N | E | W, "z", 0), {
      variantId: "road_cobble_tee",
      rotationY: Math.PI,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(N | E | S, "z", 0), {
      variantId: "road_cobble_tee",
      rotationY: Math.PI / 2,
    });

    assert.deepEqual(resolveRoadVariantAndRotation(N, "z", 0), {
      variantId: "road_cobble_to_dirt",
      rotationY: 0,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(E, "z", 0), {
      variantId: "road_cobble_to_dirt",
      rotationY: -Math.PI / 2,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(S, "z", 0), {
      variantId: "road_cobble_to_dirt",
      rotationY: Math.PI,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(W, "z", 0), {
      variantId: "road_cobble_to_dirt",
      rotationY: Math.PI / 2,
    });

    assert.deepEqual(resolveRoadVariantAndRotation(N | S, "z", 0, "street_cobble_moss"), {
      variantId: "road_cobble_moss_alley",
      rotationY: 0,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(E | W, "z", 0, "street_cobble_moss"), {
      variantId: "road_cobble_moss_alley",
      rotationY: Math.PI / 2,
    });
    assert.deepEqual(resolveRoadVariantAndRotation(0, "z", 0), {
      variantId: "road_cobble_cross",
      rotationY: 0,
    });
  });

  it("respeita paredes cutaway-wall-trim entre ruas adjacentes (bloqueia conexão na máscara)", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const z0 = makeZone(0, 0, "street");
    const z1 = makeZone(1, 0, "street");
    const z2 = makeZone(2, 0, "street");

    const wallBetween1And2 = makeTransition({
      edgeKey: "wall:1_0|2_0",
      kind: "cutaway-wall-trim",
      fromZoneId: z1.zoneId,
      toZoneId: z2.zoneId,
      axis: "vertical",
      midpointGlobalX: 1.5,
      midpointGlobalY: 0,
      direction: "east",
    });

    const placements = computeRoadNetworkPlacements(
      makePlan([z0, z1, z2], [wallBetween1And2]),
      metrics,
      3,
      0,
    );
    const byId = new Map(placements.map((p) => [p.zoneId, p]));

    assert.equal(byId.get(z0.zoneId)?.adjacencyMask, ROAD_MASK_EAST);
    assert.equal(byId.get(z0.zoneId)?.variantId, "road_cobble_to_dirt");
    assert.ok(Math.abs((byId.get(z0.zoneId)?.rotationY ?? 99) - -Math.PI / 2) < 1e-12);

    assert.equal(byId.get(z1.zoneId)?.adjacencyMask, ROAD_MASK_WEST);
    assert.equal(byId.get(z1.zoneId)?.variantId, "road_cobble_to_dirt");
    assert.ok(Math.abs((byId.get(z1.zoneId)?.rotationY ?? 99) - Math.PI / 2) < 1e-12);

    assert.equal(byId.get(z2.zoneId)?.adjacencyMask, 0);
    assert.equal(byId.get(z2.zoneId)?.variantId, "road_cobble_cross");
  });

  it("monta um cruzamento 3×3 em cruz com centro cross e 4 pontas dead-end orientadas corretamente", () => {
    const metrics = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }]);
    const plan = makePlan([
      makeZone(1, 0, "street"),
      makeZone(0, 1, "street"),
      makeZone(1, 1, "street"),
      makeZone(2, 1, "street"),
      makeZone(1, 2, "exit"),
      makeZone(0, 0, "building", "building_wood_dark"),
      makeZone(2, 0, "building", "building_wood_dark"),
      makeZone(0, 2, "corridor", "corridor_worn_brick"),
      makeZone(2, 2, "vault", "vault_carved_slate"),
    ]);

    const placements = computeRoadNetworkPlacements(plan, metrics, 3, 123);
    assert.equal(placements.length, 5);
    const byId = new Map(placements.map((p) => [p.zoneId, p]));

    assert.equal(byId.get("t0:z_1_1")?.variantId, "road_cobble_cross");
    assert.equal(byId.get("t0:z_1_1")?.rotationY, 0);

    assert.equal(byId.get("t0:z_1_0")?.variantId, "road_cobble_to_dirt");
    assert.ok(Math.abs((byId.get("t0:z_1_0")?.rotationY ?? 0) - Math.PI) < 1e-12);

    assert.equal(byId.get("t0:z_1_2")?.variantId, "road_cobble_to_dirt");
    assert.equal(byId.get("t0:z_1_2")?.rotationY, 0);

    assert.equal(byId.get("t0:z_0_1")?.variantId, "road_cobble_to_dirt");
    assert.ok(Math.abs((byId.get("t0:z_0_1")?.rotationY ?? 0) - -Math.PI / 2) < 1e-12);

    assert.equal(byId.get("t0:z_2_1")?.variantId, "road_cobble_to_dirt");
    assert.ok(Math.abs((byId.get("t0:z_2_1")?.rotationY ?? 0) - Math.PI / 2) < 1e-12);
  });
});
