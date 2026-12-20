import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  DisposableTexture,
  LoadedTextureAsset,
  PlacedTile,
  QuarterTurn,
  TileDefinition,
} from '../types'

// Carregamento dinâmico tipado com URL .ts para funcionar simultaneamente no Node 26 (`node --test`)
// e na checagem estrita de `tsc --noEmit` (`apps/web/tsconfig.json` sem allowImportingTsExtensions).
const coords: typeof import('../coordinates') = await import(
  new URL('../coordinates.ts', import.meta.url).href
)
const cacheMod: typeof import('../textureCache') = await import(
  new URL('../textureCache.ts', import.meta.url).href
)
const fixturesMod: typeof import('../fixtures') = await import(
  new URL('../fixtures.ts', import.meta.url).href
)

interface FakeTexture extends DisposableTexture {
  readonly id: string
  disposed: boolean
  disposeCalls: number
}

function createFakeTexture(id: string): FakeTexture {
  return {
    id,
    disposed: false,
    disposeCalls: 0,
    dispose() {
      this.disposed = true
      this.disposeCalls += 1
    },
  }
}

function flushMicrotasks(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0))
}

describe('Board Renderer — Dimensões, Centralização e Contrato 3D', () => {
  it('centraliza tabuleiros 1×2, 2×2, 2×3 e 3×3 exatamente em (0, 0, 0) com topo em Y = 0', () => {
    const cases: readonly {
      readonly name: string
      readonly cols: number
      readonly rows: number
    }[] = [
      { name: '1×2', cols: 1, rows: 2 },
      { name: '2×2', cols: 2, rows: 2 },
      { name: '2×3', cols: 2, rows: 3 },
      { name: '3×3', cols: 3, rows: 3 },
    ]

    for (const c of cases) {
      const tiles = Array.from({ length: c.cols * c.rows }, (_, idx) => ({
        coord: { col: idx % c.cols, row: Math.floor(idx / c.cols) },
      }))

      const metrics = coords.computeBoardGridMetrics(tiles)
      assert.equal(metrics.cols, c.cols, `${c.name} cols`)
      assert.equal(metrics.rows, c.rows, `${c.name} rows`)
      assert.equal(metrics.tileSize, coords.DEFAULT_TILE_SIZE)
      assert.equal(metrics.tileThickness, coords.DEFAULT_TILE_THICKNESS)
      assert.equal(metrics.width, c.cols * coords.DEFAULT_TILE_SIZE)
      assert.equal(metrics.depth, c.rows * coords.DEFAULT_TILE_SIZE)
      assert.deepEqual(metrics.center, [0, 0, 0])
      assert.equal(metrics.minX, -metrics.width / 2)
      assert.equal(metrics.maxX, metrics.width / 2)
      assert.equal(metrics.minZ, -metrics.depth / 2)
      assert.equal(metrics.maxZ, metrics.depth / 2)

      // Média dos centros das peças deve ser (0, 0, 0)
      let sumX = 0
      let sumZ = 0
      for (const tile of tiles) {
        const center = coords.tileCoordToWorldCenter(tile.coord, metrics)
        assert.equal(center[1], coords.BOARD_SURFACE_Y)
        sumX += center[0]
        sumZ += center[2]

        // Conversão inversa deve recuperar exatamente a coordenada da peça
        const recovered = coords.worldToTileCoord(center, metrics)
        assert.deepEqual(recovered, tile.coord)
      }

      assert.ok(Math.abs(sumX / tiles.length) < 1e-9, `${c.name} média X === 0`)
      assert.ok(Math.abs(sumZ / tiles.length) < 1e-9, `${c.name} média Z === 0`)
    }
  })

  it('alinha peças adjacentes exatamente com espaçamento DEFAULT_TILE_SIZE sem frestas', () => {
    const tiles = fixturesMod.createBoardFixture2x3()
    const metrics = coords.computeBoardGridMetrics(tiles)

    const c00 = coords.tileCoordToWorldCenter({ col: 0, row: 0 }, metrics)
    const c10 = coords.tileCoordToWorldCenter({ col: 1, row: 0 }, metrics)
    const c01 = coords.tileCoordToWorldCenter({ col: 0, row: 1 }, metrics)

    assert.equal(c10[0] - c00[0], coords.DEFAULT_TILE_SIZE)
    assert.equal(c10[2] - c00[2], 0)
    assert.equal(c01[2] - c00[2], coords.DEFAULT_TILE_SIZE)
    assert.equal(c01[0] - c00[0], 0)

    // Ponto fora do tabuleiro retorna null
    assert.equal(coords.worldToTileCoord([metrics.maxX + 0.1, 0, 0], metrics), null)
    assert.equal(coords.worldToTileCoord([0, 0, metrics.minZ - 0.1], metrics), null)
  })
})

