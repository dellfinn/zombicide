import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  CardinalDirection,
  DisposableTexture,
  EdgeTransitionKind,
  EdgeTransitionSpec,
  FloorDecalPlacement,
  FloorTextureManifest,
  ModularTextureStateEvent,
  QuarterTurn,
} from '../contractTypes'
import type { DisposableMaterial, FallbackMaterialStyle } from '../pbrMaterialPool'

const coords: typeof import('../../coordinates') = await import(
  new URL('../../coordinates.ts', import.meta.url).href
)
const contracts: typeof import('../contractTypes') = await import(
  new URL('../contractTypes.ts', import.meta.url).href
)
const layout: typeof import('../layoutMath') = await import(
  new URL('../layoutMath.ts', import.meta.url).href
)
const poolMod: typeof import('../pbrMaterialPool') = await import(
  new URL('../pbrMaterialPool.ts', import.meta.url).href
)

interface FakeTexture extends DisposableTexture {
  readonly url: string
  readonly channel: string
  disposed: boolean
  disposeCalls: number
}

interface FakeMaterial extends DisposableMaterial {
  readonly kind: 'variant' | 'decal'
  readonly style?: FallbackMaterialStyle
  albedo: FakeTexture | null
  normal: FakeTexture | null
  roughness: FakeTexture | null
  decalMap: FakeTexture | null
  opacity: number
  disposed: boolean
  disposeCalls: number
}

function createFakeTexture(url: string, channel: string): FakeTexture {
  return {
    url,
    channel,
    disposed: false,
    disposeCalls: 0,
    dispose() {
      this.disposed = true
      this.disposeCalls += 1
    },
  }
}

function createFakeMaterialFactory() {
  const createdMaterials: FakeMaterial[] = []

  const factory = {
    createVariantMaterial(style: FallbackMaterialStyle): FakeMaterial {
      const mat: FakeMaterial = {
        kind: 'variant',
        style,
        albedo: null,
        normal: null,
        roughness: null,
        decalMap: null,
        opacity: 1,
        disposed: false,
        disposeCalls: 0,
        dispose() {
          this.disposed = true
          this.disposeCalls += 1
        },
      }
      createdMaterials.push(mat)
      return mat
    },
    createDecalMaterial(defaultOpacity: number): FakeMaterial {
      const mat: FakeMaterial = {
        kind: 'decal',
        albedo: null,
        normal: null,
        roughness: null,
        decalMap: null,
        opacity: defaultOpacity,
        disposed: false,
        disposeCalls: 0,
        dispose() {
          this.disposed = true
          this.disposeCalls += 1
        },
      }
      createdMaterials.push(mat)
      return mat
    },
    applyVariantTexture(
      material: FakeMaterial,
      channel: 'albedo' | 'normal' | 'roughness',
      texture: FakeTexture,
    ) {
      material[channel] = texture
    },
    applyDecalTexture(material: FakeMaterial, texture: FakeTexture, opacity: number) {
      material.decalMap = texture
      material.opacity = opacity
    },
  }

  return { factory, createdMaterials }
}

