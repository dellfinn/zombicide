import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type * as CoreModule from '../core'
import type {
  EnemyLayoutInput,
  OccupiedSlot,
  ZoneWorldBounds,
} from '../types'

const coreUrl = new URL('../core.ts', import.meta.url).href
const {
  CORE_DEFAULT_TILE_SIZE: DEFAULT_TILE_SIZE,
  CORE_MINIATURE_BASE_Y: MINIATURE_BASE_Y,
  DEFAULT_SLOT_PADDING,
  DEFAULT_ZONE_MARGIN,
  ENEMY_ARCHETYPE_SPECS,
  SAMPLE_ENEMY_DEFINITIONS,
  SAMPLE_SURVIVOR_SLOTS,
  SAMPLE_ZONE_BOUNDS,
  computeEnemySlotOffsets,
  createFixtureHorde,
  getEnemyVisualSpec,
  quarterTurnToRadians,
  resolveEnemyArchetype,
  sampleEnemyAnimation,
  summarizeEnemyCrowd,
} = (await import(coreUrl)) as typeof CoreModule

describe('Enemy visual archetypes & Shared 3D contract', () => {
  it('differentiates scale, baseRadius, bodyHeight and baseRing color across canonical archetypes', () => {
    const archetypes = ['walker', 'runner', 'fatty', 'necromancer', 'abomination'] as const
    const specs = archetypes.map(a => ENEMY_ARCHETYPE_SPECS[a])

    const uniqueColors = new Set(specs.map(s => s.palette.baseRing))
    const uniqueRadii = new Set(specs.map(s => s.baseRadius))
    const uniqueScales = new Set(specs.map(s => s.scale))

    assert.equal(uniqueColors.size, archetypes.length)
    assert.equal(uniqueRadii.size, archetypes.length)
    assert.equal(uniqueScales.size, archetypes.length)

    // Hierarquia física: runner < walker < fatty < abomination
    assert.ok(ENEMY_ARCHETYPE_SPECS.runner.baseRadius < ENEMY_ARCHETYPE_SPECS.walker.baseRadius)
    assert.ok(ENEMY_ARCHETYPE_SPECS.walker.baseRadius < ENEMY_ARCHETYPE_SPECS.fatty.baseRadius)
    assert.ok(ENEMY_ARCHETYPE_SPECS.fatty.baseRadius < ENEMY_ARCHETYPE_SPECS.abomination.baseRadius)
    assert.ok(ENEMY_ARCHETYPE_SPECS.abomination.bodyHeight > ENEMY_ARCHETYPE_SPECS.necromancer.bodyHeight)
  })

  it('resolves PT/EN aliases and falls back deterministically to generic for unknown types', () => {
    assert.equal(resolveEnemyArchetype('walker'), 'walker')
    assert.equal(resolveEnemyArchetype('Caminhante'), 'walker')
    assert.equal(resolveEnemyArchetype('CORREDOR_ELITE'), 'runner')
    assert.equal(resolveEnemyArchetype('Balofo'), 'fatty')
    assert.equal(resolveEnemyArchetype('Abominação'), 'abomination')
    assert.equal(resolveEnemyArchetype('necromante'), 'necromancer')

    assert.equal(resolveEnemyArchetype('spectral_dragon_xyz'), 'generic')
    assert.equal(resolveEnemyArchetype(''), 'generic')

    const fallbackSpec = getEnemyVisualSpec('unknown_cult_beast')
    assert.equal(fallbackSpec.archetype, 'generic')
    assert.ok(fallbackSpec.scale > 0)
    assert.ok(fallbackSpec.baseRadius > 0)
    assert.equal(fallbackSpec.palette.baseRing, ENEMY_ARCHETYPE_SPECS.generic.palette.baseRing)
  })

  it('converts QuarterTurn clockwise degrees to Three.js rotationY radians', () => {
    assert.equal(quarterTurnToRadians(0), 0)
    assert.ok(Math.abs(quarterTurnToRadians(90) - -Math.PI / 2) < 1e-9)
    assert.ok(Math.abs(quarterTurnToRadians(180) - -Math.PI) < 1e-9)
    assert.ok(Math.abs(quarterTurnToRadians(270) - -(3 * Math.PI) / 2) < 1e-9)
  })
})

