import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
} from "../../../../../../packages/engine/scenarios/index.ts";
import type { ScenarioNumber } from "../../../../../../packages/engine/scenarios/types.ts";
import { buildBoardZonesWorldBounds, getArchitecturalScale } from "../../board/coordinates.ts";
import type { BoardTileData, QuarterTurn } from "../../board/types.ts";
import { computeSpawnSealMetrics } from "../spawnSealConfig.ts";
import {
  DOOR_OPENING_HALF_UV,
  TILE_ARCHITECTURE,
  TILE_LOCAL_ZONE_IDS,
  TILE_SPLIT_BY_FACE,
  TILE_ZONE_REGIONS_BY_FACE,
  buildZoneRegionsFromSplit,
  collectBoardWallsWorld,
  deriveTileArchitectureFromDefinition,
  pointToSegmentDistanceXZ,
  resolveBoardDoorPlacement,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
} from "../tileArchitecture.ts";

function buildBoardTilesForScenario(num: ScenarioNumber): BoardTileData[] {
  const spec = SCENARIO_CATALOG.find((s) => s.number === num);
  if (spec === undefined) {
    throw new Error(`Cenário ${num} não encontrado`);
  }
  return spec.board.placements.map((p) => ({
    id: p.tileInstanceId,
    face: TILE_DEFINITIONS[p.tileDefId].face,
    coord: { col: p.col, row: p.row },
    orientation: p.rotation,
    textureRef: null,
  }));
}

