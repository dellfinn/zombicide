import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  BoardFloorPlan,
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorCategory,
  ZoneFloorSpec,
} from '../contractTypes'

const coords: typeof import('../../coordinates') = await import(
  new URL('../../coordinates.ts', import.meta.url).href
)
const contracts: typeof import('../contractTypes') = await import(
  new URL('../contractTypes.ts', import.meta.url).href
)
const layout: typeof import('../layoutMath') = await import(
  new URL('../layoutMath.ts', import.meta.url).href
)
const roadMath: typeof import('../roadOverlayMath') = await import(
  new URL('../roadOverlayMath.ts', import.meta.url).href
)

function makeZone(
  globalX: number,
  globalY: number,
  category: FloorCategory = 'street',
  variantId = 'street_cobble_dry',
): ZoneFloorSpec {
  return {
    zoneId: `t0:z_${globalX}_${globalY}`,
    tileInstanceId: 't0',
    globalX,
    globalY,
    category,
    roomGroupId: category === 'building' ? 'room-1' : null,
    materialFamily: category === 'building' ? 'wood-planks' : 'cobblestone',
    variantId,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    surfaceY: 0,
  }
}

function makePlan(
  zones: readonly ZoneFloorSpec[],
  transitions: readonly EdgeTransitionSpec[] = [],
  seed = 42,
): BoardFloorPlan {
  return {
    missionId: 'test-mission',
    seed,
    zones,
    transitions,
    decals: [],
    doorExclusions: [],
  }
}

function makeTransition(params: {
  readonly edgeKey: string
  readonly kind: EdgeTransitionKind
  readonly fromZoneId: string
  readonly toZoneId: string | null
  readonly axis: EdgeAxis
  readonly midpointGlobalX: number
  readonly midpointGlobalY: number
  readonly direction?: EdgeCardinalDirection
}): EdgeTransitionSpec {
  return {
    edgeKey: params.edgeKey,
    kind: params.kind,
    fromZoneId: params.fromZoneId,
    toZoneId: params.toZoneId,
    axis: params.axis,
    midpointGlobalX: params.midpointGlobalX,
    midpointGlobalY: params.midpointGlobalY,
    direction: params.direction ?? (params.axis === 'horizontal' ? 'south' : 'east'),
    hasStep: false,
    maxElevationY: 0.014,
  }
}

/**
 * Rotaciona um conjunto de direções cardeais base pelo ângulo `rotationZ` aplicado a um
 * `PlaneGeometry` em Three.js com `rotation={[-Math.PI / 2, 0, rotationZ]}`.
 * +π/2 gira 90° anti-horário (N→W→S→E); -π/2 gira 90° horário (N→E→S→W).
 */
function rotateMaskByPlaneRotationZ(baseMask: number, rotationZ: number): number {
  const N = roadMath.ROAD_MASK_NORTH
  const E = roadMath.ROAD_MASK_EAST
  const S = roadMath.ROAD_MASK_SOUTH
  const W = roadMath.ROAD_MASK_WEST

  // Normaliza para quantidade de passos de 90° anti-horário em [0, 3]
  const quarterCCW = ((Math.round(rotationZ / (Math.PI / 2)) % 4) + 4) % 4

  const stepCCW = (m: number): number => {
    let out = 0
    if (m & N) out |= W
    if (m & W) out |= S
    if (m & S) out |= E
    if (m & E) out |= N
    return out
  }

  let result = baseMask & 0b1111
  for (let i = 0; i < quarterCCW; i++) {
    result = stepCCW(result)
  }
  return result
}

