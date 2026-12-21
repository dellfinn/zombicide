import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
  createPlayableMatch,
} from "../../../../../../packages/engine/scenarios/index.ts";
import type { ScenarioNumber } from "../../../../../../packages/engine/scenarios/types.ts";
import {
  DEFAULT_TILE_SIZE,
  buildBoardZonesWorldBounds,
  computeBoardGridMetrics,
  getTileScaleRatio,
  tileCoordToWorldCenter,
} from "../../board/coordinates.ts";
import type { BoardTileData } from "../../board/types.ts";
import { computeSpawnSealMetrics } from "../spawnSealConfig.ts";
import {
  TILE_ZONE_REGIONS_BY_FACE,
  collectBoardWallsWorld,
  pointToSegmentDistanceXZ,
  resolveBoardDoorPlacement,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
} from "../tileArchitecture.ts";

type WorldWallSegment = ReturnType<typeof collectBoardWallsWorld>[number];

function buildBoardTilesForScenario(num: ScenarioNumber): BoardTileData[] {
  const spec = SCENARIO_CATALOG.find((s) => s.number === num);
  if (spec === undefined) throw new Error(`Cenário ${num} não encontrado`);
  return spec.board.placements.map((p) => ({
    id: p.tileInstanceId,
    face: TILE_DEFINITIONS[p.tileDefId].face,
    coord: { col: p.col, row: p.row },
    orientation: p.rotation,
    textureRef: null,
  }));
}

function wallsOverlapOnSeam(a: WorldWallSegment, b: WorldWallSegment, tileSize: number): boolean {
  const aVert = Math.abs(a.start[0] - a.end[0]) < 1e-4;
  const aHoriz = Math.abs(a.start[2] - a.end[2]) < 1e-4;
  const bVert = Math.abs(b.start[0] - b.end[0]) < 1e-4;
  const bHoriz = Math.abs(b.start[2] - b.end[2]) < 1e-4;
  if (aVert && bVert) {
    if (Math.abs(a.start[0] - b.start[0]) >= tileSize * 0.08) return false;
    const lo = Math.max(Math.min(a.start[2], a.end[2]), Math.min(b.start[2], b.end[2]));
    const hi = Math.min(Math.max(a.start[2], a.end[2]), Math.max(b.start[2], b.end[2]));
    return hi - lo > 0.05;
  }
  if (aHoriz && bHoriz) {
    if (Math.abs(a.start[2] - b.start[2]) >= tileSize * 0.08) return false;
    const lo = Math.max(Math.min(a.start[0], a.end[0]), Math.min(b.start[0], b.end[0]));
    const hi = Math.min(Math.max(a.start[0], a.end[0]), Math.max(b.start[0], b.end[0]));
    return hi - lo > 0.05;
  }
  return false;
}

function countDoubleSeamWalls(walls: readonly WorldWallSegment[], tileSize: number): number {
  let doubleWalls = 0;
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      if (wallsOverlapOnSeam(walls[i], walls[j], tileSize)) doubleWalls++;
    }
  }
  return doubleWalls;
}

function createScenarioContext(spec: (typeof SCENARIO_CATALOG)[number]) {
  const tiles = buildBoardTilesForScenario(spec.number);
  const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec.board.placements, {
    tileSize: DEFAULT_TILE_SIZE,
    zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
  });
  const wallsWorld = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE);
  return { tiles, bounds, wallsWorld };
}