describe('computeEnemySlotOffsets (1, 5, 12, 25 enemies)', () => {
  const zoneBounds: ZoneWorldBounds = SAMPLE_ZONE_BOUNDS['zone-center']
  const survivors: readonly OccupiedSlot[] = SAMPLE_SURVIVOR_SLOTS['zone-center']

  for (const count of [1, 5, 12, 25]) {
    it(`distributes ${count} enemies deterministically without collisions and within ZoneWorldBounds`, () => {
      const horde = createFixtureHorde(zoneBounds.zoneId, count)
      const reversedHorde = [...horde].reverse()

      const layoutA = computeEnemySlotOffsets(zoneBounds, horde, {
        occupiedSlots: survivors,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      })
      const layoutB = computeEnemySlotOffsets(zoneBounds, reversedHorde, {
        occupiedSlots: survivors,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      })

      assert.deepEqual(layoutA.placements, layoutB.placements)
      assert.deepEqual(layoutA.hiddenEnemyIds, layoutB.hiddenEnemyIds)
      assert.deepEqual(layoutA.crowdSummary, layoutB.crowdSummary)

      assert.equal(
        layoutA.placements.length + layoutA.hiddenEnemyIds.length,
        count,
      )
      assert.equal(layoutA.crowdSummary.totalCount, count)

      for (const p of layoutA.placements) {
        assert.equal(p.worldPosition[1], MINIATURE_BASE_Y)

        const minX =
          zoneBounds.center[0] - zoneBounds.width / 2 + DEFAULT_ZONE_MARGIN + p.baseRadius
        const maxX =
          zoneBounds.center[0] + zoneBounds.width / 2 - DEFAULT_ZONE_MARGIN - p.baseRadius
        const minZ =
          zoneBounds.center[2] - zoneBounds.depth / 2 + DEFAULT_ZONE_MARGIN + p.baseRadius
        const maxZ =
          zoneBounds.center[2] + zoneBounds.depth / 2 - DEFAULT_ZONE_MARGIN - p.baseRadius

        assert.ok(
          p.worldPosition[0] >= minX - 1e-3 && p.worldPosition[0] <= maxX + 1e-3,
          `X=${p.worldPosition[0]} outside [${minX}, ${maxX}]`,
        )
        assert.ok(
          p.worldPosition[2] >= minZ - 1e-3 && p.worldPosition[2] <= maxZ + 1e-3,
          `Z=${p.worldPosition[2]} outside [${minZ}, ${maxZ}]`,
        )

        for (const s of survivors) {
          const dist = Math.hypot(
            p.worldPosition[0] - s.position[0],
            p.worldPosition[2] - s.position[2],
          )
          const minDist = p.baseRadius + s.radius + DEFAULT_SLOT_PADDING
          assert.ok(
            dist >= minDist - 1e-3,
            `Enemy ${p.enemyId} collides with survivor ${s.id} (dist=${dist}, min=${minDist})`,
          )
        }
      }

      for (let i = 0; i < layoutA.placements.length; i++) {
        for (let j = i + 1; j < layoutA.placements.length; j++) {
          const a = layoutA.placements[i]
          const b = layoutA.placements[j]
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          )
          const minDist = a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING
          assert.ok(
            dist >= minDist - 1e-3,
            `Enemies ${a.enemyId} and ${b.enemyId} overlap (dist=${dist}, min=${minDist})`,
          )
        }
      }

      if (count >= 12) {
        assert.equal(layoutA.showCrowdBadge, true)
        assert.ok(layoutA.hiddenEnemyIds.length > 0)
        assert.ok(
          layoutA.placements.some(p => p.archetype === 'abomination'),
          'Abomination should be prioritized in visible slots',
        )
      }
    })
  }

  it('respects reservedAreas and polygon ZoneWorldBounds', () => {
    const polygonZone: ZoneWorldBounds = {
      zoneId: 'zone-poly',
      tileId: 'tile-4V',
      center: [DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE],
      width: 4,
      depth: 4,
      polygon: [
        [DEFAULT_TILE_SIZE - 2, 0, DEFAULT_TILE_SIZE - 2],
        [DEFAULT_TILE_SIZE + 2, 0, DEFAULT_TILE_SIZE - 2],
        [DEFAULT_TILE_SIZE + 2, 0, DEFAULT_TILE_SIZE + 2],
        [DEFAULT_TILE_SIZE - 2, 0, DEFAULT_TILE_SIZE + 2],
      ],
    }

    const enemies: EnemyLayoutInput[] = [
      { id: 'e-1', typeId: 'walker' },
      { id: 'e-2', typeId: 'runner' },
      { id: 'e-3', typeId: 'fatty' },
    ]

    const layout = computeEnemySlotOffsets(polygonZone, enemies, {
      reservedAreas: [
        { kind: 'circle', center: [DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE], radius: 0.75 },
      ],
    })

    assert.equal(layout.placements.length, 3)
    for (const p of layout.placements) {
      const distFromCenter = Math.hypot(
        p.worldPosition[0] - DEFAULT_TILE_SIZE,
        p.worldPosition[2] - DEFAULT_TILE_SIZE,
      )
      assert.ok(distFromCenter >= 0.75 + p.baseRadius + DEFAULT_SLOT_PADDING - 1e-3)
    }
  })
})