function flushMicrotasks(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function createTestManifest(): FloorTextureManifest {
  return {
    version: 1,
    resolution: 1024,
    decalResolution: 512,
    texelScaleMeters: 2.5,
    variants: [
      {
        id: 'street_cobble_dry',
        category: 'street',
        materialFamily: 'cobblestone',
        weight: 1,
        allowMirror: true,
        albedo: '/textures/floor/street_cobble_dry_albedo.webp',
        normal: '/textures/floor/street_cobble_dry_normal.webp',
        roughness: '/textures/floor/street_cobble_dry_roughness.webp',
      },
      {
        id: 'building_wood_dark',
        category: 'building',
        materialFamily: 'wood-planks',
        weight: 1,
        allowMirror: true,
        albedo: '/textures/floor/building_wood_dark_albedo.webp',
        normal: '/textures/floor/building_wood_dark_normal.webp',
        roughness: '/textures/floor/building_wood_dark_roughness.webp',
      },
    ],
    decals: [
      {
        id: 'decal_puddle',
        allowedCategories: ['street', 'corridor'],
        albedo: '/textures/floor/decals/decal_puddle.webp',
        minScale: 0.25,
        maxScale: 0.55,
        opacity: 0.65,
      },
    ],
  }
}

describe('Modular Floor Renderer — computeZoneWorldTransform', () => {
  it('posiciona todas as zonas em Y = 0 com largura/profundidade tileSize/gridSize nas grades 1×2, 2×2 e 2×3', () => {
    const grids: readonly { readonly name: string; readonly cols: number; readonly rows: number }[] = [
      { name: '1×2', cols: 1, rows: 2 },
      { name: '2×2', cols: 2, rows: 2 },
      { name: '2×3', cols: 2, rows: 3 },
    ]
    const gridSize = 3

    for (const g of grids) {
      const tiles = Array.from({ length: g.cols * g.rows }, (_, idx) => ({
        coord: { col: idx % g.cols, row: Math.floor(idx / g.cols) },
      }))
      const metrics = coords.computeBoardGridMetrics(tiles)
      const expectedCell = metrics.tileSize / gridSize

      let sumX = 0
      let sumZ = 0
      let count = 0

      for (let globalY = 0; globalY < g.rows * gridSize; globalY++) {
        for (let globalX = 0; globalX < g.cols * gridSize; globalX++) {
          const zt = layout.computeZoneWorldTransform(
            { zoneId: `z_${globalX}_${globalY}`, globalX, globalY },
            metrics,
            gridSize,
          )

          assert.equal(zt.center[1], 0, `${g.name} Y === 0`)
          assert.ok(Math.abs(zt.width - expectedCell) < 1e-12)
          assert.ok(Math.abs(zt.depth - expectedCell) < 1e-12)
          assert.ok(zt.center[0] > metrics.minX && zt.center[0] < metrics.maxX)
          assert.ok(zt.center[2] > metrics.minZ && zt.center[2] < metrics.maxZ)

          sumX += zt.center[0]
          sumZ += zt.center[2]
          count += 1
        }
      }

      // Centro geométrico de todas as zonas deve coincidir com (0, 0, 0)
      assert.ok(Math.abs(sumX / count) < 1e-9, `${g.name} média X === 0`)
      assert.ok(Math.abs(sumZ / count) < 1e-9, `${g.name} média Z === 0`)
    }
  })

  it('coincide exatamente com localZoneToWorldBounds para peças sem rotação', () => {
    const tiles = [
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
      { coord: { col: 0, row: 1 } },
      { coord: { col: 1, row: 1 } },
    ]
    const metrics = coords.computeBoardGridMetrics(tiles)
    const gridSize = 3

    const ref = coords.localZoneToWorldBounds({
      zoneId: 't1:z_2_1',
      tileId: 't1',
      tileCoord: { col: 1, row: 0 },
      localX: 2,
      localY: 1,
      gridSize,
      rotation: 0,
      metrics,
    })

    const computed = layout.computeZoneWorldTransform(
      { zoneId: 't1:z_2_1', globalX: 1 * gridSize + 2, globalY: 0 * gridSize + 1 },
      metrics,
      gridSize,
    )

    assert.ok(Math.abs(computed.center[0] - ref.center[0]) < 1e-12)
    assert.equal(computed.center[1], ref.center[1])
    assert.ok(Math.abs(computed.center[2] - ref.center[2]) < 1e-12)
    assert.ok(Math.abs(computed.width - ref.width) < 1e-12)
    assert.ok(Math.abs(computed.depth - ref.depth) < 1e-12)
  })
})

describe('Modular Floor Renderer — computeZoneUvTransform (Simetria D4)', () => {
  it('cobre todas as 4 rotações × espelhamentos sem distorção e preserva o domínio unitário [0, 1]²', () => {
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270]
    const flags: readonly boolean[] = [false, true]
    const corners: readonly (readonly [number, number])[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]

    for (const rot of rotations) {
      for (const flipX of flags) {
        for (const flipY of flags) {
          const uv = layout.computeZoneUvTransform(rot, flipX, flipY)

          assert.equal(Math.abs(uv.repeatX), 1)
          assert.equal(Math.abs(uv.repeatY), 1)
          assert.equal(uv.repeatX, flipX ? -1 : 1)
          assert.equal(uv.repeatY, flipY ? -1 : 1)
          assert.equal(uv.offsetX, flipX ? 1 : 0)
          assert.equal(uv.offsetY, flipY ? 1 : 0)

          const expectedRad = rot === 0 ? 0 : -(rot * Math.PI) / 180
          assert.ok(Math.abs(uv.rotationRad - expectedRad) < 1e-12)

          // Todos os 4 cantos devem continuar mapeando bijetivamente em {0, 1}²
          const mapped = new Set<string>()
          for (const [u, v] of corners) {
            const [tu, tv] = layout.applyZoneUvTransformToPoint(u, v, uv)
            assert.ok(
              Math.abs(tu) < 1e-9 || Math.abs(tu - 1) < 1e-9,
              `tu=${tu} fora de {0, 1} para rot=${rot}, flipX=${flipX}, flipY=${flipY}`,
            )
            assert.ok(
              Math.abs(tv) < 1e-9 || Math.abs(tv - 1) < 1e-9,
              `tv=${tv} fora de {0, 1} para rot=${rot}, flipX=${flipX}, flipY=${flipY}`,
            )
            mapped.add(`${Math.round(tu)},${Math.round(tv)}`)
          }
          assert.equal(mapped.size, 4, 'Transformação D4 deve ser bijetiva nos 4 cantos')
        }
      }
    }
  })
})

