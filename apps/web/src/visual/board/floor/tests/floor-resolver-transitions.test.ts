import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EXTERIOR_DOOR_EXCLUSION_RADIUS,
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  INTERIOR_DOOR_EXCLUSION_RADIUS,
  resolveBoardFloorPlan,
  validateFloorPlan,
} from "../index.ts";
import { makeSyntheticBoard } from "./floorTestHelpers.ts";

describe("Floor Resolver — Coerência de Cômodos e Gramática de Transições", () => {
  it("mantém roomGroupId e materialFamily coerentes em prédio multi-zona conectado por open", () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: "b0", x: 0, y: 0, category: "building" },
        { id: "b1", x: 1, y: 0, category: "building" },
        { id: "b2", x: 1, y: 1, category: "building" },
        { id: "b_sep", x: 0, y: 1, category: "building" },
      ],
      connections: [
        {
          id: "c_open_1",
          from: "b0",
          to: "b1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
        },
        {
          id: "c_open_2",
          from: "b1",
          to: "b2",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
        },
        {
          id: "c_wall",
          from: "b0",
          to: "b_sep",
          kind: "wall",
          passage: "blocked",
          visibility: "blocked",
          bidirectional: true,
        },
        {
          id: "c_door",
          from: "b_sep",
          to: "b2",
          kind: "door",
          passage: "blocked",
          visibility: "blocked",
          doorId: "door:interior:1",
          bidirectional: true,
        },
      ],
      doors: [
        {
          id: "door:interior:1",
          state: "closed",
          zones: ["b_sep", "b2"],
        },
      ],
    });

    const plan = resolveBoardFloorPlan({
      missionId: "multi-zone-building",
      assembledBoard: board,
    });

    const validation = validateFloorPlan(plan, board);
    assert.equal(validation.valid, true, JSON.stringify(validation.violations));

    const byId = new Map(plan.zones.map((z) => [z.zoneId, z]));
    const b0 = byId.get("b0")!;
    const b1 = byId.get("b1")!;
    const b2 = byId.get("b2")!;
    const bSep = byId.get("b_sep")!;

    assert.ok(b0.roomGroupId !== null);
    assert.equal(b0.roomGroupId, b1.roomGroupId);
    assert.equal(b1.roomGroupId, b2.roomGroupId);
    assert.equal(b0.materialFamily, b1.materialFamily);
    assert.equal(b1.materialFamily, b2.materialFamily);
    assert.notEqual(bSep.roomGroupId, b0.roomGroupId);

    const transitionsByKind = new Map<string, number>();
    for (const tr of plan.transitions) {
      transitionsByKind.set(tr.kind, (transitionsByKind.get(tr.kind) ?? 0) + 1);
    }
    assert.equal(transitionsByKind.get("interior-arch"), 2);
    assert.equal(transitionsByKind.get("interior-wall-trim"), 1);
    assert.equal(transitionsByKind.get("interior-door-threshold"), 1);
    assert.equal(transitionsByKind.get("outer-bevel-border"), 8);

    const doorEx = plan.doorExclusions.find((e) => e.doorId === "door:interior:1");
    assert.ok(doorEx);
    assert.equal(doorEx.radiusZones, INTERIOR_DOOR_EXCLUSION_RADIUS);
  });

  it("classifica todas as transições (open, door, wall, stairs/vault e outer-bevel-border) respeitando Y < 0.02", () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: "st0", x: 0, y: 0, category: "street" },
        { id: "st1", x: 1, y: 0, category: "street" },
        { id: "bld0", x: 0, y: 1, category: "building" },
        { id: "bld1", x: 1, y: 1, category: "building" },
        { id: "vlt0", x: 2, y: 0, category: "vault" },
        { id: "cor0", x: 2, y: 1, category: "corridor" },
      ],
      connections: [
        {
          id: "c1",
          from: "st0",
          to: "st1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
        },
        {
          id: "c2",
          from: "st0",
          to: "bld0",
          kind: "door",
          passage: "blocked",
          visibility: "blocked",
          doorId: "door:ext:1",
          bidirectional: true,
        },
        {
          id: "c3",
          from: "st1",
          to: "bld1",
          kind: "wall",
          passage: "blocked",
          visibility: "blocked",
          bidirectional: true,
        },
        {
          id: "c4",
          from: "bld0",
          to: "bld1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
        },
        {
          id: "c5",
          from: "st1",
          to: "vlt0",
          kind: "open",
          passage: "open",
          visibility: "clear",
          direction: "east",
          bidirectional: true,
        },
        {
          id: "c6",
          from: "bld1",
          to: "cor0",
          kind: "stairs",
          passage: "open",
          visibility: "clear",
          direction: "east",
          bidirectional: true,
        },
        {
          id: "c7",
          from: "vlt0",
          to: "cor0",
          kind: "wall",
          passage: "blocked",
          visibility: "blocked",
          bidirectional: true,
        },
      ],
      doors: [
        {
          id: "door:ext:1",
          state: "closed",
          zones: ["st0", "bld0"],
        },
      ],
    });

    const plan = resolveBoardFloorPlan({
      missionId: "all-transitions-showcase",
      assembledBoard: board,
    });

    const validation = validateFloorPlan(plan, board);
    assert.equal(validation.valid, true, JSON.stringify(validation.violations));

    const byPair = new Map(
      plan.transitions
        .filter((t) => t.toZoneId !== null)
        .map((t) => [`${t.fromZoneId}->${t.toZoneId}`, t]),
    );

    assert.equal(byPair.get("st0->st1")?.kind, "seamless-blend");
    assert.equal(byPair.get("st0->st1")?.maxElevationY, 0);

    assert.equal(byPair.get("st0->bld0")?.kind, "door-threshold-step");
    assert.equal(byPair.get("st0->bld0")?.hasStep, true);
    assert.equal(byPair.get("st0->bld0")?.doorId, "door:ext:1");
    assert.equal(byPair.get("st0->bld0")?.maxElevationY, 0.016);

    assert.equal(byPair.get("st1->bld1")?.kind, "cutaway-wall-trim");
    assert.equal(byPair.get("bld0->bld1")?.kind, "interior-arch");
    assert.equal(byPair.get("st1->vlt0")?.kind, "stairs-module");
    assert.equal(byPair.get("st1->vlt0")?.hasStep, true);
    assert.equal(byPair.get("bld1->cor0")?.kind, "stairs-module");
    assert.equal(byPair.get("bld1->cor0")?.direction, "east");

    const extDoorEx = plan.doorExclusions.find((e) => e.doorId === "door:ext:1");
    assert.ok(extDoorEx);
    assert.equal(extDoorEx.radiusZones, EXTERIOR_DOOR_EXCLUSION_RADIUS);
    assert.equal(extDoorEx.centerGlobalX, 0);
    assert.equal(extDoorEx.centerGlobalY, 0.5);

    for (const z of plan.zones) {
      assert.equal(z.surfaceY, FLOOR_SURFACE_Y);
    }
    for (const t of plan.transitions) {
      assert.ok(t.maxElevationY >= 0 && t.maxElevationY <= FLOOR_TRANSITION_MAX_Y);
      assert.ok(t.maxElevationY < FLOOR_NAVIGATION_OVERLAY_MIN_Y);
    }
    for (const d of plan.decals) {
      assert.equal(d.elevationY, FLOOR_DECAL_Y);
      assert.ok(d.elevationY < FLOOR_NAVIGATION_OVERLAY_MIN_Y);
    }
  });
});