describe('summarizeEnemyCrowd', () => {
  it('accurately counts mixed enemy types in crowded zones and formats deterministic badgeLabel', () => {
    const enemies: EnemyLayoutInput[] = [
      { id: 'w1', typeId: 'walker' },
      { id: 'w2', typeId: 'walker' },
      { id: 'w3', typeId: 'walker' },
      { id: 'r1', typeId: 'runner' },
      { id: 'r2', typeId: 'runner' },
      { id: 'f1', typeId: 'fatty' },
      { id: 'a1', typeId: 'abomination' },
      { id: 'n1', typeId: 'necromancer' },
      { id: 'u1', typeId: 'custom_ghoul' },
    ]

    const summary = summarizeEnemyCrowd(enemies, SAMPLE_ENEMY_DEFINITIONS, 6)

    assert.equal(summary.totalCount, 9)
    assert.equal(summary.isCrowded, true)
    assert.equal(
      summary.byType.reduce((acc, item) => acc + item.count, 0),
      9,
    )

    assert.deepEqual(
      summary.byType.map(item => [item.typeId, item.count]),
      [
        ['abomination', 1],
        ['necromancer', 1],
        ['fatty', 1],
        ['runner', 2],
        ['walker', 3],
        ['custom_ghoul', 1],
      ],
    )

    assert.ok(summary.badgeLabel.startsWith('×9'))
    assert.ok(summary.badgeLabel.includes('1Abo'))
    assert.ok(summary.badgeLabel.includes('3Cam'))
  })

  it('returns empty non-crowded summary when zone has zero enemies', () => {
    const summary = summarizeEnemyCrowd([])
    assert.equal(summary.totalCount, 0)
    assert.equal(summary.isCrowded, false)
    assert.equal(summary.byType.length, 0)
    assert.equal(summary.badgeLabel, '')
  })
})