describe('Road Network Layer — Contrato Vertical e URLs PBR', () => {
  it('define ROAD_NETWORK_Y === 0.0015 estritamente entre FLOOR_SURFACE_Y (0) e FLOOR_DECAL_Y (0.004)', () => {
    assert.equal(roadMath.ROAD_NETWORK_Y, 0.0015)
    assert.ok(roadMath.ROAD_NETWORK_Y > contracts.FLOOR_SURFACE_Y)
    assert.ok(roadMath.ROAD_NETWORK_Y < contracts.FLOOR_DECAL_Y)
    assert.ok(roadMath.ROAD_NETWORK_Y < coords.NAVIGATION_OVERLAY_MIN_Y)
  })

  it('exporta os 6 ROAD_VARIANT_IDS reservados e gera URLs válidas sob /textures/floor/roads/road_', () => {
    assert.equal(roadMath.ROAD_TEXTURE_BASE_URL, '/textures/floor/roads')
    assert.deepEqual(roadMath.ROAD_VARIANT_IDS, [
      'road_cobble_straight',
      'road_cobble_curve',
      'road_cobble_tee',
      'road_cobble_cross',
      'road_cobble_to_dirt',
      'road_cobble_moss_alley',
    ])

    for (const variantId of roadMath.ROAD_VARIANT_IDS) {
      const urls = roadMath.getRoadVariantPbrUrls(variantId)
      assert.equal(urls.albedo, `/textures/floor/roads/${variantId}_albedo.webp`)
      assert.equal(urls.normal, `/textures/floor/roads/${variantId}_normal.webp`)
      assert.equal(urls.roughness, `/textures/floor/roads/${variantId}_roughness.webp`)
      assert.ok(urls.albedo.startsWith('/textures/floor/roads/road_'))
      assert.ok(urls.normal.startsWith('/textures/floor/roads/road_'))
      assert.ok(urls.roughness.startsWith('/textures/floor/roads/road_'))
    }
  })
})

describe('Road Network Layer — Alinhamento XZ e Filtragem de Categorias', () => {
  it('alinha posição XZ exatamente com globalZoneCoordToWorldXZ e ignora zonas internas (building, corridor, vault)', () => {
    const metrics = coords.computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ])
    const gridSize = 3
    const expectedCellSize = metrics.tileSize / gridSize

    const plan = makePlan([
      makeZone(0, 0, 'street'),
      makeZone(1, 0, 'spawn'),
      makeZone(2, 0, 'exit'),
      makeZone(0, 1, 'building', 'building_wood_dark'),
      makeZone(1, 1, 'corridor', 'corridor_worn_brick'),
      makeZone(2, 1, 'vault', 'vault_carved_slate'),
    ])

    const placements = roadMath.computeRoadNetworkPlacements(plan, metrics, gridSize, 42)
    assert.equal(placements.length, 3)

    const ids = placements.map(p => p.zoneId)
    assert.deepEqual(ids, ['t0:z_0_0', 't0:z_1_0', 't0:z_2_0'])

    for (const p of placements) {
      const [expectedX, expectedZ] = layout.globalZoneCoordToWorldXZ(
        p.globalX,
        p.globalY,
        metrics,
        gridSize,
      )
      assert.ok(Math.abs(p.position[0] - expectedX) < 1e-12)
      assert.equal(p.position[1], roadMath.ROAD_NETWORK_Y)
      assert.ok(Math.abs(p.position[2] - expectedZ) < 1e-12)
      assert.ok(Math.abs(p.width - expectedCellSize) < 1e-12)
      assert.ok(Math.abs(p.depth - expectedCellSize) < 1e-12)
      assert.ok(p.textures.albedo.startsWith('/textures/floor/roads/road_'))
      assert.ok(p.textures.normal.startsWith('/textures/floor/roads/road_'))
      assert.ok(p.textures.roughness.startsWith('/textures/floor/roads/road_'))
    }
  })

  it('é 100% determinístico para o mesmo plano e seed', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])
    const plan = makePlan([
      makeZone(0, 0, 'street'),
      makeZone(1, 0, 'street'),
      makeZone(2, 0, 'street'),
      makeZone(1, 1, 'street'),
      makeZone(1, 2, 'spawn'),
    ])

    const a = roadMath.computeRoadNetworkPlacements(plan, metrics, 3, 99)
    const b = roadMath.computeRoadNetworkPlacements(plan, metrics, 3, 99)
    assert.deepEqual(a, b)
  })
})

