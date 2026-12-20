import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assembleBoardGraph } from '../../../../../../../packages/engine/board/index.ts'
import { SCENARIO_CATALOG } from '../../../../../../../packages/engine/scenarios/catalog.ts'
import { TILE_DEFINITIONS } from '../../../../../../../packages/engine/scenarios/tiles.ts'
import { resolveBoardFloorPlan } from '../resolver.ts'
import type {
  BoardFloorPlan,
  EdgeTransitionSpec,
  FloorCategory,
  ZoneFloorSpec,
} from '../types.ts'
import {
  MASK_EAST,
  MASK_NORTH,
  MASK_SOUTH,
  MASK_WEST,
  ROAD_TEXTURE_BASE_URL,
  ROAD_VARIANT_IDS,
  computeRoadAutoTiles,
  resolveRoadTileFromMask,
  type RoadVariantId,
} from '../roadAutoTile.ts'

function makeZone(
  zoneId: string,
  globalX: number,
  globalY: number,
  category: FloorCategory = 'street',
): ZoneFloorSpec {
  return {
    zoneId,
    tileInstanceId: 't0',
    globalX,
    globalY,
    category,
    roomGroupId: null,
    materialFamily: 'cobblestone',
    variantId: 'street_cobble_clean',
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    surfaceY: 0,
  }
}

function makeWallTransition(fromZone: ZoneFloorSpec, toZone: ZoneFloorSpec): EdgeTransitionSpec {
  const isHorizontal = fromZone.globalX === toZone.globalX
  const direction = isHorizontal
    ? toZone.globalY > fromZone.globalY
      ? 'south'
      : 'north'
    : toZone.globalX > fromZone.globalX
      ? 'east'
      : 'west'
  const canonicalPair =
    fromZone.zoneId < toZone.zoneId
      ? `${fromZone.zoneId}<->${toZone.zoneId}`
      : `${toZone.zoneId}<->${fromZone.zoneId}`

  return {
    edgeKey: `edge:${canonicalPair}`,
    kind: 'cutaway-wall-trim',
    fromZoneId: fromZone.zoneId,
    toZoneId: toZone.zoneId,
    axis: isHorizontal ? 'horizontal' : 'vertical',
    midpointGlobalX: (fromZone.globalX + toZone.globalX) / 2,
    midpointGlobalY: (fromZone.globalY + toZone.globalY) / 2,
    direction,
    hasStep: false,
    maxElevationY: 0.016,
  }
}