describe('sampleEnemyAnimation (frameloop="demand" visual states)', () => {
  it('idles with active=false when not targeted, and animates cleanly for damaged/eliminated/moving/attacking', () => {
    const idle = sampleEnemyAnimation({
      state: 'idle',
      elapsedSec: 0,
      toPosition: [1, 0, 2],
    })
    assert.equal(idle.active, false)
    assert.equal(idle.visible, true)
    assert.equal(idle.offsetY, 0)

    const targeted = sampleEnemyAnimation({
      state: 'targeted',
      elapsedSec: 0.35,
      toPosition: [1, 0, 2],
    })
    assert.equal(targeted.active, true)
    assert.ok(targeted.targetPulse >= 0 && targeted.targetPulse <= 1)

    const damagedMid = sampleEnemyAnimation({
      state: 'damaged',
      elapsedSec: 0.1,
      toPosition: [1, 0, 2],
    })
    assert.equal(damagedMid.active, true)
    assert.ok(damagedMid.emissiveIntensity > 0)

    const damagedDone = sampleEnemyAnimation({
      state: 'damaged',
      elapsedSec: 1.0,
      toPosition: [1, 0, 2],
    })
    assert.equal(damagedDone.active, false)

    const eliminatedDone = sampleEnemyAnimation({
      state: 'eliminated',
      elapsedSec: 1.0,
      toPosition: [1, 0, 2],
    })
    assert.equal(eliminatedDone.visible, false)
    assert.equal(eliminatedDone.scale, 0)
    assert.equal(eliminatedDone.active, false)

    const movingStart = sampleEnemyAnimation({
      state: 'moving',
      elapsedSec: 0,
      fromPosition: [0, 0, 0],
      toPosition: [5, 0, 0],
    })
    assert.ok(Math.abs(movingStart.offsetX - -5) < 1e-6)
    assert.equal(movingStart.active, true)

    const movingDone = sampleEnemyAnimation({
      state: 'moving',
      elapsedSec: 1.0,
      fromPosition: [0, 0, 0],
      toPosition: [5, 0, 0],
    })
    assert.equal(movingDone.offsetX, 0)
    assert.equal(movingDone.offsetY, 0)
    assert.equal(movingDone.active, false)

    const attackingMid = sampleEnemyAnimation({
      state: 'attacking',
      elapsedSec: 0.19,
      toPosition: [0, 0, 0],
      targetPosition: [0, 0, 2],
    })
    assert.ok(attackingMid.offsetZ > 0)
    assert.equal(attackingMid.active, true)
  })
})