describe('Road Network Layer — Rotações Ortogonais e Máscara N/E/S/W', () => {
  it('resolve corretamente todas as 16 combinações de adjacência (reta, curva, T, cruzamento, fim de rua e isolada)', () => {
    const N = roadMath.ROAD_MASK_NORTH
    const E = roadMath.ROAD_MASK_EAST
    const S = roadMath.ROAD_MASK_SOUTH
    const W = roadMath.ROAD_MASK_WEST

    const baseMaskByVariant: Record<string, number> = {
      road_cobble_straight: N | S,
      road_cobble_moss_alley: N | S,
      road_cobble_curve: E | S,
      road_cobble_tee: E | S | W,
      road_cobble_cross: N | E | S | W,
      road_cobble_to_dirt: N,
    }

    // Testa todas as 15 máscaras não vazias verificando correspondência exata de conexões após rotação
    for (let mask = 1; mask <= 15; mask++) {
      const { variantId, rotationY } = roadMath.resolveRoadVariantAndRotation(
        mask,
        `zone-${mask}`,
        7,
      )

      // Rotação deve ser múltiplo exato de π/2
      const quarterTurns = rotationY / (Math.PI / 2)
      assert.ok(
        Math.abs(quarterTurns - Math.round(quarterTurns)) < 1e-12,
        `mask=${mask}: rotationY=${rotationY} não é ortogonal`,
      )

      const baseMask = baseMaskByVariant[variantId]
      const rotatedMask = rotateMaskByPlaneRotationZ(baseMask, rotationY)
      assert.equal(
        rotatedMask,
        mask,
        `mask=${mask} (${variantId}, rot=${rotationY}): esperado ${mask}, obtido ${rotatedMask}`,
      )
    }

    // Verificações explícitas dos casos canônicos
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | E | S | W, 'z', 0), {
      variantId: 'road_cobble_cross',
      rotationY: 0,
    })

    // Curvas: base (E | S) em 0
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(E | S, 'z', 0), {
      variantId: 'road_cobble_curve',
      rotationY: 0,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | E, 'z', 0), {
      variantId: 'road_cobble_curve',
      rotationY: Math.PI / 2,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | W, 'z', 0), {
      variantId: 'road_cobble_curve',
      rotationY: Math.PI,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(S | W, 'z', 0), {
      variantId: 'road_cobble_curve',
      rotationY: -Math.PI / 2,
    })

    // Junções em T: base (E | S | W) em 0
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(E | S | W, 'z', 0), {
      variantId: 'road_cobble_tee',
      rotationY: 0,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | S | W, 'z', 0), {
      variantId: 'road_cobble_tee',
      rotationY: -Math.PI / 2,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | E | W, 'z', 0), {
      variantId: 'road_cobble_tee',
      rotationY: Math.PI,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N | E | S, 'z', 0), {
      variantId: 'road_cobble_tee',
      rotationY: Math.PI / 2,
    })

    // Fim de rua: base N pedra -> S terra
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(N, 'z', 0), {
      variantId: 'road_cobble_to_dirt',
      rotationY: 0,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(E, 'z', 0), {
      variantId: 'road_cobble_to_dirt',
      rotationY: -Math.PI / 2,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(S, 'z', 0), {
      variantId: 'road_cobble_to_dirt',
      rotationY: Math.PI,
    })
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(W, 'z', 0), {
      variantId: 'road_cobble_to_dirt',
      rotationY: Math.PI / 2,
    })

    // Reta com street_cobble_moss seleciona road_cobble_moss_alley
    assert.deepEqual(
      roadMath.resolveRoadVariantAndRotation(N | S, 'z', 0, 'street_cobble_moss'),
      { variantId: 'road_cobble_moss_alley', rotationY: 0 },
    )
    assert.deepEqual(
      roadMath.resolveRoadVariantAndRotation(E | W, 'z', 0, 'street_cobble_moss'),
      { variantId: 'road_cobble_moss_alley', rotationY: Math.PI / 2 },
    )

    // Isolada (máscara 0)
    assert.deepEqual(roadMath.resolveRoadVariantAndRotation(0, 'z', 0), {
      variantId: 'road_cobble_cross',
      rotationY: 0,
    })
  })

  it('respeita paredes cutaway-wall-trim entre ruas adjacentes (bloqueia conexão na máscara)', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])

    // Três ruas em linha horizontal: (0,0) - (1,0) |parede| (2,0)
    const z0 = makeZone(0, 0, 'street')
    const z1 = makeZone(1, 0, 'street')
    const z2 = makeZone(2, 0, 'street')

    const wallBetween1And2 = makeTransition({
      edgeKey: 'wall:1_0|2_0',
      kind: 'cutaway-wall-trim',
      fromZoneId: z1.zoneId,
      toZoneId: z2.zoneId,
      axis: 'vertical',
      midpointGlobalX: 1.5,
      midpointGlobalY: 0,
      direction: 'east',
    })

    const plan = makePlan([z0, z1, z2], [wallBetween1And2])
    const placements = roadMath.computeRoadNetworkPlacements(plan, metrics, 3, 0)
    const byId = new Map(placements.map(p => [p.zoneId, p]))

    // z0 conecta apenas com E (z1) -> dead-end apontando para E (-π/2)
    assert.equal(byId.get(z0.zoneId)?.adjacencyMask, roadMath.ROAD_MASK_EAST)
    assert.equal(byId.get(z0.zoneId)?.variantId, 'road_cobble_to_dirt')
    assert.ok(Math.abs((byId.get(z0.zoneId)?.rotationY ?? 99) - -Math.PI / 2) < 1e-12)

    // z1 conecta apenas com W (z0), bloqueado em E pela parede -> dead-end apontando para W (+π/2)
    assert.equal(byId.get(z1.zoneId)?.adjacencyMask, roadMath.ROAD_MASK_WEST)
    assert.equal(byId.get(z1.zoneId)?.variantId, 'road_cobble_to_dirt')
    assert.ok(Math.abs((byId.get(z1.zoneId)?.rotationY ?? 99) - Math.PI / 2) < 1e-12)

    // z2 fica isolada (máscara 0)
    assert.equal(byId.get(z2.zoneId)?.adjacencyMask, 0)
    assert.equal(byId.get(z2.zoneId)?.variantId, 'road_cobble_cross')
  })

  it('monta um cruzamento 3×3 em cruz com centro cross e 4 pontas dead-end orientadas corretamente', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])

    const plan = makePlan([
      makeZone(1, 0, 'street'), // Norte
      makeZone(0, 1, 'street'), // Oeste
      makeZone(1, 1, 'street'), // Centro
      makeZone(2, 1, 'street'), // Leste
      makeZone(1, 2, 'exit'),   // Sul
      makeZone(0, 0, 'building', 'building_wood_dark'),
      makeZone(2, 0, 'building', 'building_wood_dark'),
      makeZone(0, 2, 'corridor', 'corridor_worn_brick'),
      makeZone(2, 2, 'vault', 'vault_carved_slate'),
    ])

    const placements = roadMath.computeRoadNetworkPlacements(plan, metrics, 3, 123)
    assert.equal(placements.length, 5)
    const byId = new Map(placements.map(p => [p.zoneId, p]))

    // Centro (1,1): 4 vizinhos -> cross
    assert.equal(byId.get('t0:z_1_1')?.variantId, 'road_cobble_cross')
    assert.equal(byId.get('t0:z_1_1')?.rotationY, 0)

    // Norte (1,0): conectado ao Sul -> dead-end rotacionado π
    assert.equal(byId.get('t0:z_1_0')?.variantId, 'road_cobble_to_dirt')
    assert.ok(Math.abs((byId.get('t0:z_1_0')?.rotationY ?? 0) - Math.PI) < 1e-12)

    // Sul (1,2): conectado ao Norte -> dead-end rotacionado 0
    assert.equal(byId.get('t0:z_1_2')?.variantId, 'road_cobble_to_dirt')
    assert.equal(byId.get('t0:z_1_2')?.rotationY, 0)

    // Oeste (0,1): conectado ao Leste -> dead-end rotacionado -π/2
    assert.equal(byId.get('t0:z_0_1')?.variantId, 'road_cobble_to_dirt')
    assert.ok(Math.abs((byId.get('t0:z_0_1')?.rotationY ?? 0) - -Math.PI / 2) < 1e-12)

    // Leste (2,1): conectado ao Oeste -> dead-end rotacionado +π/2
    assert.equal(byId.get('t0:z_2_1')?.variantId, 'road_cobble_to_dirt')
    assert.ok(Math.abs((byId.get('t0:z_2_1')?.rotationY ?? 0) - Math.PI / 2) < 1e-12)
  })
})