describe('Road Auto-Tiling — Contrato e Máscaras 0..15', () => {
  it('expõe exatamente os identificadores, base URL e bits cardinais do contrato compartilhado', () => {
    assert.equal(ROAD_TEXTURE_BASE_URL, '/textures/floor/roads')
    assert.deepEqual(ROAD_VARIANT_IDS, [
      'road_cobble_straight',
      'road_cobble_curve',
      'road_cobble_tee',
      'road_cobble_cross',
      'road_cobble_to_dirt',
      'road_cobble_moss_alley',
    ])
    assert.equal(MASK_NORTH, 1)
    assert.equal(MASK_EAST, 2)
    assert.equal(MASK_SOUTH, 4)
    assert.equal(MASK_WEST, 8)
  })

  it('mapeia todos os 16 valores de máscara (0..15) para variantes válidas e rotações ortogonais exatas', () => {
    const validIds = new Set<string>(ROAD_VARIANT_IDS)
    const validRotations = new Set<number>([0, 90, 180, 270])

    const expectedTable: Record<
      number,
      { readonly variants: readonly RoadVariantId[]; readonly rotationDeg: 0 | 90 | 180 | 270 }
    > = {
      0: { variants: ['road_cobble_cross'], rotationDeg: 0 },
      [MASK_NORTH]: { variants: ['road_cobble_to_dirt'], rotationDeg: 0 },
      [MASK_EAST]: { variants: ['road_cobble_to_dirt'], rotationDeg: 90 },
      [MASK_SOUTH]: { variants: ['road_cobble_to_dirt'], rotationDeg: 180 },
      [MASK_WEST]: { variants: ['road_cobble_to_dirt'], rotationDeg: 270 },
      [MASK_NORTH | MASK_SOUTH]: {
        variants: ['road_cobble_straight', 'road_cobble_moss_alley'],
        rotationDeg: 0,
      },
      [MASK_EAST | MASK_WEST]: {
        variants: ['road_cobble_straight', 'road_cobble_moss_alley'],
        rotationDeg: 90,
      },
      [MASK_EAST | MASK_SOUTH]: { variants: ['road_cobble_curve'], rotationDeg: 0 },
      [MASK_SOUTH | MASK_WEST]: { variants: ['road_cobble_curve'], rotationDeg: 90 },
      [MASK_WEST | MASK_NORTH]: { variants: ['road_cobble_curve'], rotationDeg: 180 },
      [MASK_NORTH | MASK_EAST]: { variants: ['road_cobble_curve'], rotationDeg: 270 },
      [MASK_EAST | MASK_SOUTH | MASK_WEST]: { variants: ['road_cobble_tee'], rotationDeg: 0 },
      [MASK_SOUTH | MASK_WEST | MASK_NORTH]: { variants: ['road_cobble_tee'], rotationDeg: 90 },
      [MASK_WEST | MASK_NORTH | MASK_EAST]: { variants: ['road_cobble_tee'], rotationDeg: 180 },
      [MASK_NORTH | MASK_EAST | MASK_SOUTH]: { variants: ['road_cobble_tee'], rotationDeg: 270 },
      [MASK_NORTH | MASK_EAST | MASK_SOUTH | MASK_WEST]: {
        variants: ['road_cobble_cross'],
        rotationDeg: 0,
      },
    }

    assert.equal(Object.keys(expectedTable).length, 16)

    for (let mask = 0; mask < 16; mask++) {
      const result = resolveRoadTileFromMask(mask, `zone_${mask}`, 1337)
      const expected = expectedTable[mask]

      assert.ok(validIds.has(result.variantId), `Variant inválida para máscara ${mask}`)
      assert.ok(validRotations.has(result.rotationDeg), `Rotação inválida para máscara ${mask}`)
      assert.ok(
        expected.variants.includes(result.variantId),
        `Máscara ${mask}: esperado ${expected.variants.join('|')}, recebido ${result.variantId}`,
      )
      assert.equal(
        result.rotationDeg,
        expected.rotationDeg,
        `Máscara ${mask}: rotação esperada ${expected.rotationDeg}, recebida ${result.rotationDeg}`,
      )
    }
  })

  it('mantém determinismo estrito em chamadas repetidas e distribuição ~80/20 entre straight e moss_alley', () => {
    const sampleSize = 1000
    let mossCountNS = 0
    let straightCountNS = 0
    let mossCountEW = 0
    let straightCountEW = 0

    for (let i = 0; i < sampleSize; i++) {
      const key = `street:${i % 25},${Math.floor(i / 25)}`

      const nsA = resolveRoadTileFromMask(MASK_NORTH | MASK_SOUTH, key, 2026)
      const nsB = resolveRoadTileFromMask(MASK_NORTH | MASK_SOUTH, key, 2026)
      assert.deepEqual(nsA, nsB)
      assert.equal(nsA.rotationDeg, 0)

      if (nsA.variantId === 'road_cobble_moss_alley') mossCountNS++
      else if (nsA.variantId === 'road_cobble_straight') straightCountNS++
      else assert.ok(false, `Variante inesperada para N|S: ${nsA.variantId}`)

      const ewA = resolveRoadTileFromMask(MASK_EAST | MASK_WEST, key, 2026)
      const ewB = resolveRoadTileFromMask(MASK_EAST | MASK_WEST, key, 2026)
      assert.deepEqual(ewA, ewB)
      assert.equal(ewA.rotationDeg, 90)

      if (ewA.variantId === 'road_cobble_moss_alley') mossCountEW++
      else if (ewA.variantId === 'road_cobble_straight') straightCountEW++
      else assert.ok(false, `Variante inesperada para E|W: ${ewA.variantId}`)
    }

    assert.equal(mossCountNS + straightCountNS, sampleSize)
    assert.equal(mossCountEW + straightCountEW, sampleSize)

    const mossRatioNS = mossCountNS / sampleSize
    const mossRatioEW = mossCountEW / sampleSize

    assert.ok(
      mossRatioNS >= 0.14 && mossRatioNS <= 0.26,
      `Proporção de moss_alley (N|S) fora da faixa ~20%: ${(mossRatioNS * 100).toFixed(1)}%`,
    )
    assert.ok(
      mossRatioEW >= 0.14 && mossRatioEW <= 0.26,
      `Proporção de moss_alley (E|W) fora da faixa ~20%: ${(mossRatioEW * 100).toFixed(1)}%`,
    )
  })
})