describe('Modular Floor Renderer — computeEdgeTransitionTransform', () => {
  it('garante alinhamento ortogonal e topY <= 0.016 < NAVIGATION_OVERLAY_MIN_Y em todos os tipos', () => {
    const tiles = [
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ]
    const metrics = coords.computeBoardGridMetrics(tiles)
    const gridSize = 3

    const kinds: readonly EdgeTransitionKind[] = [
      'seamless-blend',
      'cutaway-wall-trim',
      'door-threshold-step',
      'interior-arch',
      'interior-door-threshold',
      'interior-wall-trim',
      'stairs-module',
      'outer-bevel-border',
    ]

    const directions: readonly CardinalDirection[] = ['north', 'east', 'south', 'west']

    for (const kind of kinds) {
      for (const direction of directions) {
        const axis = direction === 'north' || direction === 'south' ? 'horizontal' : 'vertical'
        const spec: EdgeTransitionSpec = {
          edgeKey: `e:${kind}:${direction}`,
          kind,
          fromZoneId: 't0:z_0_0',
          toZoneId: kind === 'outer-bevel-border' ? null : 't0:z_1_0',
          axis,
          midpointGlobalX: axis === 'vertical' ? 0.5 : 0,
          midpointGlobalY: axis === 'horizontal' ? 0.5 : 0,
          direction,
          hasStep: kind === 'door-threshold-step' || kind === 'stairs-module',
          // Mesmo que o plano peça um valor acima do teto, layoutMath deve limitar a <= 0.016
          maxElevationY: 0.05,
        }

        const tr = layout.computeEdgeTransitionTransform(spec, metrics, gridSize)

        assert.equal(tr.position[1], 0)
        assert.ok(
          tr.topY <= contracts.FLOOR_TRANSITION_MAX_Y,
          `${kind} topY (${tr.topY}) deve ser <= ${contracts.FLOOR_TRANSITION_MAX_Y}`,
        )
        assert.ok(
          tr.topY < coords.NAVIGATION_OVERLAY_MIN_Y,
          `${kind} topY (${tr.topY}) deve ser estritamente < NAVIGATION_OVERLAY_MIN_Y (${coords.NAVIGATION_OVERLAY_MIN_Y})`,
        )

        // Rotação deve ser múltiplo exato de π/2 (alinhamento ortogonal)
        const quarterTurns = tr.rotationY / (Math.PI / 2)
        assert.ok(
          Math.abs(quarterTurns - Math.round(quarterTurns)) < 1e-12,
          `${kind}/${direction} rotationY (${tr.rotationY}) não é ortogonal`,
        )

        // Comprimento deve corresponder exatamente ao vão de uma zona
        assert.ok(Math.abs(tr.length - metrics.tileSize / gridSize) < 1e-12)

        if (kind === 'seamless-blend') {
          assert.equal(tr.height, 0)
          assert.equal(tr.topY, 0)
        } else if (kind === 'door-threshold-step') {
          assert.ok(Math.abs(tr.height - 0.014) < 1e-12)
        } else if (kind === 'interior-door-threshold') {
          assert.ok(Math.abs(tr.height - 0.007) < 1e-12)
        }
      }
    }
  })

  it('posiciona aresta vertical entre zonas (0,0) e (1,0) exatamente na fronteira compartilhada', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])
    const gridSize = 3

    const z0 = layout.computeZoneWorldTransform({ zoneId: 'z0', globalX: 0, globalY: 0 }, metrics, gridSize)
    const z1 = layout.computeZoneWorldTransform({ zoneId: 'z1', globalX: 1, globalY: 0 }, metrics, gridSize)

    const edge = layout.computeEdgeTransitionTransform(
      {
        edgeKey: 'z0|z1',
        kind: 'door-threshold-step',
        fromZoneId: 'z0',
        toZoneId: 'z1',
        axis: 'vertical',
        midpointGlobalX: 0.5,
        midpointGlobalY: 0,
        direction: 'east',
        doorId: 'd1',
        hasStep: true,
        maxElevationY: 0.016,
      },
      metrics,
      gridSize,
    )

    const expectedX = (z0.center[0] + z1.center[0]) / 2
    assert.ok(Math.abs(edge.position[0] - expectedX) < 1e-12)
    assert.ok(Math.abs(edge.position[2] - z0.center[2]) < 1e-12)
    assert.ok(Math.abs(edge.rotationY - Math.PI / 2) < 1e-12)
  })
})

