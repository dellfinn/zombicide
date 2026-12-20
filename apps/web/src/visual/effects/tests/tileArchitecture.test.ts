import { roomStyles, styledWalls } from '../wallStyles.ts'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
  createPlayableMatch,
} from '../../../../../../packages/engine/scenarios/index.ts'
import type { ScenarioNumber } from '../../../../../../packages/engine/scenarios/types.ts'
import {
  DEFAULT_TILE_SIZE,
  buildBoardZonesWorldBounds,
  computeBoardGridMetrics,
  tileCoordToWorldCenter,
} from '../../board/coordinates.ts'
import type { BoardTileData, QuarterTurn } from '../../board/types.ts'
import { computeSpawnSealMetrics } from '../spawnSealConfig.ts'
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
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
} from '../tileArchitecture.ts'

function buildBoardTilesForScenario(num: ScenarioNumber): BoardTileData[] {
  const spec = SCENARIO_CATALOG.find(s => s.number === num)!
  return spec.board.placements.map(p => ({
    id: p.tileInstanceId,
    face: TILE_DEFINITIONS[p.tileDefId].face,
    coord: { col: p.col, row: p.row },
    orientation: p.rotation,
    textureRef: null,
  }))
}

describe('tileArchitecture 3×3 — integridade geométrica, acessibilidade, spawns e overlays (Quests 0–10)', () => {
  it('cobre 100% das 18 faces oficiais em grade 3×3 com partição exata, paredes válidas e portas com vão aberto', () => {
    const allDefs = Object.values(TILE_DEFINITIONS)
    assert.equal(allDefs.length, 18)

    for (const def of allDefs) {
      assert.equal(def.gridSize, 3, `Face ${def.face} deve ter gridSize=3`)
      assert.equal(def.zones.length, 9, `Face ${def.face} deve ter 9 zonas`)
      const spec = TILE_ARCHITECTURE[def.face]
      assert.ok(spec, `Face ${def.face} ausente em TILE_ARCHITECTURE`)
      assert.ok(TILE_SPLIT_BY_FACE[def.face], `Face ${def.face} ausente em TILE_SPLIT_BY_FACE`)
      assert.ok(spec.walls.length > 0, `Face ${def.face} sem paredes definidas`)

      // Partição exata da grade 3×3 [0..1] × [0..1]: soma das áreas = 1
      let totalArea = 0
      for (const localId of TILE_LOCAL_ZONE_IDS) {
        const r = spec.zoneRegions[localId]
        assert.ok(r, `Face ${def.face} sem zoneRegion para ${localId}`)
        assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.u1 > r.u0 + 0.15)
        assert.ok(r.v0 >= 0 && r.v1 <= 1 && r.v1 > r.v0 + 0.15)
        totalArea += (r.u1 - r.u0) * (r.v1 - r.v0)
      }
      assert.ok(
        Math.abs(totalArea - 1) < 1e-9,
        `Face ${def.face}: soma das áreas de zoneRegions = ${totalArea} !== 1`,
      )

      // Toda parede tem comprimento positivo dentro de [0..1]
      for (const wall of spec.walls) {
        assert.ok(wall.u0 >= 0 && wall.u0 <= 1 && wall.u1 >= 0 && wall.u1 <= 1)
        assert.ok(wall.v0 >= 0 && wall.v0 <= 1 && wall.v1 >= 0 && wall.v1 <= 1)
        const len = Math.hypot(wall.u1 - wall.u0, wall.v1 - wall.v0)
        assert.ok(len > 0.015, `Face ${def.face}: segmento degenerado (${len})`)
      }

      // Toda porta lógica do motor tem âncora em TILE_ARCHITECTURE e vão livre na parede
      const doorConns = def.connections.filter(c => c.kind === 'door' && c.doorLocalId)
      for (const conn of doorConns) {
        const anchor = spec.doors[conn.doorLocalId!]
        assert.ok(anchor, `Face ${def.face}: porta ${conn.doorLocalId} sem âncora`)
        for (const wall of spec.walls) {
          const dist = pointToSegmentDistanceXZ(
            anchor.u,
            anchor.v,
            wall.u0,
            wall.v0,
            wall.u1,
            wall.v1,
          )
          assert.ok(
            dist >= DOOR_OPENING_HALF_UV * 0.65,
            `Face ${def.face}: parede bloqueia vão da porta ${conn.doorLocalId} (dist=${dist.toFixed(4)})`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que ZERO paredes bloqueiam conexões abertas (intra-peça e inter-peça)', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number as ScenarioNumber
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: 'p1', characterId: 'clovis' }],
      })
      const tiles = buildBoardTilesForScenario(num)
      const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE)

      const seenPairs = new Set<string>()
      for (const conn of Object.values(match.navigation.graph.connections)) {
        if (conn.from.startsWith('vault:') || conn.to.startsWith('vault:')) continue
        const pairKey = [conn.from, conn.to].sort().join('|')
        if (seenPairs.has(pairKey)) continue
        seenPairs.add(pairKey)

        // Criptas são zonas externas à grade. Só a entrada pertence à peça.
        if (conn.metadata?.isVaultDoor === true) {
          assert.ok(bounds[conn.from], `Cenário ${num}: entrada da cripta fora do tabuleiro`)
          assert.equal(match.navigation.graph.zones[conn.to].category, 'vault')
          assert.equal(conn.kind, 'door')
          assert.equal(conn.passage, 'blocked')
          continue
        }
        const fromB = bounds[conn.from]
        const toB = bounds[conn.to]
        assert.ok(fromB && toB, `Cenário ${num}: bounds ausentes para ${conn.from} / ${conn.to}`)

        if (conn.passage === 'open') {
          const dx = toB.center[0] - fromB.center[0]
          const dz = toB.center[2] - fromB.center[2]
          const len = Math.hypot(dx, dz) || 1
          // Vetor perpendicular ao eixo da conexão para testar vãos/arcos deslocados (ex.: 3R nw↔w)
          const px = -dz / len
          const pz = dx / len
          const halfSpan = Math.min(fromB.width, fromB.depth, toB.width, toB.depth) * 0.38
          const offsets = [0, -0.55, 0.55, -0.85, 0.85]

          const hasOpenCorridor = offsets.some(frac => {
            const ox = px * halfSpan * frac
            const oz = pz * halfSpan * frac
            return wallsWorld.every(
              wall =>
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
            )
          })

          assert.equal(
            hasOpenCorridor,
            true,
            `Cenário ${num} (${spec.id}): paredes bloqueiam completamente a conexão ABERTA ${conn.from} ↔ ${conn.to}`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que ZERO paredes ortogonais atravessam o interior de quadrados de seleção', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number as ScenarioNumber
      const tiles = buildBoardTilesForScenario(num)
      const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE)

      for (const [zoneId, zb] of Object.entries(bounds)) {
        const minX = zb.center[0] - zb.width / 2
        const maxX = zb.center[0] + zb.width / 2
        const minZ = zb.center[2] - zb.depth / 2
        const maxZ = zb.center[2] + zb.depth / 2

        for (const wall of wallsWorld) {
          const isOrthogonal =
            Math.abs(wall.start[0] - wall.end[0]) < 1e-4 ||
            Math.abs(wall.start[2] - wall.end[2]) < 1e-4
          // Paredes ortogonais jamais podem atravessar o interior da zona (margem de recuo de borda externa)
          if (!isOrthogonal) continue
          const crosses = segmentCrossesRectInteriorXZ(
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
            minX,
            maxX,
            minZ,
            maxZ,
            0.2,
          )
          assert.equal(
            crosses,
            false,
            `Cenário ${num} (${spec.id}): quadrado de seleção ${zoneId} atravessado por parede ortogonal de ${wall.tileId}(${wall.face})`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que TODOS os selos de spawn ficam centralizados e NUNCA colidem com paredes', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number as ScenarioNumber
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: 'p1', characterId: 'clovis' }],
      })
      const tiles = buildBoardTilesForScenario(num)
      const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE)

      const allSpawnZones = new Set([
        ...match.spawnZones,
        ...(match.necromancerSpawnZones ?? []),
      ])
      assert.ok(allSpawnZones.size > 0, `Cenário ${num}: deve possuir ao menos 1 zona de spawn`)

      for (const spawnZoneId of allSpawnZones) {
        const zb = bounds[spawnZoneId]
        assert.ok(zb, `Cenário ${num}: zona de spawn ${spawnZoneId} sem bounds`)

        const metrics = computeSpawnSealMetrics(DEFAULT_TILE_SIZE, zb)
        const sealRadius = metrics.sealDiameter / 2
        const sx = zb.center[0]
        const sz = zb.center[2]

        assert.ok(
          metrics.sealDiameter <= Math.min(zb.width, zb.depth) - 0.35,
          `Cenário ${num}: selo em ${spawnZoneId} grande demais (${metrics.sealDiameter.toFixed(3)} vs zona ${zb.width.toFixed(2)}×${zb.depth.toFixed(2)})`,
        )

        for (const wall of wallsWorld) {
          const dist = pointToSegmentDistanceXZ(
            sx,
            sz,
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
          )
          const minRequiredClearance = sealRadius + wall.halfThickness * 0.5
          assert.ok(
            dist >= minRequiredClearance - 1e-4,
            `Cenário ${num} (${spec.id}): spawn em ${spawnZoneId} colide com parede de ${wall.tileId}(${wall.face}) (dist=${dist.toFixed(3)} < ${minRequiredClearance.toFixed(3)})`,
          )
        }
      }
    }
  })

  it('posiciona todas as portas em todos os 11 cenários dentro da peça correta e na aresta compartilhada', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number as ScenarioNumber
      const match = createPlayableMatch({
        scenarioId: num,
        seed: 2026 + num,
        participants: [{ playerId: 'p1', characterId: 'clovis' }],
      })
      const tiles = buildBoardTilesForScenario(num)
      const grid = computeBoardGridMetrics(tiles, DEFAULT_TILE_SIZE)

      for (const door of Object.values(match.navigation.graph.doors)) {
        if (door.metadata?.isVaultDoor === true) {
          const [entrance, vault] = door.zones
          const definition = spec.vaults?.find(v => v.zoneId === vault)
          assert.ok(definition, `Cenário ${num}: cripta ausente para ${door.id}`)
          assert.ok(definition.linkedBoardZones.includes(entrance))
          assert.ok(tiles.some(tile => tile.id === match.navigation.graph.zones[entrance].tileId))
          assert.equal(match.navigation.graph.zones[vault].category, 'vault')
          continue
        }
        const placement = resolveBoardDoorPlacement(door.id, tiles, DEFAULT_TILE_SIZE)
        assert.ok(placement, `Cenário ${num}: porta ${door.id} sem âncora em TILE_ARCHITECTURE`)

        const tileId = door.id.split(':')[0]
        const tile = tiles.find(t => t.id === tileId)!
        const [cx, , cz] = tileCoordToWorldCenter(tile.coord, grid)
        const half = DEFAULT_TILE_SIZE / 2

        assert.ok(
          placement.position[0] >= cx - half && placement.position[0] <= cx + half,
          `Cenário ${num}: porta ${door.id} fora dos limites X da peça ${tileId}`,
        )
        assert.ok(
          placement.position[2] >= cz - half && placement.position[2] <= cz + half,
          `Cenário ${num}: porta ${door.id} fora dos limites Z da peça ${tileId}`,
        )
      }
    }
  })

  it('é 100% resistente a resizing (tileSize em [3.5, 5, 7.5, 10]) preservando proporções e folga de spawns/paredes', () => {
    const tiles = buildBoardTilesForScenario(0)
    const spec0 = SCENARIO_CATALOG[0]
    const baseDoor = resolveBoardDoorPlacement('t0:door:d1', tiles, 5)!
    const baseWall = resolveWallSegmentLocal(TILE_ARCHITECTURE['4V'].walls[0], 5)
    const baseProp = resolvePropPlacementLocal(TILE_ARCHITECTURE['1V'].props[0], 5)

    for (const size of [3.5, 5, 7.5, 10]) {
      const ratio = size / 5
      const door = resolveBoardDoorPlacement('t0:door:d1', tiles, size)!
      assert.ok(Math.abs(door.position[0] - baseDoor.position[0] * ratio) < 1e-6)
      assert.ok(Math.abs(door.position[2] - baseDoor.position[2] * ratio) < 1e-6)

      const wall = resolveWallSegmentLocal(TILE_ARCHITECTURE['4V'].walls[0], size)
      assert.ok(Math.abs(wall.length - baseWall.length * ratio) < 1e-6)
      assert.ok(Math.abs(wall.scale[0] - baseWall.scale[0] * ratio) < 1e-6)

      const prop = resolvePropPlacementLocal(TILE_ARCHITECTURE['1V'].props[0], size)
      assert.ok(Math.abs(prop.scale - baseProp.scale * ratio) < 1e-6)

      const bounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, spec0.board.placements, {
        tileSize: size,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(tiles, size)
      const spawnBounds = bounds[spec0.spawnZones[0]]
      const seal = computeSpawnSealMetrics(size, spawnBounds)
      for (const w of wallsWorld) {
        const dist = pointToSegmentDistanceXZ(
          spawnBounds.center[0],
          spawnBounds.center[2],
          w.start[0],
          w.start[2],
          w.end[0],
          w.end[2],
        )
        assert.ok(dist >= seal.sealDiameter / 2 + w.halfThickness * 0.5 - 1e-4)
      }
    }
  })

  it('transforma corretamente portas e zonas nas 4 rotações (0°, 90°, 180°, 270°)', () => {
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270]
    const placements = rotations.map(orientation => {
      const tile: BoardTileData = {
        id: 't0',
        face: '4V',
        coord: { col: 0, row: 0 },
        orientation,
        textureRef: null,
      }
      return resolveBoardDoorPlacement('t0:door:d1', [tile], 5)!
    })

    // Em 0° (vertical) -> rotY = π/2; em 90° -> rotY = 0; em 180° -> π/2; em 270° -> 0
    assert.ok(Math.abs(placements[0].rotationY - Math.PI / 2) < 1e-6)
    assert.ok(Math.abs(placements[1].rotationY - 0) < 1e-6)
    assert.ok(Math.abs(placements[2].rotationY - Math.PI / 2) < 1e-6)
    assert.ok(Math.abs(placements[3].rotationY - 0) < 1e-6)

    // Posições opostas em 0° vs 180°
    assert.ok(Math.abs(placements[0].position[0] + placements[2].position[0]) < 1e-6)
    assert.ok(Math.abs(placements[0].position[2] + placements[2].position[2]) < 1e-6)
  })

  it('deriveTileArchitectureFromDefinition e buildZoneRegionsFromSplit são determinísticos para peças customizadas', () => {
    const customRegions = buildZoneRegionsFromSplit({ u1: 0.33, u2: 0.67, v1: 0.33, v2: 0.67 })
    assert.equal(customRegions.nw.u1, 0.33)
    assert.equal(customRegions.c.u0, 0.33)
    assert.equal(customRegions.c.u1, 0.67)
    assert.equal(customRegions.se.u0, 0.67)

    const derived = deriveTileArchitectureFromDefinition(TILE_DEFINITIONS['tile-4V'], {
      u1: 0.345,
      u2: 0.65,
      v1: 0.345,
      v2: 0.65,
    })
    assert.equal(derived.face, '4V')
    assert.equal(derived.buildingZones.length, 4)
    assert.ok(derived.doors['d1'])
    assert.ok(derived.doors['d2'])
    assert.ok(derived.doors['d3'])
    assert.ok(derived.doors['d4'])
  })

  it('deduplica paredes duplas em costuras entre peças adjacentes em TODAS as 11 missões (Quests 0–10)', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number as ScenarioNumber
      const tiles = buildBoardTilesForScenario(num)
      const walls = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE)
      const styled = collectBoardWallsWorld(tiles, DEFAULT_TILE_SIZE, styledWalls)
      const styles = roomStyles(tiles)
      const len = (items: typeof walls) => items.reduce((sum, w) => sum + w.length, 0)
      assert.ok(Math.abs(len(walls) - len(styled)) < 1e-5, 'preserva o comprimento após dividir por acabamento')
      for (const wall of styled) {
        assert.ok(wall.roomIds?.length && wall.roomIds.length <= 2)
        for (const room of wall.roomIds) assert.ok(styles[room], room)
        if (wall.tileId.includes('+')) assert.equal(wall.roomIds.length, 2)
      }
      let doubleWalls = 0

      for (let i = 0; i < walls.length; i++) {
        const a = walls[i]
        const aVert = Math.abs(a.start[0] - a.end[0]) < 1e-4
        const aHoriz = Math.abs(a.start[2] - a.end[2]) < 1e-4
        if (!aVert && !aHoriz) continue

        for (let j = i + 1; j < walls.length; j++) {
          const b = walls[j]
          const bVert = Math.abs(b.start[0] - b.end[0]) < 1e-4
          const bHoriz = Math.abs(b.start[2] - b.end[2]) < 1e-4
          if (aVert && bVert) {
            const dx = Math.abs(a.start[0] - b.start[0])
            if (dx < DEFAULT_TILE_SIZE * 0.08) {
              const lo = Math.max(Math.min(a.start[2], a.end[2]), Math.min(b.start[2], b.end[2]))
              const hi = Math.min(Math.max(a.start[2], a.end[2]), Math.max(b.start[2], b.end[2]))
              if (hi - lo > 0.05) doubleWalls++
            }
          } else if (aHoriz && bHoriz) {
            const dz = Math.abs(a.start[2] - b.start[2])
            if (dz < DEFAULT_TILE_SIZE * 0.08) {
              const lo = Math.max(Math.min(a.start[0], a.end[0]), Math.min(b.start[0], b.end[0]))
              const hi = Math.min(Math.max(a.start[0], a.end[0]), Math.max(b.start[0], b.end[0]))
              if (hi - lo > 0.05) doubleWalls++
            }
          }
        }
      }

      assert.equal(
        doubleWalls,
        0,
        `Cenário ${num} (${spec.id}): encontrou ${doubleWalls} parede(s) dupla(s) em costura entre peças`,
      )
    }
  })
})