describe('Road Auto-Tiling — Tabuleiro Sintético e Bloqueio por Parede', () => {
  it('resolve reta, curva, T, cruzamento, fim de rua, zona isolada e bloqueia cutaway-wall-trim entre ruas', () => {
    /*
      Layout sintético (globalX, globalY):
          x=0        x=1        x=2        x=3        x=4
      y=0 .          n_end(sp)  .          .          .
      y=1 w_end      cross      e_straight tee        curve_sw
      y=2 .          s_straight .          wall_end   s_end(ex)
      y=3 .          iso_street .          bld        .

      Paredes sólidas (`cutaway-wall-trim`):
      - Entre s_straight (1,2) e iso_street (1,3) -> iso_street fica isolada (mask 0) e s_straight vira fim de rua apontando N (mask N)
      - Entre tee (3,1) e wall_end (3,2) -> bloqueada? Não! Vamos colocar a parede entre wall_end (3,2) e s_end (4,2)
        para garantir que:
        - tee (3,1) conecta W(e_straight), E(curve_sw), S(wall_end) => mask E|S|W => tee rot 0
        - wall_end (3,2) conecta apenas N(tee), pois E(s_end) está bloqueado por parede => mask N => to_dirt rot 0
        - curve_sw (4,1) conecta W(tee), S(s_end) => mask S|W => curve rot 90
        - s_end (4,2, exit) conecta apenas N(curve_sw), pois W(wall_end) está bloqueado por parede => mask N => to_dirt rot 0
        - cross (1,1) conecta N,E,S,W => mask 15 => cross rot 0
        - e_straight (2,1) conecta W,E => mask E|W => straight/moss rot 90
        - n_end (1,0, spawn) conecta S => mask S => to_dirt rot 180
        - w_end (0,1) conecta E => mask E => to_dirt rot 90
        - bld (3,3, building) ignorada pelo solver de estradas
    */
    const nEnd = makeZone('n_end', 1, 0, 'spawn')
    const wEnd = makeZone('w_end', 0, 1, 'street')
    const cross = makeZone('cross', 1, 1, 'street')
    const eStraight = makeZone('e_straight', 2, 1, 'street')
    const tee = makeZone('tee', 3, 1, 'street')
    const curveSw = makeZone('curve_sw', 4, 1, 'street')
    const sStraight = makeZone('s_straight', 1, 2, 'street')
    const wallEnd = makeZone('wall_end', 3, 2, 'street')
    const sEnd = makeZone('s_end', 4, 2, 'exit')
    const isoStreet = makeZone('iso_street', 1, 3, 'street')
    const building = makeZone('bld', 3, 3, 'building')

    const plan: BoardFloorPlan = {
      missionId: 'synthetic-roads',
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
      transitions: [
        makeWallTransition(sStraight, isoStreet),
        makeWallTransition(wallEnd, sEnd),
      ],
      decals: [],
      doorExclusions: [],
    }

    const placementsA = computeRoadAutoTiles(plan)
    const placementsB = computeRoadAutoTiles(plan)
    assert.deepEqual(placementsA, placementsB)

    // Exclui apenas a zona building (10 zonas externas elegíveis)
    assert.equal(placementsA.length, 10)
    const byId = new Map(placementsA.map(p => [p.zoneId, p]))
    assert.equal(byId.has('bld'), false)

    // 1. Cruzamento (4 vizinhos)
    assert.equal(byId.get('cross')?.mask, MASK_NORTH | MASK_EAST | MASK_SOUTH | MASK_WEST)
    assert.equal(byId.get('cross')?.variantId, 'road_cobble_cross')
    assert.equal(byId.get('cross')?.rotationDeg, 0)

    // 2. Reta E|W
    assert.equal(byId.get('e_straight')?.mask, MASK_EAST | MASK_WEST)
    assert.ok(
      byId.get('e_straight')?.variantId === 'road_cobble_straight' ||
        byId.get('e_straight')?.variantId === 'road_cobble_moss_alley',
    )
    assert.equal(byId.get('e_straight')?.rotationDeg, 90)

    // 3. Junção em T (E|S|W -> 0)
    assert.equal(byId.get('tee')?.mask, MASK_EAST | MASK_SOUTH | MASK_WEST)
    assert.equal(byId.get('tee')?.variantId, 'road_cobble_tee')
    assert.equal(byId.get('tee')?.rotationDeg, 0)

    // 4. Curva S|W -> 90
    assert.equal(byId.get('curve_sw')?.mask, MASK_SOUTH | MASK_WEST)
    assert.equal(byId.get('curve_sw')?.variantId, 'road_cobble_curve')
    assert.equal(byId.get('curve_sw')?.rotationDeg, 90)

    // 5. Finais de rua (incluindo spawn, exit e bloqueios por parede)
    assert.equal(byId.get('n_end')?.mask, MASK_SOUTH)
    assert.equal(byId.get('n_end')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('n_end')?.rotationDeg, 180)

    assert.equal(byId.get('w_end')?.mask, MASK_EAST)
    assert.equal(byId.get('w_end')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('w_end')?.rotationDeg, 90)

    assert.equal(byId.get('s_straight')?.mask, MASK_NORTH)
    assert.equal(byId.get('s_straight')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('s_straight')?.rotationDeg, 0)

    assert.equal(byId.get('wall_end')?.mask, MASK_NORTH)
    assert.equal(byId.get('wall_end')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('wall_end')?.rotationDeg, 0)

    assert.equal(byId.get('s_end')?.mask, MASK_NORTH)
    assert.equal(byId.get('s_end')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('s_end')?.rotationDeg, 0)

    // 6. Zona de rua isolada pela parede (mask 0 -> cross rot 0)
    assert.equal(byId.get('iso_street')?.mask, 0)
    assert.equal(byId.get('iso_street')?.variantId, 'road_cobble_cross')
    assert.equal(byId.get('iso_street')?.rotationDeg, 0)

    // 7. Contrato das URLs PBR
    for (const p of placementsA) {
      assert.equal(p.albedoUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_albedo.webp`)
      assert.equal(p.normalUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_normal.webp`)
      assert.equal(p.roughnessUrl, `${ROAD_TEXTURE_BASE_URL}/${p.variantId}_roughness.webp`)
    }
  })
})

