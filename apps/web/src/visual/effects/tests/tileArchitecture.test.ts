import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  SCENARIO_CATALOG,
  TILE_DEFINITIONS,
  createPlayableMatch,
} from '../../../../../../packages/engine/scenarios/index.ts'
import {
  DEFAULT_TILE_SIZE,
  computeBoardGridMetrics,
  quarterTurnToRadians,
  tileCoordToWorldCenter,
} from '../../board/coordinates.ts'
import type { BoardTileData, QuarterTurn } from '../../board/types.ts'
import {
  TILE_ARCHITECTURE,
  WALL_BASE_HEIGHT_SCALE,
  WALL_BASE_THICKNESS_SCALE,
  WALL_MODEL_NATIVE_LENGTH,
  parseTileDoorId,
  resolveBoardDoorPlacement,
  resolveDoorAnchorWorld,
  resolvePropPlacementLocal,
  resolveWallSegmentLocal,
  type WallSegmentUV,
} from '../tileArchitecture.ts'

function pointToSegmentDistance(
  px: number,
  pz: number,
  [x1, z1, x2, z2]: WallSegmentUV,
): number {
  const dx = x2 - x1
  const dz = z2 - z1
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-12) return Math.hypot(px - x1, pz - z1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq))
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz))
}

function makeBoardTilesFromScenario(
  placements: readonly {
    readonly tileInstanceId: string
    readonly tileDefId: string
    readonly col: number
    readonly row: number
    readonly rotation: QuarterTurn
  }[],
  tileSize = DEFAULT_TILE_SIZE,
): BoardTileData[] {
  return placements.map(p => {
    const def = TILE_DEFINITIONS[p.tileDefId]
    assert.ok(def, `Definição ausente para ${p.tileDefId}`)
    return {
      id: p.tileInstanceId,
      face: def.face,
      coord: { col: p.col, row: p.row },
      orientation: p.rotation,
      textureRef: `BP-tile-${def.face}.webp`,
      size: tileSize,
      gridSize: def.gridSize,
    }
  })
}