describe('Board Renderer — Conversão Local ↔ Global nas 4 Rotações', () => {
  it('converte QuarterTurn para radianos Three.js no sentido horário olhando de +Y', () => {
    assert.equal(coords.quarterTurnToRadians(0), 0)
    assert.ok(Math.abs(coords.quarterTurnToRadians(90) - -Math.PI / 2) < 1e-12)
    assert.ok(Math.abs(coords.quarterTurnToRadians(180) - -Math.PI) < 1e-12)
    assert.ok(Math.abs(coords.quarterTurnToRadians(270) - -(3 * Math.PI) / 2) < 1e-12)
  })

  it('preserva ida e volta local → global → local para todas as células 3×3 nas 4 rotações', () => {
    const tiles = fixturesMod.createBoardFixture2x2()
    const metrics = coords.computeBoardGridMetrics(tiles)
    const rotations: readonly QuarterTurn[] = [0, 90, 180, 270]
    const gridSize = 3
    const tileCoord = { col: 1, row: 0 }

    for (const rotation of rotations) {
      for (let localY = 0; localY < gridSize; localY++) {
        for (let localX = 0; localX < gridSize; localX++) {
          const bounds = coords.localZoneToWorldBounds({
            zoneId: `t1:z_${localX}_${localY}`,
            tileId: 't1',
            tileCoord,
            localX,
            localY,
            gridSize,
            rotation,
            metrics,
          })

          assert.equal(bounds.center[1], 0)
          assert.ok(Math.abs(bounds.width - coords.DEFAULT_TILE_SIZE / 3) < 1e-9)
          assert.ok(Math.abs(bounds.depth - coords.DEFAULT_TILE_SIZE / 3) < 1e-9)
          assert.equal(bounds.polygon?.length, 4)

          const back = coords.worldToLocalZone({
            worldPos: bounds.center,
            tileCoord,
            gridSize,
            rotation,
            metrics,
          })

          assert.deepEqual(
            back,
            { localX, localY },
            `Falha de ida/volta em rot=${rotation} (${localX},${localY})`,
          )
        }
      }
    }
  })

  it('move o canto Noroeste (0, 0) no sentido horário em 0° → 90° → 180° → 270°', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])

    const z0 = coords.localZoneToWorldBounds({
      zoneId: 'z',
      tileId: 't',
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 0,
      metrics,
    })
    const z90 = coords.localZoneToWorldBounds({
      zoneId: 'z',
      tileId: 't',
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 90,
      metrics,
    })
    const z180 = coords.localZoneToWorldBounds({
      zoneId: 'z',
      tileId: 't',
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 180,
      metrics,
    })
    const z270 = coords.localZoneToWorldBounds({
      zoneId: 'z',
      tileId: 't',
      tileCoord: { col: 0, row: 0 },
      localX: 0,
      localY: 0,
      gridSize: 3,
      rotation: 270,
      metrics,
    })

    // 0°: Noroeste (-X, -Z)
    assert.ok(z0.center[0] < 0 && z0.center[2] < 0)
    // 90°: Nordeste (+X, -Z)
    assert.ok(z90.center[0] > 0 && z90.center[2] < 0)
    // 180°: Sudeste (+X, +Z)
    assert.ok(z180.center[0] > 0 && z180.center[2] > 0)
    // 270°: Sudoeste (-X, +Z)
    assert.ok(z270.center[0] < 0 && z270.center[2] > 0)
  })

  it('integra diretamente com TileDefinition e PlacedTile do motor lógico', () => {
    const def1R: TileDefinition = {
      id: 'def-1R',
      face: '1R',
      gridSize: 2,
      zones: [
        { localId: 'nw', category: 'building', x: 0, y: 0 },
        { localId: 'ne', category: 'street', x: 1, y: 0 },
        { localId: 'sw', category: 'street', x: 0, y: 1 },
        { localId: 'se', category: 'building', x: 1, y: 1 },
      ],
      connections: [],
      edgeConnectors: [],
    }
    const placements: readonly PlacedTile[] = [
      { tileInstanceId: 'A', tileDefId: 'def-1R', col: 0, row: 0, rotation: 0 },
      { tileInstanceId: 'B', tileDefId: 'def-1R', col: 1, row: 0, rotation: 90 },
    ]

    const boundsMap = coords.buildBoardZonesWorldBounds({ 'def-1R': def1R }, placements)
    assert.equal(Object.keys(boundsMap).length, 8)
    assert.equal(boundsMap['A:nw'].tileId, 'A')
    assert.equal(boundsMap['B:nw'].tileId, 'B')
    // Na peça B (centro em X = +tileSize/2, Z = 0) rotacionada 90°, nw (0,0) vai para Nordeste (+0.75*tileSize, 0, -0.25*tileSize)
    assert.ok(Math.abs(boundsMap['B:nw'].center[0] - coords.DEFAULT_TILE_SIZE * 0.75) < 1e-9)
    assert.ok(Math.abs(boundsMap['B:nw'].center[2] - -coords.DEFAULT_TILE_SIZE * 0.25) < 1e-9)
  })

  it('preserva proporções originais de texturas parciais (349×282) sem esticar', () => {
    const full = coords.computeTextureSurfaceLayout(1200, 1200, 5)
    assert.equal(full.isPartial, false)
    assert.equal(full.width, 5)
    assert.equal(full.depth, 5)
    assert.equal(full.offsetX, 0)
    assert.equal(full.offsetZ, 0)

    const partial = coords.computeTextureSurfaceLayout(349, 282, 5)
    assert.equal(partial.isPartial, true)
    assert.equal(partial.width, 5)
    const expectedDepth = 5 * (282 / 349)
    assert.ok(Math.abs(partial.depth - expectedDepth) < 1e-9)
    // Borda superior (norte) continua alinhada em -tileSize/2 = -2.5
    const northEdge = partial.offsetZ - partial.depth / 2
    assert.ok(Math.abs(northEdge - -2.5) < 1e-9)
  })
})