describe('Modular Floor Renderer — computeDecalWorldTransform', () => {
  it('fixa estritamente y === 0.004 e converte offsetU/offsetV e scale para espaço mundial', () => {
    const decal: FloorDecalPlacement = {
      id: 'dec-1',
      decalId: 'decal_puddle',
      zoneId: 't0:z_0_0',
      offsetU: 0.25,
      offsetV: -0.2,
      scale: 0.4,
      rotationRad: Math.PI / 4,
      opacity: 0.65,
      elevationY: 0.004,
    }

    const zoneSize = 5 / 3
    const zoneCenter = [-2, 0, 1] as const
    const tr = layout.computeDecalWorldTransform(decal, zoneCenter, zoneSize)

    assert.equal(tr.position[1], 0.004)
    assert.equal(tr.position[1], contracts.FLOOR_DECAL_Y)
    assert.ok(tr.position[1] < coords.NAVIGATION_OVERLAY_MIN_Y)
    assert.ok(Math.abs(tr.position[0] - (zoneCenter[0] + 0.25 * zoneSize)) < 1e-12)
    assert.ok(Math.abs(tr.position[2] - (zoneCenter[2] - 0.2 * zoneSize)) < 1e-12)
    assert.ok(Math.abs(tr.scale - 0.4 * zoneSize) < 1e-12)
    assert.ok(Math.abs(tr.rotationY - Math.PI / 4) < 1e-12)
    assert.equal(tr.opacity, 0.65)
  })
})