describe('Célula real de tabuleiro (1.667×1.667) — anti-sobreposição herói×zumbi e zumbi×zumbi', () => {
  const streetCell: ZoneWorldBounds = {
    zoneId: 't0:street_mid',
    tileId: 'tile-0',
    center: [0, 0, 0],
    width: 5 / 3,
    depth: 5 / 3,
  }

  it('separa 1 sobrevivente + 1 a 3 zumbis na mesma célula sem clipping nem sobreposição', async () => {
    const { buildSurvivorOccupiedSlotsByZone } = (await import(
      new URL('../../survivors/zoneLayout.ts', import.meta.url).href
    )) as typeof import('../../survivors/zoneLayout')

    const contested = new Set([streetCell.zoneId])
    const occupiedByZone = buildSurvivorOccupiedSlotsByZone(
      [{ state: { entityId: 'clovis', zoneId: streetCell.zoneId } }],
      { [streetCell.zoneId]: streetCell },
      contested,
      0.28,
    )
    const survivorSlots = occupiedByZone[streetCell.zoneId]
    assert.equal(survivorSlots.length, 1)
    // Sobrevivente solitário desloca-se do centro quando a zona tem inimigos
    assert.ok(
      Math.hypot(survivorSlots[0].position[0], survivorSlots[0].position[2]) > 0.15,
      'Sobrevivente deve sair do centro em zona contestada para dar espaço aos zumbis',
    )

    for (const enemyCount of [1, 2, 3]) {
      const enemies: EnemyLayoutInput[] = Array.from({ length: enemyCount }, (_, i) => ({
        id: `walker-${i + 1}`,
        typeId: 'walker',
      }))
      const layout = computeEnemySlotOffsets(streetCell, enemies, {
        occupiedSlots: survivorSlots,
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      })

      assert.equal(
        layout.placements.length,
        enemyCount,
        `Todos os ${enemyCount} zumbis devem caber visíveis ao lado do sobrevivente`,
      )
      assert.equal(layout.hiddenEnemyIds.length, 0)

      for (const p of layout.placements) {
        const distToHero = Math.hypot(
          p.worldPosition[0] - survivorSlots[0].position[0],
          p.worldPosition[2] - survivorSlots[0].position[2],
        )
        const minHeroDist = p.baseRadius + survivorSlots[0].radius + DEFAULT_SLOT_PADDING
        assert.ok(
          distToHero >= minHeroDist - 1e-3,
          `Zumbi ${p.enemyId} invadiu espaço do herói (dist=${distToHero.toFixed(3)}, min=${minHeroDist.toFixed(3)})`,
        )
      }

      for (let i = 0; i < layout.placements.length; i++) {
        for (let j = i + 1; j < layout.placements.length; j++) {
          const a = layout.placements[i]
          const b = layout.placements[j]
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          )
          const minDist = a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING
          assert.ok(
            dist >= minDist - 1e-3,
            `Zumbis ${a.enemyId} e ${b.enemyId} sobrepostos (dist=${dist.toFixed(3)}, min=${minDist.toFixed(3)})`,
          )
        }
      }
    }
  })

  it('espalha de 2 a 4 zumbis pela área disponível da célula sem aglomerar no centro', () => {
    for (const enemyCount of [2, 3, 4]) {
      const enemies: EnemyLayoutInput[] = Array.from({ length: enemyCount }, (_, i) => ({
        id: `z-${i + 1}`,
        typeId: 'walker',
      }))
      const layout = computeEnemySlotOffsets(streetCell, enemies, {
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      })

      assert.equal(layout.placements.length, enemyCount)
      assert.equal(layout.hiddenEnemyIds.length, 0)

      let minPairDist = Infinity
      for (let i = 0; i < layout.placements.length; i++) {
        for (let j = i + 1; j < layout.placements.length; j++) {
          const a = layout.placements[i]
          const b = layout.placements[j]
          const dist = Math.hypot(
            a.worldPosition[0] - b.worldPosition[0],
            a.worldPosition[2] - b.worldPosition[2],
          )
          if (dist < minPairDist) minPairDist = dist
          const minDist = a.baseRadius + b.baseRadius + DEFAULT_SLOT_PADDING
          assert.ok(
            dist >= minDist - 1e-3,
            `Zumbis ${a.enemyId} e ${b.enemyId} sobrepostos (dist=${dist.toFixed(3)}, min=${minDist.toFixed(3)})`,
          )
        }
      }

      if (enemyCount === 2) {
        assert.ok(
          minPairDist >= 0.75,
          `2 zumbis devem aproveitar o espaço livre da célula (obtido dist=${minPairDist.toFixed(3)}m)`,
        )
      }
    }
  })

  it('garante ao menos 1 zumbi visível mesmo com 4 a 6 sobreviventes lotando uma célula compacta', async () => {
    const { buildSurvivorOccupiedSlotsByZone } = (await import(
      new URL('../../survivors/zoneLayout.ts', import.meta.url).href
    )) as typeof import('../../survivors/zoneLayout')

    const compactCell: ZoneWorldBounds = {
      zoneId: 't0:c',
      tileId: 't0',
      center: [0, 0, 0],
      width: 1.475,
      depth: 1.5,
    }
    const contested = new Set([compactCell.zoneId])
    const sixHeroes = ['clovis', 'nelly', 'baldric', 'ann', 'samson', 'silas'].map(id => ({
      state: { entityId: id, zoneId: compactCell.zoneId },
    }))
    const occupiedByZone = buildSurvivorOccupiedSlotsByZone(
      sixHeroes,
      { [compactCell.zoneId]: compactCell },
      contested,
      0.28,
    )

    const layout = computeEnemySlotOffsets(
      compactCell,
      [{ id: 'runner-1', typeId: 'runner' }],
      {
        occupiedSlots: occupiedByZone[compactCell.zoneId],
        definitions: SAMPLE_ENEMY_DEFINITIONS,
      },
    )

    assert.equal(layout.placements.length, 1)
    assert.equal(layout.hiddenEnemyIds.length, 0)
    assert.equal(layout.showCrowdBadge, false)
  })
})
