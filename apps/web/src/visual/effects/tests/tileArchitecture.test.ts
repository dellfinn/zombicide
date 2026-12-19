import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createPlayableMatch, SCENARIO_CATALOG, TILE_DEFINITIONS } from '../../../../../../packages/engine/scenarios/index.ts'
import {
  buildBoardZonesWorldBounds,
  computeBoardGridMetrics,
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  tileCoordToWorldCenter,
} from '../../board/coordinates.ts'
import { createBoardTilesFromPlacements } from '../../board/fixtures.ts'
const EMPTY_TEXTURES: Readonly<Record<string, string>> = {}
import { computeMarkerOffset } from '../positioning.ts'
import { computeSpawnSealMetrics } from '../spawnSealConfig.ts'
import {
  buildZoneRegionsFromSplit,
  collectBoardWallsWorld,
  deriveTileArchitectureFromDefinition,
  DOOR_OPENING_HALF_UV,
  parseTileDoorId,
  pointToSegmentDistanceXZ,
  resolveBoardDoorPlacement,
  resolveDoorAnchorWorld,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  segmentCrossesRectInteriorXZ,
  segmentsIntersectXZ,
  TILE_ARCHITECTURE,
  TILE_ZONE_REGIONS_BY_FACE,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_MODEL_NATIVE_LENGTH,
  type TileQuadrant,
} from '../tileArchitecture.ts'