describe('Modular Floor Renderer — Ciclo de Vida e disposeAll() do Pool PBR', () => {
  it('carrega sob demanda com fallback imediato, chama invalidate() e libera todas as texturas e materiais em disposeAll()', async () => {
    const createdTextures: FakeTexture[] = []
    const stateEvents: ModularTextureStateEvent[] = []
    let invalidateCalls = 0
    const { factory, createdMaterials } = createFakeMaterialFactory()

    const pool = poolMod.createPbrResourcePool<FakeTexture, FakeMaterial>({
      manifest: createTestManifest(),
      loadTexture: async (url, channel) => {
        const tex = createFakeTexture(url, channel)
        createdTextures.push(tex)
        return tex
      },
      materialFactory: factory,
      onInvalidate: () => {
        invalidateCalls += 1
      },
      onStateChange: event => {
        stateEvents.push(event)
      },
    })

    // 1ª aquisição cria material de fallback imediato e inicia carregamento PBR (3 canais)
    const matA = pool.getVariantMaterial('street_cobble_dry', 'street', 'cobblestone')
    const matASecond = pool.getVariantMaterial('street_cobble_dry', 'street', 'cobblestone')
    assert.equal(matA, matASecond, 'Deve reutilizar o mesmo material em cache por variantId')
    assert.ok(matA.style !== undefined)

    // Decalque sob demanda
    const decalMat = pool.getDecalMaterial('decal_puddle', 0.65)

    // Variante ausente do manifesto cai em fallback procedural coerente sem erro
    const unknownMat = pool.getVariantMaterial('unknown_vault_tile', 'vault', 'carved-stone')
    assert.equal(pool.getAssetState('unknown_vault_tile'), 'fallback')
    assert.ok(unknownMat.style !== undefined)

    await flushMicrotasks()

    assert.equal(pool.getAssetState('street_cobble_dry'), 'loaded')
    assert.equal(pool.getAssetState('decal_puddle'), 'loaded')
    assert.equal(pool.isDecalLoaded('decal_puddle'), true)
    assert.ok(matA.albedo !== null && matA.normal !== null && matA.roughness !== null)
    assert.ok(decalMat.decalMap !== null)
    assert.ok(invalidateCalls >= 4, 'Deve chamar invalidate() para frameloop="demand"')
    assert.ok(stateEvents.some(e => e.assetKey === 'street_cobble_dry' && e.state === 'loaded'))

    // disposeAll() deve descartar todas as 4 texturas e todos os 3 materiais criados
    pool.disposeAll()

    const stats = pool.getStats()
    assert.equal(stats.isDisposed, true)
    assert.equal(stats.variantCount, 0)
    assert.equal(stats.decalCount, 0)
    assert.equal(stats.disposedTextureCount, createdTextures.length)
    assert.equal(stats.disposedMaterialCount, createdMaterials.length)

    for (const tex of createdTextures) {
      assert.equal(tex.disposeCalls, 1, `Textura ${tex.url} deve ser descartada exatamente 1 vez`)
    }
    for (const mat of createdMaterials) {
      assert.equal(mat.disposeCalls, 1, 'Material deve ser descartado exatamente 1 vez')
    }
  })

  it('mantém fallback sem crash em erro de rede e descarta texturas tardias resolvidas após disposeAll()', async () => {
    const deferred: { resolve: ((tex: FakeTexture) => void) | null } = { resolve: null }
    const lateTexture = createFakeTexture('/textures/floor/late.webp', 'albedo')
    const { factory } = createFakeMaterialFactory()

    const pool = poolMod.createPbrResourcePool<FakeTexture, FakeMaterial>({
      manifest: createTestManifest(),
      loadTexture: (url, channel) => {
        if (url.includes('building_wood_dark')) {
          return Promise.reject(new Error('HTTP 404'))
        }
        if (channel === 'albedo') {
          return new Promise<FakeTexture>(resolve => {
            deferred.resolve = resolve
          })
        }
        return Promise.resolve(createFakeTexture(url, channel))
      },
      materialFactory: factory,
    })

    // Erro de carregamento mantém o material de fallback intacto sem lançar exceção
    const failedMat = pool.getVariantMaterial('building_wood_dark', 'building', 'wood-planks')
    await flushMicrotasks()
    assert.equal(pool.getAssetState('building_wood_dark'), 'error')
    assert.equal(failedMat.disposed, false)
    assert.equal(failedMat.albedo, null)

    // Carregamento lento que resolve após disposeAll() não deve vazar
    pool.getVariantMaterial('street_cobble_dry', 'street', 'cobblestone')
    pool.disposeAll()

    assert.ok(deferred.resolve !== null)
    deferred.resolve(lateTexture)
    await flushMicrotasks()

    assert.equal(lateTexture.disposeCalls, 1)
  })
})