describe('Board Renderer — Cache de Texturas, Troca de Configuração e Dispose', () => {
  it('deduplica entradas ao compartilhar a mesma textureRef e faz dispose ao trocar configuração', async () => {
    const createdTextures = new Map<string, FakeTexture>()
    const loadCalls: string[] = []

    const cache = cacheMod.createBoardTextureCache<FakeTexture>({
      loader: async ref => {
        loadCalls.push(ref)
        const texture = createFakeTexture(ref)
        createdTextures.set(ref, texture)
        return { texture, naturalWidth: 500, naturalHeight: 500 }
      },
    })

    // Configuração 1 (2×2 com 1R duplicada em duas peças)
    cache.acquire('/tex/1R.webp')
    cache.acquire('/tex/1R.webp')
    cache.acquire('/tex/3R.jpg')
    cache.acquire('/tex/5R.jpg')

    await flushMicrotasks()

    assert.equal(loadCalls.length, 3, 'Não deve duplicar carregamento para /tex/1R.webp')
    assert.equal(cache.getStats().entryCount, 3)
    assert.equal(cache.getStats().loadedCount, 3)
    assert.equal(cache.get('/tex/1R.webp')?.refCount, 2)

    // Troca para Configuração 2: mantém 1R e 5R, remove 3R e adiciona 6R
    const removed = cache.syncActiveRefs(['/tex/1R.webp', '/tex/5R.jpg', '/tex/6R.webp'])
    assert.deepEqual(removed, ['/tex/3R.jpg'])
    assert.equal(createdTextures.get('/tex/3R.jpg')?.disposeCalls, 1)
    assert.equal(createdTextures.get('/tex/1R.webp')?.disposeCalls, 0)
    assert.equal(createdTextures.get('/tex/5R.jpg')?.disposeCalls, 0)

    cache.acquire('/tex/6R.webp')
    await flushMicrotasks()

    assert.equal(cache.getStats().entryCount, 3)
    assert.equal(cache.has('/tex/3R.jpg'), false)
    assert.equal(cache.has('/tex/6R.webp'), true)

    // Desmontagem completa descarta todas as texturas restantes
    cache.disposeAll()
    assert.equal(cache.getStats().entryCount, 0)
    assert.equal(createdTextures.get('/tex/1R.webp')?.disposeCalls, 1)
    assert.equal(createdTextures.get('/tex/5R.jpg')?.disposeCalls, 1)
    assert.equal(createdTextures.get('/tex/6R.webp')?.disposeCalls, 1)
    assert.equal(cache.getStats().disposedCount, 4)
  })

  it('descarta automaticamente textura que resolve após disposeAll sem vazar recursos', async () => {
    const deferred: {
      resolve: ((asset: LoadedTextureAsset<FakeTexture>) => void) | null
    } = { resolve: null }
    const lateTexture = createFakeTexture('late')

    const cache = cacheMod.createBoardTextureCache<FakeTexture>({
      loader: () =>
        new Promise<LoadedTextureAsset<FakeTexture>>(resolve => {
          deferred.resolve = resolve
        }),
    })

    const initial = cache.acquire('/tex/slow.webp')
    assert.equal(initial.state, 'loading')

    cache.disposeAll()

    assert.ok(deferred.resolve !== null)
    deferred.resolve({
      texture: lateTexture,
      naturalWidth: 1200,
      naturalHeight: 1200,
    })
    await flushMicrotasks()

    assert.equal(lateTexture.disposeCalls, 1)
    assert.equal(cache.getStats().entryCount, 0)
  })
})