describe('tileArchitecture — integridade geométrica, acessibilidade, spawns e overlays (Quests 0–10)', () => {
  it('cobre 100% das 18 faces oficiais com partição exata de zoneRegions, paredes válidas e portas com vão aberto', () => {
    const allDefs = Object.values(TILE_DEFINITIONS)
    assert.equal(allDefs.length, 18)

    const quadrants: readonly TileQuadrant[] = ['nw', 'ne', 'sw', 'se']

    for (const def of allDefs) {
      const spec = TILE_ARCHITECTURE[def.face]
      assert.ok(spec, `Face ${def.face} ausente em TILE_ARCHITECTURE`)
      assert.ok(spec.walls.length > 0, `Face ${def.face} deve possuir paredes 3D`)

      // 1. Partição completa [0..1] × [0..1] sem sobreposição nem buracos
      let totalArea = 0
      for (const q of quadrants) {
        const r = spec.zoneRegions[q]
        assert.ok(r, `Face ${def.face}: zoneRegion ${q} ausente`)
        assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.u1 > r.u0 + 0.25, `Face ${def.face}.${q} largura UV inválida`)
        assert.ok(r.v0 >= 0 && r.v1 <= 1 && r.v1 > r.v0 + 0.25, `Face ${def.face}.${q} altura UV inválida`)
        totalArea += (r.u1 - r.u0) * (r.v1 - r.v0)
      }
      assert.ok(Math.abs(totalArea - 1) < 1e-9, `Face ${def.face}: soma das áreas das zonas != 1 (${totalArea})`)

      // 2. Todas as paredes dentro de [0..1] com comprimento > 0
      for (const wall of spec.walls) {
        assert.ok(wall.u0 >= 0 && wall.u0 <= 1)
        assert.ok(wall.v0 >= 0 && wall.v0 <= 1)
        assert.ok(wall.u1 >= 0 && wall.u1 <= 1)
        assert.ok(wall.v1 >= 0 && wall.v1 <= 1)
        assert.ok(Math.hypot(wall.u1 - wall.u0, wall.v1 - wall.v0) > 0.02)
      }

      // 3. Toda porta declarada no motor existe e tem vão aberto na parede
      const engineDoors = def.connections.filter(c => c.kind === 'door' && c.doorLocalId)
      assert.equal(Object.keys(spec.doors).length, engineDoors.length, `Face ${def.face}: divergência no número de portas`)
      for (const conn of engineDoors) {
        const anchor = spec.doors[conn.doorLocalId!]
        assert.ok(anchor, `Face ${def.face}: porta ${conn.doorLocalId} ausente`)
        for (const wall of spec.walls) {
          const dist = pointToSegmentDistanceXZ(anchor.u, anchor.v, wall.u0, wall.v0, wall.u1, wall.v1)
          assert.ok(
            dist >= DOOR_OPENING_HALF_UV - 0.015,
            `Face ${def.face} porta ${conn.doorLocalId}: parede cobre o vão (dist=${dist.toFixed(3)})`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que ZERO paredes bloqueiam conexões abertas (intra-peça e inter-peça)', () => {
    assert.equal(SCENARIO_CATALOG.length, 11)

    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number
      const match = createPlayableMatch({
        scenarioId: spec.number,
        participants: [{ playerId: 'p1', displayName: 'Teste', characterId: 'clovis' }],
        seed: 2026 + num,
      })

      const boardTiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        EMPTY_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      )
      const zoneBounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(boardTiles, DEFAULT_TILE_SIZE)

      for (const conn of Object.values(match.navigation.graph.connections)) {
        const from = zoneBounds[conn.from]
        const to = zoneBounds[conn.to]
        assert.ok(from && to, `Cenário ${num}: bounds ausentes para conexão ${conn.id}`)

        if (conn.passage === 'open') {
          // NENHUMA parede 3D pode cruzar o segmento entre centros de duas zonas com passagem aberta
          for (const wall of wallsWorld) {
            const blocked = segmentsIntersectXZ(
              from.center[0],
              from.center[2],
              to.center[0],
              to.center[2],
              wall.start[0],
              wall.start[2],
              wall.end[0],
              wall.end[2],
            )
            assert.equal(
              blocked,
              false,
              `Cenário ${num}: parede da peça ${wall.tileId} (${wall.face}) bloqueia conexão ABERTA ${conn.from} ↔ ${conn.to}`,
            )
          }
        } else if (conn.kind === 'wall' && from.tileId === to.tileId) {
          // Toda conexão intra-peça declarada como 'wall' no motor DEVE ter parede 3D separando as zonas
          const hasSeparatingWall = wallsWorld.some(
            wall =>
              wall.tileId === from.tileId &&
              segmentsIntersectXZ(
                from.center[0],
                from.center[2],
                to.center[0],
                to.center[2],
                wall.start[0],
                wall.start[2],
                wall.end[0],
                wall.end[2],
              ),
          )
          assert.equal(
            hasSeparatingWall,
            true,
            `Cenário ${num}: conexão bloqueada ${conn.from} ↔ ${conn.to} não tem parede 3D separadora`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que ZERO quadrados de seleção (ZoneWorldBounds) atravessam paredes 3D', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number
      const match = createPlayableMatch({
        scenarioId: spec.number,
        participants: [{ playerId: 'p1', displayName: 'Teste', characterId: 'clovis' }],
        seed: 2026 + num,
      })

      const boardTiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        EMPTY_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      )
      const zoneBounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(boardTiles, DEFAULT_TILE_SIZE)

      for (const zone of Object.values(zoneBounds)) {
        const minX = zone.center[0] - zone.width / 2
        const maxX = zone.center[0] + zone.width / 2
        const minZ = zone.center[2] - zone.depth / 2
        const maxZ = zone.center[2] + zone.depth / 2

        // Margem = recuo da moldura de ZoneOverlays (0.14 de cada lado)
        for (const wall of wallsWorld) {
          const crosses = segmentCrossesRectInteriorXZ(
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
            minX,
            maxX,
            minZ,
            maxZ,
            0.14,
          )
          assert.equal(
            crosses,
            false,
            `Cenário ${num}: quadrado de seleção da zona ${zone.zoneId} atravessa parede da peça ${wall.tileId} (${wall.face})`,
          )
        }
      }
    }
  })

  it('garante em TODAS as 11 missões (Quests 0–10) que TODOS os selos de spawn ficam centralizados e NUNCA colidem com paredes', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number
      const match = createPlayableMatch({
        scenarioId: spec.number,
        participants: [{ playerId: 'p1', displayName: 'Teste', characterId: 'clovis' }],
        seed: 2026 + num,
      })

      const boardTiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        EMPTY_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      )
      const zoneBounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize: DEFAULT_TILE_SIZE,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const wallsWorld = collectBoardWallsWorld(boardTiles, DEFAULT_TILE_SIZE)

      const allSpawnZones = [
        ...match.spawnZones,
        ...(match.necromancerSpawnZones ?? []),
      ]
      assert.ok(allSpawnZones.length > 0, `Cenário ${num} deve possuir zonas de spawn`)

      for (const zoneId of allSpawnZones) {
        const bounds = zoneBounds[zoneId]
        assert.ok(bounds, `Cenário ${num}: bounds ausentes para spawn ${zoneId}`)

        const pos = computeMarkerOffset(bounds, 'center', { elevationY: 0 })
        // Deve estar exatamente no centro do quadrado
        assert.deepEqual(pos, [bounds.center[0], 0, bounds.center[2]])

        const metrics = computeSpawnSealMetrics(DEFAULT_TILE_SIZE, bounds)
        const sealRadius = metrics.sealDiameter / 2

        for (const wall of wallsWorld) {
          const dist = pointToSegmentDistanceXZ(
            pos[0],
            pos[2],
            wall.start[0],
            wall.start[2],
            wall.end[0],
            wall.end[2],
          )
          const minAllowed = sealRadius + wall.halfThickness * 0.5
          assert.ok(
            dist >= minAllowed,
            `Cenário ${num}: selo de spawn em ${zoneId} (r=${sealRadius.toFixed(3)}) entra embaixo da parede de ${wall.tileId} (dist=${dist.toFixed(3)} < ${minAllowed.toFixed(3)})`,
          )
        }
      }
    }
  })

  it('posiciona todas as portas em todos os 11 cenários dentro da peça correta e na aresta compartilhada', () => {
    for (const spec of SCENARIO_CATALOG) {
      const num = spec.number
      const match = createPlayableMatch({
        scenarioId: spec.number,
        participants: [{ playerId: 'p1', displayName: 'Teste', characterId: 'clovis' }],
        seed: 2026 + num,
      })

      const boardTiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        EMPTY_TEXTURES,
        { tileSize: DEFAULT_TILE_SIZE },
      )
      const grid = computeBoardGridMetrics(boardTiles, DEFAULT_TILE_SIZE)

      for (const door of Object.values(match.navigation.graph.doors)) {
        const placement = resolveBoardDoorPlacement(door.id, boardTiles, DEFAULT_TILE_SIZE)
        assert.ok(placement, `Cenário ${num}: porta ${door.id} sem âncora em TILE_ARCHITECTURE`)

        const parsed = parseTileDoorId(door.id)
        assert.ok(parsed)
        const tile = boardTiles.find(t => t.id === parsed.tileId)!
        const [cx, , cz] = tileCoordToWorldCenter(tile.coord, grid)
        const half = DEFAULT_TILE_SIZE / 2
        assert.ok(Math.abs(placement.position[0] - cx) <= half + 1e-6)
        assert.ok(Math.abs(placement.position[2] - cz) <= half + 1e-6)
      }
    }
  })

  it('é 100% resistente a resizing (tileSize em [3.5, 5, 7.5, 10]) preservando proporções e folga de spawns/paredes', () => {
    const match = createPlayableMatch({
      scenarioId: 10,
      participants: [{ playerId: 'p1', displayName: 'Teste', characterId: 'clovis' }],
      seed: 2036,
    })

    const baseTiles = createBoardTilesFromPlacements(
      match.board.placements,
      TILE_DEFINITIONS,
      EMPTY_TEXTURES,
      { tileSize: DEFAULT_TILE_SIZE },
    )
    const firstDoor = Object.values(match.navigation.graph.doors)[0]!
    const baseDoor = resolveBoardDoorPlacement(firstDoor.id, baseTiles, DEFAULT_TILE_SIZE)!

    for (const tileSize of [3.5, 5, 7.5, 10]) {
      const ratio = tileSize / DEFAULT_TILE_SIZE
      const scaledTiles = createBoardTilesFromPlacements(
        match.board.placements,
        TILE_DEFINITIONS,
        EMPTY_TEXTURES,
        { tileSize },
      )
      const scaledDoor = resolveBoardDoorPlacement(firstDoor.id, scaledTiles, tileSize)!

      assert.ok(Math.abs(scaledDoor.position[0] - baseDoor.position[0] * ratio) < 1e-6)
      assert.ok(Math.abs(scaledDoor.position[2] - baseDoor.position[2] * ratio) < 1e-6)
      assert.equal(scaledDoor.rotationY, baseDoor.rotationY)

      // Paredes e props escalam linearmente com tileSize
      const wall = TILE_ARCHITECTURE['1V'].walls[0]
      const resolvedWall = resolveWallSegmentLocal(wall, tileSize)
      const expectedLen = Math.hypot(wall.u1 - wall.u0, wall.v1 - wall.v0) * tileSize
      assert.ok(Math.abs(resolvedWall.length - expectedLen) < 1e-6)
      assert.ok(Math.abs(resolvedWall.scale[0] - expectedLen / WALL_MODEL_NATIVE_LENGTH) < 1e-6)
      assert.ok(Math.abs(resolvedWall.scale[1] - WALL_BASE_HEIGHT_SCALE * ratio) < 1e-6)
      assert.ok(Math.abs(resolvedWall.scale[2] - WALL_BASE_THICKNESS_SCALE * ratio) < 1e-6)

      const prop = TILE_ARCHITECTURE['1V'].props[0]
      const resolvedProp = resolvePropPlacementLocal(prop, tileSize)
      assert.ok(Math.abs(resolvedProp.scale - prop.baseScale * ratio) < 1e-6)

      // Spawns continuam sem colidir com paredes mesmo após resize
      const scaledBounds = buildBoardZonesWorldBounds(TILE_DEFINITIONS, match.board.placements, {
        tileSize,
        tileThickness: DEFAULT_TILE_THICKNESS,
        zoneRegionsByFace: TILE_ZONE_REGIONS_BY_FACE,
      })
      const scaledWalls = collectBoardWallsWorld(scaledTiles, tileSize)
      for (const spawnZoneId of match.spawnZones) {
        const b = scaledBounds[spawnZoneId]
        const m = computeSpawnSealMetrics(tileSize, b)
        for (const w of scaledWalls) {
          const d = pointToSegmentDistanceXZ(b.center[0], b.center[2], w.start[0], w.start[2], w.end[0], w.end[2])
          assert.ok(d >= m.sealDiameter / 2 + w.halfThickness * 0.5)
        }
      }
    }
  })

  it('transforma corretamente portas e zonas nas 4 rotações (0°, 90°, 180°, 270°)', () => {
    const grid = computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }], DEFAULT_TILE_SIZE)
    const anchor = { u: 0.7, v: 0.25, orientation: 'vertical' as const }

    const r0 = resolveDoorAnchorWorld({ coord: { col: 0, row: 0 }, orientation: 0 }, anchor, grid)
    const r90 = resolveDoorAnchorWorld({ coord: { col: 0, row: 0 }, orientation: 90 }, anchor, grid)
    const r180 = resolveDoorAnchorWorld({ coord: { col: 0, row: 0 }, orientation: 180 }, anchor, grid)
    const r270 = resolveDoorAnchorWorld({ coord: { col: 0, row: 0 }, orientation: 270 }, anchor, grid)

    assert.ok(Math.abs(r0.position[0] - 1.0) < 1e-6 && Math.abs(r0.position[2] - -1.25) < 1e-6)
    assert.ok(Math.abs(r90.position[0] - 1.25) < 1e-6 && Math.abs(r90.position[2] - 1.0) < 1e-6)
    assert.ok(Math.abs(r180.position[0] - -1.0) < 1e-6 && Math.abs(r180.position[2] - 1.25) < 1e-6)
    assert.ok(Math.abs(r270.position[0] - -1.25) < 1e-6 && Math.abs(r270.position[2] - -1.0) < 1e-6)

    assert.ok(Math.abs(r0.rotationY - Math.PI / 2) < 1e-6)
    assert.equal(r90.rotationY, 0)
    assert.ok(Math.abs(r180.rotationY - Math.PI / 2) < 1e-6)
    assert.equal(r270.rotationY, 0)
  })

  it('deriveTileArchitectureFromDefinition e buildZoneRegionsFromSplit são determinísticos para peças customizadas', () => {
    const regions = buildZoneRegionsFromSplit({ splitU: 0.4, splitV: 0.6 })
    assert.deepEqual(regions.nw, { u0: 0, v0: 0, u1: 0.4, v1: 0.6 })
    assert.deepEqual(regions.se, { u0: 0.4, v0: 0.6, u1: 1, v1: 1 })

    const specA = deriveTileArchitectureFromDefinition(TILE_DEFINITIONS['tile-1V'], { splitU: 0.48, splitV: 0.52 })
    const specB = deriveTileArchitectureFromDefinition(TILE_DEFINITIONS['tile-1V'], { splitU: 0.48, splitV: 0.52 })
    assert.deepEqual(specA, specB)
  })
})