describe("tileArchitecture 3×3 — geometria, rotações, resizing e derivação", () => {
  it("cobre 100% das 18 faces oficiais em grade 3×3 com partição exata, paredes válidas e portas com vão aberto", () => {
    const allDefs = Object.values(TILE_DEFINITIONS);
    assert.equal(allDefs.length, 18);

    for (const def of allDefs) {
      assert.equal(def.gridSize, 3, `Face ${def.face} deve ter gridSize=3`);
      assert.equal(def.zones.length, 9, `Face ${def.face} deve ter 9 zonas`);
      const spec = TILE_ARCHITECTURE[def.face];
      assert.ok(
        Object.hasOwn(TILE_ARCHITECTURE, def.face),
        `Face ${def.face} ausente em TILE_ARCHITECTURE`,
      );
      assert.ok(
        Object.hasOwn(TILE_SPLIT_BY_FACE, def.face),
        `Face ${def.face} ausente em TILE_SPLIT_BY_FACE`,
      );
      assert.ok(spec.walls.length > 0, `Face ${def.face} sem paredes definidas`);

      let totalArea = 0;
      for (const localId of TILE_LOCAL_ZONE_IDS) {
        assert.ok(
          Object.hasOwn(spec.zoneRegions, localId),
          `Face ${def.face} sem zoneRegion para ${localId}`,
        );
        const r = spec.zoneRegions[localId];
        assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.u1 > r.u0 + 0.15);
        assert.ok(r.v0 >= 0 && r.v1 <= 1 && r.v1 > r.v0 + 0.15);
        totalArea += (r.u1 - r.u0) * (r.v1 - r.v0);
      }
      assert.ok(
        Math.abs(totalArea - 1) < 1e-9,
        `Face ${def.face}: soma das áreas de zoneRegions = ${totalArea} !== 1`,
      );

      for (const wall of spec.walls) {
        assert.ok(wall.u0 >= 0 && wall.u0 <= 1 && wall.u1 >= 0 && wall.u1 <= 1);
        assert.ok(wall.v0 >= 0 && wall.v0 <= 1 && wall.v1 >= 0 && wall.v1 <= 1);
        const len = Math.hypot(wall.u1 - wall.u0, wall.v1 - wall.v0);
        assert.ok(len > 0.015, `Face ${def.face}: segmento degenerado (${len})`);
      }

      const doorConns = def.connections.filter(
        (c) => c.kind === "door" && c.doorLocalId !== undefined && c.doorLocalId !== "",
      );
      for (const conn of doorConns) {
        const doorId = conn.doorLocalId;
        assert.ok(
          doorId !== undefined && Object.hasOwn(spec.doors, doorId),
          `Face ${def.face}: porta ${String(doorId)} sem âncora`,
        );
        const anchor = spec.doors[doorId];
        for (const wall of spec.walls) {
          const dist = pointToSegmentDistanceXZ(
            anchor.u,
            anchor.v,
            wall.u0,
            wall.v0,
            wall.u1,
            wall.v1,
          );
          assert.ok(
            dist >= DOOR_OPENING_HALF_UV * 0.65,
            `Face ${def.face}: parede bloqueia vão da porta ${doorId} (dist=${dist.toFixed(4)})`,
          );
        }
      }
    }
  });

  it("é 100% resistente a resizing (tileSize em [3.5, 5, 7.5, 10]) preservando proporções e folga de spawns/paredes", () => {
    const tiles = buildBoardTilesForScenario(0);
    const spec0 = SCENARIO_CATALOG[0];
    const baseDoor = resolveBoardDoorPlacement("t0:door:d1", tiles, 5);
    assert.ok(baseDoor !== null);
    const baseWall = resolveWallSegmentLocal(TILE_ARCHITECTURE["4V"].walls[0], 5);
    const baseProp = resolvePropPlacementLocal(TILE_ARCHITECTURE["1V"].props[0], 5);

    for (const size of [3.5, 5, 7.5, 10]) {
      const ratio = size / 5;
      const door = resolveBoardDoorPlacement("t0:door:d1", tiles, size);
      assert.ok(door !== null);
      assert.ok(Math.abs(door.position[0] - baseDoor.position[0] * ratio) < 1e-6);
      assert.ok(Math.abs(door.position[2] - baseDoor.position[2] * ratio) < 1e-6);

      const wall = resolveWallSegmentLocal(TILE_ARCHITECTURE["4V"].walls[0], size);
      assert.ok(Math.abs(wall.length - baseWall.length * ratio) < 1e-6);
      assert.ok(Math.abs(wall.scale[0] - baseWall.scale[0] * ratio) < 1e-6);

      const prop = resolvePropPlacementLocal(TILE_ARCHITECTURE["1V"].props[0], size);
      assert.ok(Math.abs(prop.scale - baseProp.scale * getArchitecturalScale(size)) < 1e-6);

      const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec0.board.placements, {
        tileSize: size,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      });
      const wallsWorld = collectBoardWallsWorld(tiles, size);
      const spawnBounds = bounds[spec0.spawnZones[0]];
      const seal = computeSpawnSealMetrics(size, spawnBounds);
      for (const w of wallsWorld) {
        const dist = pointToSegmentDistanceXZ(
          spawnBounds.center[0],
          spawnBounds.center[2],
          w.start[0],
          w.start[2],
          w.end[0],
          w.end[2],
        );
        assert.ok(dist >= seal.sealDiameter / 2 + w.halfThickness * 0.5 - 1e-4);
      }
    }
  });

  it("transforma corretamente portas e zonas nas 4 rotações (0°, 90°, 180°, 270°)", () => {
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270];
    const placements = rotations.map((orientation) => {
      const tile: BoardTileData = {
        id: "t0",
        face: "4V",
        coord: { col: 0, row: 0 },
        orientation,
        textureRef: null,
      };
      const placement = resolveBoardDoorPlacement("t0:door:d1", [tile], 5);
      if (placement === null) {
        throw new Error(`Porta d1 não resolvida para rotação ${orientation}`);
      }
      return placement;
    });

    assert.ok(Math.abs(placements[0].rotationY - Math.PI / 2) < 1e-6);
    assert.ok(Math.abs(placements[1].rotationY - 0) < 1e-6);
    assert.ok(Math.abs(placements[2].rotationY - Math.PI / 2) < 1e-6);
    assert.ok(Math.abs(placements[3].rotationY - 0) < 1e-6);

    assert.ok(Math.abs(placements[0].position[0] + placements[2].position[0]) < 1e-6);
    assert.ok(Math.abs(placements[0].position[2] + placements[2].position[2]) < 1e-6);
  });

  it("deriveTileArchitectureFromDefinition e buildZoneRegionsFromSplit são determinísticos para peças customizadas", () => {
    const customRegions = buildZoneRegionsFromSplit({ u1: 0.33, u2: 0.67, v1: 0.33, v2: 0.67 });
    assert.equal(customRegions.nw.u1, 0.33);
    assert.equal(customRegions.c.u0, 0.33);
    assert.equal(customRegions.c.u1, 0.67);
    assert.equal(customRegions.se.u0, 0.67);

    const derived = deriveTileArchitectureFromDefinition(TILE_DEFINITIONS["tile-4V"], {
      u1: 0.345,
      u2: 0.65,
      v1: 0.345,
      v2: 0.65,
    });
    assert.equal(derived.face, "4V");
    assert.equal(derived.buildingZones.length, 4);
    assert.ok(Object.hasOwn(derived.doors, "d1"));
    assert.ok(Object.hasOwn(derived.doors, "d2"));
    assert.ok(Object.hasOwn(derived.doors, "d3"));
    assert.ok(Object.hasOwn(derived.doors, "d4"));
  });
});