describe('Board Renderer — Tratamento de Textura Ausente e Erro', () => {
  it('trata textureRef ausente (null/vazio) e erro de carregamento sem quebrar o layout', async () => {
    let shouldFail = true
    const observedStates: string[] = []

    const cache = cacheMod.createBoardTextureCache<FakeTexture>({
      loader: async ref => {
        if (shouldFail) {
          throw new Error(`HTTP 404 para ${ref}`)
        }
        return {
          texture: createFakeTexture(ref),
          naturalWidth: 500,
          naturalHeight: 500,
        }
      },
    })

    const unsubscribe = cache.subscribe(entry => {
      observedStates.push(`${entry.ref}:${entry.state}`)
    })

    const missingNull = cache.acquire(null)
    const missingBlank = cache.acquire('   ')
    assert.equal(missingNull.state, 'missing')
    assert.equal(missingBlank.state, 'missing')
    assert.equal(cache.getStats().entryCount, 0)
    assert.equal(cache.getStats().missingCount, 2)

    const failed = cache.acquire('/tex/broken.webp')
    assert.equal(failed.state, 'loading')
    await flushMicrotasks()

    const afterFailure = cache.get('/tex/broken.webp')
    assert.equal(afterFailure?.state, 'error')
    assert.match(afterFailure?.error ?? '', /HTTP 404/)
    assert.equal(cache.getStats().errorCount, 1)
    assert.deepEqual(observedStates, ['/tex/broken.webp:error'])

    // Retry após recuperação do recurso
    shouldFail = false
    cache.retry('/tex/broken.webp')
    await flushMicrotasks()

    const afterRetry = cache.get('/tex/broken.webp')
    assert.equal(afterRetry?.state, 'loaded')
    assert.equal(afterRetry?.error, null)
    assert.equal(cache.getStats().loadedCount, 1)

    unsubscribe()
    cache.disposeAll()

    // Fixture Missão 4 (2×3) com face 8R ausente continua gerando bounds válidos
    const mission4 = fixturesMod.createBoardFixture2x3({
      '1R': '/1R.webp',
      '2R': '/2R.webp',
      '3R': '/3R.jpg',
      '5R': '/5R.jpg',
      '6R': '/6R.webp',
    })
    const missingTile = mission4.find(t => t.face === '8R')
    assert.equal(missingTile?.loadingState, 'missing')
    assert.equal(missingTile?.textureRef, null)

    const bounds = coords.computeBoardBounds(mission4)
    assert.equal(bounds.cols, 2)
    assert.equal(bounds.rows, 3)
    assert.equal(bounds.width, 2 * coords.DEFAULT_TILE_SIZE)
    assert.equal(bounds.depth, 3 * coords.DEFAULT_TILE_SIZE)
    assert.deepEqual(bounds.center, [0, 0, 0])
  })
})