describe('Road Auto-Tiling — Regressão nas Missões Oficiais', () => {
  it('calcula auto-tiling determinístico e válido para todas as 11 missões do SCENARIO_CATALOG', () => {
    const validIds = new Set<string>(ROAD_VARIANT_IDS)
    const eligibleCategories = new Set<FloorCategory>(['street', 'spawn', 'exit'])

    for (const scenario of SCENARIO_CATALOG) {
      const assembled = assembleBoardGraph(TILE_DEFINITIONS, scenario.board.placements)
      const plan = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      })

      const expectedCount = plan.zones.filter(z => eligibleCategories.has(z.category)).length
      const placementsA = computeRoadAutoTiles(plan)
      const placementsB = computeRoadAutoTiles(plan)

      assert.equal(placementsA.length, expectedCount)
      assert.deepEqual(placementsA, placementsB)

      for (const p of placementsA) {
        assert.ok(p.mask >= 0 && p.mask <= 15)
        assert.ok(validIds.has(p.variantId))
        assert.ok([0, 90, 180, 270].includes(p.rotationDeg))
        assert.equal(p.albedoUrl, `/textures/floor/roads/${p.variantId}_albedo.webp`)
        assert.equal(p.normalUrl, `/textures/floor/roads/${p.variantId}_normal.webp`)
        assert.equal(p.roughnessUrl, `/textures/floor/roads/${p.variantId}_roughness.webp`)
      }
    }
  })
})