describe('tileArchitecture — cobertura total de paredes, portas e resistência a resize (Quests 0–10)', () => {
  it('cobre 100% das 18 faces oficiais com paredes válidas e todas as portas declaradas no motor', () => {
    const defs = Object.values(TILE_DEFINITIONS)
    assert.equal(defs.length, 18)

    for (const def of defs) {
      const arch = TILE_ARCHITECTURE[def.face]
      assert.ok(arch, `Face oficial ${def.face} ausente em TILE_ARCHITECTURE`)
      assert.ok(arch.walls.length >= 4, `Face ${def.face} precisa delimitar paredes (>= 4 segmentos)`)

      for (const [u1, v1, u2, v2] of arch.walls) {
        for (const coord of [u1, v1, u2, v2]) {
          assert.ok(
            coord >= 0 && coord <= 1,
            `Coordenada de parede fora de [0..1] na face ${def.face}: ${coord}`,
          )
        }
        assert.ok(
          Math.hypot(u2 - u1, v2 - v1) > 0.01,
          `Segmento degenerado na face ${def.face}`,
        )
      }

      const engineDoorIds = new Set(
        def.connections
          .filter(c => c.doorLocalId !== undefined)
          .map(c => c.doorLocalId!),
      )
      assert.ok(engineDoorIds.size >= 1, `Face ${def.face} sem portas no motor`)

      for (const doorLocalId of engineDoorIds) {
        const anchor = arch.doors[doorLocalId]
        assert.ok(
          anchor,
          `Porta "${doorLocalId}" da face ${def.face} sem âncora em TILE_ARCHITECTURE`,
        )
        assert.ok(anchor.u > 0.05 && anchor.u < 0.95, `Porta ${def.face}:${doorLocalId} u fora da área interna`)
        assert.ok(anchor.v > 0.05 && anchor.v < 0.95, `Porta ${def.face}:${doorLocalId} v fora da área interna`)

        // Nenhuma parede sólida pode atravessar o centro da porta (o vão precisa estar aberto)
        for (const wall of arch.walls) {
          const dist = pointToSegmentDistance(anchor.u, anchor.v, wall)
          assert.ok(
            dist >= 0.04,
            `Parede [${wall.join(',')}] invade o vão da porta ${def.face}:${doorLocalId} (dist=${dist.toFixed(4)})`,
          )
        }
      }
    }
  })

  it('posiciona todas as portas e paredes em todos os 11 cenários (Quests 0 a 10) dentro dos limites de cada peça', () => {
    assert.equal(SCENARIO_CATALOG.length, 11)

    for (const spec of SCENARIO_CATALOG) {
      const match = createPlayableMatch({
        scenarioId: spec.number,
        seed: 2026 + spec.number,
        participants: [{ playerId: 'p1', characterId: 'clovis' }],
      })

      const tiles = makeBoardTilesFromScenario(match.board.placements, DEFAULT_TILE_SIZE)
      const metrics = computeBoardGridMetrics(tiles, DEFAULT_TILE_SIZE)

      // Todas as peças da missão têm paredes definidas
      for (const tile of tiles) {
        const arch = TILE_ARCHITECTURE[tile.face]
        assert.ok(arch && arch.walls.length > 0, `Cenário ${spec.number}: peça ${tile.face} sem paredes`)
      }

      const doors = Object.values(match.navigation.graph.doors)
      assert.ok(doors.length > 0, `Cenário ${spec.number} deveria possuir portas`)

      for (const door of doors) {
        const parsed = parseTileDoorId(door.id)
        assert.ok(parsed, `DoorId fora do formato esperado: ${door.id}`)

        const resolved = resolveBoardDoorPlacement(door.id, tiles, DEFAULT_TILE_SIZE)
        assert.ok(
          resolved,
          `Cenário ${spec.number}: porta ${door.id} não resolveu âncora arquitetural`,
        )

        const tile = tiles.find(t => t.id === parsed.tileInstanceId)!
        const center = tileCoordToWorldCenter(tile.coord, metrics)
        const half = DEFAULT_TILE_SIZE / 2

        assert.ok(
          Math.abs(resolved.position[0] - center[0]) < half,
          `Cenário ${spec.number}: porta ${door.id} fora dos limites X da peça ${tile.face}`,
        )
        assert.ok(
          Math.abs(resolved.position[2] - center[2]) < half,
          `Cenário ${spec.number}: porta ${door.id} fora dos limites Z da peça ${tile.face}`,
        )
        assert.equal(resolved.position[1], 0)
      }
    }
  })

  it('é 100% resistente a resizing: redimensionar tileSize preserva coordenadas relativas e escala proporcionalmente', () => {
    const testSizes = [3.5, 5, 7.5, 10] as const

    for (const spec of SCENARIO_CATALOG) {
      const match = createPlayableMatch({
        scenarioId: spec.number,
        seed: 3000 + spec.number,
        participants: [{ playerId: 'p1', characterId: 'baldric' }],
      })

      const baseTiles = makeBoardTilesFromScenario(match.board.placements, DEFAULT_TILE_SIZE)
      const baseMetrics = computeBoardGridMetrics(baseTiles, DEFAULT_TILE_SIZE)

      for (const door of Object.values(match.navigation.graph.doors)) {
        const basePlacement = resolveBoardDoorPlacement(door.id, baseTiles, DEFAULT_TILE_SIZE)!
        const baseTile = baseTiles.find(t => t.id === basePlacement.tileInstanceId)!
        const baseCenter = tileCoordToWorldCenter(baseTile.coord, baseMetrics)
        const baseRelX = (basePlacement.position[0] - baseCenter[0]) / DEFAULT_TILE_SIZE
        const baseRelZ = (basePlacement.position[2] - baseCenter[2]) / DEFAULT_TILE_SIZE

        for (const nextSize of testSizes) {
          const resizedTiles = makeBoardTilesFromScenario(match.board.placements, nextSize)
          const resizedMetrics = computeBoardGridMetrics(resizedTiles, nextSize)
          const resizedPlacement = resolveBoardDoorPlacement(door.id, resizedTiles, nextSize)!
          const resizedTile = resizedTiles.find(t => t.id === resizedPlacement.tileInstanceId)!
          const resizedCenter = tileCoordToWorldCenter(resizedTile.coord, resizedMetrics)

          const relX = (resizedPlacement.position[0] - resizedCenter[0]) / nextSize
          const relZ = (resizedPlacement.position[2] - resizedCenter[2]) / nextSize

          assert.ok(Math.abs(relX - baseRelX) < 1e-9, `Drift em X no resize (${door.id}, size=${nextSize})`)
          assert.ok(Math.abs(relZ - baseRelZ) < 1e-9, `Drift em Z no resize (${door.id}, size=${nextSize})`)
          assert.equal(resizedPlacement.rotationY, basePlacement.rotationY)
          assert.ok(Math.abs(resizedPlacement.scaleFactor - nextSize / DEFAULT_TILE_SIZE) < 1e-12)
        }
      }
    }

    // Paredes e props também escalam linearmente com tileSize
    const wall = TILE_ARCHITECTURE['4R'].walls[0]
    const w5 = resolveWallSegmentLocal(wall, 5)
    const w10 = resolveWallSegmentLocal(wall, 10)
    assert.ok(Math.abs(w10.length - w5.length * 2) < 1e-9)
    assert.ok(Math.abs(w10.localPosition[0] - w5.localPosition[0] * 2) < 1e-9)
    assert.ok(Math.abs(w10.localPosition[2] - w5.localPosition[2] * 2) < 1e-9)
    assert.ok(Math.abs(w10.scale[0] - w10.length / WALL_MODEL_NATIVE_LENGTH) < 1e-9)
    assert.ok(Math.abs(w10.scale[1] - WALL_BASE_HEIGHT_SCALE * 2) < 1e-9)
    assert.ok(Math.abs(w10.scale[2] - WALL_BASE_THICKNESS_SCALE * 2) < 1e-9)

    const prop = TILE_ARCHITECTURE['1V'].props[0]
    const p5 = resolvePropPlacementLocal(prop, 5)
    const p10 = resolvePropPlacementLocal(prop, 10)
    assert.ok(Math.abs(p10.scale - p5.scale * 2) < 1e-9)
    assert.ok(Math.abs(p10.localPosition[0] - p5.localPosition[0] * 2) < 1e-9)
    assert.ok(Math.abs(p10.localPosition[2] - p5.localPosition[2] * 2) < 1e-9)
  })

  it('transforma corretamente posição e orientação de portas nas 4 rotações (0°, 90°, 180°, 270°)', () => {
    const anchor = { u: 0.7, v: 0.2, orientation: 'vertical' as const }
    const center = [10, 0, -5] as const
    const tileSize = 5

    // Local offset em 0°: dx = +1.0, dz = -1.5
    const r0 = resolveDoorAnchorWorld(anchor, 't0', '4R', 'd1', center, tileSize, 0)
    assert.deepEqual(r0.position, [11, 0, -6.5])
    assert.equal(r0.rotationY, Math.PI / 2)
    assert.equal(r0.axis, 'horizontal')

    // 90° CW: (dx, dz) -> (-dz, dx) = (+1.5, +1.0); parede vertical vira horizontal
    const r90 = resolveDoorAnchorWorld(anchor, 't0', '4R', 'd1', center, tileSize, 90)
    assert.deepEqual(r90.position, [11.5, 0, -4])
    assert.ok(Math.abs(r90.rotationY - (Math.PI / 2 + quarterTurnToRadians(90))) < 1e-9)
    assert.equal(r90.axis, 'vertical')

    // 180°: (-dx, -dz) = (-1.0, +1.5)
    const r180 = resolveDoorAnchorWorld(anchor, 't0', '4R', 'd1', center, tileSize, 180)
    assert.deepEqual(r180.position, [9, 0, -3.5])
    assert.equal(r180.axis, 'horizontal')

    // 270°: (dz, -dx) = (-1.5, -1.0)
    const r270 = resolveDoorAnchorWorld(anchor, 't0', '4R', 'd1', center, tileSize, 270)
    assert.deepEqual(r270.position, [8.5, 0, -6])
    assert.equal(r270.axis, 'vertical')
  })
})