describe("tileArchitecture 3×3 — validação integral das 11 missões (Quests 0–10)", () => {
  it("garante em TODAS as 11 missões (Quests 0–10) que ZERO paredes bloqueiam conexões abertas (intra-peça e inter-peça)", () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number;
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: "p1", characterId: "clovis" }],
      });
      const { bounds, wallsWorld } = createScenarioContext(spec);

      const seenPairs = new Set<string>();
      for (const conn of Object.values(match.navigation.graph.connections)) {
        if (conn.from.startsWith("vault:") || conn.to.startsWith("vault:")) continue;
        const pairKey = conn.from < conn.to ? `${conn.from}|${conn.to}` : `${conn.to}|${conn.from}`;
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);

        if (conn.metadata?.isVaultDoor === true) {
          assert.ok(
            Object.hasOwn(bounds, conn.from),
            `Cenário ${num}: entrada da cripta fora do tabuleiro`,
          );
          assert.equal(match.navigation.graph.zones[conn.to].category, "vault");
          assert.equal(conn.kind, "door");
          assert.equal(conn.passage, "blocked");
          continue;
        }
        assert.ok(
          Object.hasOwn(bounds, conn.from) && Object.hasOwn(bounds, conn.to),
          `Cenário ${num}: bounds ausentes para ${conn.from} / ${conn.to}`,
        );
        const fromB = bounds[conn.from];
        const toB = bounds[conn.to];

        if (conn.passage === "open") {
          const dx = toB.center[0] - fromB.center[0];
          const dz = toB.center[2] - fromB.center[2];
          const rawLen = Math.hypot(dx, dz);
          const len = rawLen > 0 ? rawLen : 1;
          const px = -dz / len;
          const pz = dx / len;
          const halfSpan = Math.min(fromB.width, fromB.depth, toB.width, toB.depth) * 0.38;
          const offsets = [0, -0.55, 0.55, -0.85, 0.85];

          const hasOpenCorridor = offsets.some((frac) => {
            const ox = px * halfSpan * frac;
            const oz = pz * halfSpan * frac;
            return wallsWorld.every(
              (wall) =>
                !segmentsIntersectXZ(
                  fromB.center[0] + ox,
                  fromB.center[2] + oz,
                  toB.center[0] + ox,
                  toB.center[2] + oz,
                  wall.start[0],
                  wall.start[2],
                  wall.end[0],
                  wall.end[2],
                  1e-4,
                ),
            );
          });

          assert.equal(
            hasOpenCorridor,
            true,
            `Cenário ${num} (${spec.id}): paredes bloqueiam completamente a conexão ABERTA ${conn.from} ↔ ${conn.to}`,
          );
        }
      }
    }
  });

  it("garante em TODAS as 11 missões (Quests 0–10) que ZERO paredes ortogonais atravessam o interior de quadrados de seleção", () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number;
      const { bounds, wallsWorld } = createScenarioContext(spec);

      for (const [zoneId, zb] of Object.entries(bounds)) {
        const minX = zb.center[0] - zb.width / 2;
        const maxX = zb.center[0] + zb.width / 2;
        const minZ = zb.center[2] - zb.depth / 2;
        const maxZ = zb.center[2] + zb.depth / 2;

        for (const wall of wallsWorld) {
          const isOrthogonal =
            Math.abs(wall.start[0] - wall.end[0]) < 1e-4 ||
            Math.abs(wall.start[2] - wall.end[2]) < 1e-4;
          if (!isOrthogonal) continue;
          const crosses = segmentCrossesRectInteriorXZ(
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
            minX,
            maxX,
            minZ,
            maxZ,
            0.2 * getTileScaleRatio(DEFAULT_TILE_SIZE),
          );
          assert.equal(
            crosses,
            false,
            `Cenário ${num} (${spec.id}): quadrado de seleção ${zoneId} atravessado por parede ortogonal de ${wall.tileId}(${wall.face})`,
          );
        }
      }
    }
  });

  it("garante em TODAS as 11 missões (Quests 0–10) que TODOS os selos de spawn ficam centralizados e NUNCA colidem com paredes", () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number;
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: "p1", characterId: "clovis" }],
      });
      const { bounds, wallsWorld } = createScenarioContext(spec);

      const allSpawnZones = new Set([...match.spawnZones, ...(match.necromancerSpawnZones ?? [])]);
      assert.ok(allSpawnZones.size > 0, `Cenário ${num}: deve possuir ao menos 1 zona de spawn`);

      for (const spawnZoneId of allSpawnZones) {
        assert.ok(
          Object.hasOwn(bounds, spawnZoneId),
          `Cenário ${num}: zona de spawn ${spawnZoneId} sem bounds`,
        );
        const zb = bounds[spawnZoneId];

        const metrics = computeSpawnSealMetrics(DEFAULT_TILE_SIZE, zb);
        const sealRadius = metrics.sealDiameter / 2;
        const sx = zb.center[0];
        const sz = zb.center[2];

        assert.ok(
          metrics.sealDiameter <= Math.min(zb.width, zb.depth) - 0.35,
          `Cenário ${num}: selo em ${spawnZoneId} grande demais (${metrics.sealDiameter.toFixed(3)} vs zona ${zb.width.toFixed(2)}×${zb.depth.toFixed(2)})`,
        );

        for (const wall of wallsWorld) {
          const dist = pointToSegmentDistanceXZ(
            sx,
            sz,
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
          );
          const minRequiredClearance = sealRadius + wall.halfThickness * 0.5;
          assert.ok(
            dist >= minRequiredClearance - 1e-4,
            `Cenário ${num} (${spec.id}): spawn em ${spawnZoneId} colide com parede de ${wall.tileId}(${wall.face}) (dist=${dist.toFixed(3)} < ${minRequiredClearance.toFixed(3)})`,
          );
        }
      }
    }
  });

  it("posiciona todas as portas em todos os 11 cenários dentro da peça correta e na aresta compartilhada", () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number;
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: "p1", characterId: "clovis" }],
      });
      const tiles = buildBoardTilesForScenario(num);
      const grid = computeBoardGridMetrics(tiles, DEFAULT_TILE_SIZE);

      for (const door of Object.values(match.navigation.graph.doors)) {
        if (door.metadata?.isVaultDoor === true) {
          const [entrance, vault] = door.zones;
          const definition = spec.vaults?.find((v) => v.zoneId === vault);
          assert.ok(definition !== undefined, `Cenário ${num}: cripta ausente para ${door.id}`);
          assert.ok(definition.linkedBoardZones.includes(entrance));
          assert.ok(
            tiles.some((tile) => tile.id === match.navigation.graph.zones[entrance].tileId),
          );
          assert.equal(match.navigation.graph.zones[vault].category, "vault");
          continue;
        }
        const placement = resolveBoardDoorPlacement(door.id, tiles, DEFAULT_TILE_SIZE);
        assert.ok(
          placement !== null,
          `Cenário ${num}: porta ${door.id} sem âncora em TILE_ARCHITECTURE`,
        );

        const tileId = door.id.split(":")[0];
        const tile = tiles.find((t) => t.id === tileId);
        assert.ok(tile !== undefined, `Cenário ${num}: peça ${tileId} não encontrada`);
        const [cx, , cz] = tileCoordToWorldCenter(tile.coord, grid);
        const half = DEFAULT_TILE_SIZE / 2;

        assert.ok(
          placement.position[0] >= cx - half && placement.position[0] <= cx + half,
          `Cenário ${num}: porta ${door.id} fora dos limites X da peça ${tileId}`,
        );
        assert.ok(
          placement.position[2] >= cz - half && placement.position[2] <= cz + half,
          `Cenário ${num}: porta ${door.id} fora dos limites Z da peça ${tileId}`,
        );
      }
    }
  });

  it("deduplica paredes duplas em costuras entre peças adjacentes em TODAS as 11 missões (Quests 0–10)", () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number;
      const tiles = buildBoardTilesForScenario(num);
      const walls = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE);
      const doubleWalls = countDoubleSeamWalls(walls, DEFAULT_TILE_SIZE);

      assert.equal(
        doubleWalls,
        0,
        `Cenário ${num} (${spec.id}): encontrou ${doubleWalls} parede(s) dupla(s) em costura entre peças`,
      );
    }
  });
});
