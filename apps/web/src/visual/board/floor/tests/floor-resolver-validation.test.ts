import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assembleBoardGraph } from "../../../../../../../packages/engine/board/index.ts";
import { SCENARIO_CATALOG } from "../../../../../../../packages/engine/scenarios/catalog.ts";
import { TILE_DEFINITIONS } from "../../../../../../../packages/engine/scenarios/tiles.ts";
import {
  DEFAULT_FLOOR_MANIFEST,
  parseFloorManifest,
  resolveBoardFloorPlan,
  validateFloorPlan,
  type BoardFloorPlan,
  type FloorTextureManifest,
} from "../index.ts";
import { makeSyntheticBoard } from "./floorTestHelpers.ts";

describe("Floor Resolver — Exclusão de Decalques em Portas e Validador", () => {
  it("descarta decalques que invadiriam qualquer DoorExclusionZone", () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: "s0", x: 0, y: 0, category: "street" },
        { id: "b0", x: 1, y: 0, category: "building" },
        { id: "s1", x: 0, y: 1, category: "street" },
        { id: "b1", x: 1, y: 1, category: "building" },
      ],
      connections: [
        {
          id: "c_d1",
          from: "s0",
          to: "b0",
          kind: "door",
          passage: "blocked",
          visibility: "blocked",
          doorId: "d1",
          bidirectional: true,
        },
        {
          id: "c_d2",
          from: "s1",
          to: "b1",
          kind: "door",
          passage: "blocked",
          visibility: "blocked",
          doorId: "d2",
          bidirectional: true,
        },
        {
          id: "c_d3",
          from: "s0",
          to: "s1",
          kind: "open",
          passage: "open",
          visibility: "clear",
          bidirectional: true,
        },
        {
          id: "c_d4",
          from: "b0",
          to: "b1",
          kind: "door",
          passage: "blocked",
          visibility: "blocked",
          doorId: "d3",
          bidirectional: true,
        },
      ],
      doors: [
        { id: "d1", state: "closed", zones: ["s0", "b0"] },
        { id: "d2", state: "closed", zones: ["s1", "b1"] },
        { id: "d3", state: "closed", zones: ["b0", "b1"] },
      ],
    });

    for (let seedOffset = 0; seedOffset < 25; seedOffset++) {
      const plan = resolveBoardFloorPlan({
        missionId: "door-exclusion-stress",
        assembledBoard: board,
        seedOffset,
      });

      const result = validateFloorPlan(plan, board);
      assert.equal(result.valid, true, JSON.stringify(result.violations));

      const zoneById = new Map(plan.zones.map((z) => [z.zoneId, z]));
      for (const decal of plan.decals) {
        const z = zoneById.get(decal.zoneId)!;
        for (const ex of plan.doorExclusions) {
          const dist = Math.hypot(
            z.globalX + decal.offsetU - ex.centerGlobalX,
            z.globalY + decal.offsetV - ex.centerGlobalY,
          );
          assert.ok(dist > ex.radiusZones);
        }
      }
    }
  });

  it("detecta violações deliberadas no validateFloorPlan", () => {
    const mission = SCENARIO_CATALOG[0];
    const assembled = assembleBoardGraph(TILE_DEFINITIONS, mission.board.placements);
    const validPlan = resolveBoardFloorPlan({
      missionId: mission.id,
      assembledBoard: assembled,
    });

    assert.equal(validateFloorPlan(validPlan, assembled).valid, true);

    const doorEx = validPlan.doorExclusions.at(0);
    assert.ok(doorEx !== undefined, "Cenário 0 deve possuir ao menos uma porta");
    const zoneNearDoor = validPlan.zones.find(
      (z) => Math.hypot(z.globalX - doorEx.centerGlobalX, z.globalY - doorEx.centerGlobalY) <= 0.6,
    )!;

    const corrupted: BoardFloorPlan = {
      ...validPlan,
      transitions: [
        ...validPlan.transitions,
        {
          ...validPlan.transitions[0],
          maxElevationY: 0.025,
        },
      ],
      decals: [
        ...validPlan.decals,
        {
          id: "bad-decal",
          decalId: "decal_cracks",
          zoneId: zoneNearDoor.zoneId,
          offsetU: Math.max(-0.35, Math.min(0.35, doorEx.centerGlobalX - zoneNearDoor.globalX)),
          offsetV: Math.max(-0.35, Math.min(0.35, doorEx.centerGlobalY - zoneNearDoor.globalY)),
          scale: 0.35,
          rotationRad: 0,
          opacity: 0.5,
          elevationY: 0.021,
        },
      ],
    };

    const report = validateFloorPlan(corrupted, assembled);
    assert.equal(report.valid, false);
    const codes = new Set(report.violations.map((v) => v.code));
    assert.ok(codes.has("DUPLICATE_EDGE_KEY"));
    assert.ok(codes.has("INVALID_TRANSITION_ELEVATION"));
    assert.ok(codes.has("INVALID_DECAL_ELEVATION"));
    assert.ok(codes.has("DECAL_IN_DOOR_EXCLUSION"));
  });

  it("aceita manifesto customizado validado por parseFloorManifest", () => {
    const customManifest: FloorTextureManifest = parseFloorManifest(
      structuredClone(DEFAULT_FLOOR_MANIFEST),
    );
    const assembled = assembleBoardGraph(TILE_DEFINITIONS, SCENARIO_CATALOG[0].board.placements);
    const plan = resolveBoardFloorPlan({
      missionId: SCENARIO_CATALOG[0].id,
      assembledBoard: assembled,
      manifest: customManifest,
    });
    assert.equal(validateFloorPlan(plan, assembled, customManifest).valid, true);
  });
});

describe("Floor Resolver — Regressão Completa nas 11 Missões Oficiais (Quests 0–10)", () => {
  it("valida 100% das 11 missões do SCENARIO_CATALOG com zero violações", () => {
    assert.equal(SCENARIO_CATALOG.length, 11);

    for (const scenario of SCENARIO_CATALOG) {
      const assembled = assembleBoardGraph(TILE_DEFINITIONS, scenario.board.placements);
      const plan = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      });

      const validation = validateFloorPlan(plan, assembled);
      assert.equal(
        validation.valid,
        true,
        `Missão ${scenario.number} (${scenario.id}) falhou validação: ${JSON.stringify(validation.violations)}`,
      );

      assert.equal(plan.zones.length, Object.keys(assembled.zonesLayout).length);
      const expectedDoors = Object.keys(assembled.graph.doors).length;
      assert.equal(
        plan.doorExclusions.length,
        expectedDoors,
        `Missão ${scenario.number}: doorExclusions (${plan.doorExclusions.length}) !== doors (${expectedDoors})`,
      );

      const secondRun = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      });
      assert.deepEqual(plan, secondRun);
    }
  });
});
