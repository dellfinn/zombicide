import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type {
  EdgeAxis,
  EdgeCardinalDirection,
  EdgeTransitionKind,
  EdgeTransitionSpec,
} from '../contractTypes'

const coords: typeof import('../../coordinates') = await import(
  new URL('../../coordinates.ts', import.meta.url).href
)
const interiorWalls: typeof import('../interiorWallLayout') = await import(
  new URL('../interiorWallLayout.ts', import.meta.url).href
)

function makeTransition(params: {
  readonly edgeKey: string
  readonly kind: EdgeTransitionKind
  readonly axis: EdgeAxis
  readonly midpointGlobalX: number
  readonly midpointGlobalY: number
  readonly direction?: EdgeCardinalDirection
}): EdgeTransitionSpec {
  const defaultDir: EdgeCardinalDirection =
    params.axis === 'horizontal' ? 'south' : 'east'
  return {
    edgeKey: params.edgeKey,
    kind: params.kind,
    fromZoneId: 't0:z_0_0',
    toZoneId: params.kind === 'outer-bevel-border' ? null : 't0:z_1_0',
    axis: params.axis,
    midpointGlobalX: params.midpointGlobalX,
    midpointGlobalY: params.midpointGlobalY,
    direction: params.direction ?? defaultDir,
    hasStep: params.kind === 'door-threshold-step' || params.kind === 'stairs-module',
    maxElevationY: 0.014,
  }
}

describe('Interior Wall Layout — Contrato de URLs e Determinismo', () => {
  it('exporta base URL e todos os 5 modelos .glb sob /models/interior-walls/interior_wall_', () => {
    assert.equal(interiorWalls.INTERIOR_WALL_MODEL_BASE_URL, '/models/interior-walls')
    const modelEntries = Object.entries(interiorWalls.INTERIOR_WALL_MODELS)
    assert.equal(modelEntries.length, 5)

    for (const [, url] of modelEntries) {
      assert.ok(
        url.startsWith('/models/interior-walls/interior_wall_'),
        `URL inválida: ${url}`,
      )
      assert.ok(url.endsWith('.glb'), `URL deve terminar em .glb: ${url}`)
    }

    assert.equal(
      interiorWalls.INTERIOR_WALL_MODELS.straight,
      '/models/interior-walls/interior_wall_straight.glb',
    )
    assert.equal(
      interiorWalls.INTERIOR_WALL_MODELS.doorway,
      '/models/interior-walls/interior_wall_doorway.glb',
    )
    assert.equal(
      interiorWalls.INTERIOR_WALL_MODELS.arch,
      '/models/interior-walls/interior_wall_arch.glb',
    )
    assert.equal(
      interiorWalls.INTERIOR_WALL_MODELS.corner,
      '/models/interior-walls/interior_wall_corner.glb',
    )
    assert.equal(
      interiorWalls.INTERIOR_WALL_MODELS.window,
      '/models/interior-walls/interior_wall_window.glb',
    )
  })

  it('é 100% determinístico (mesmo input produz exatamente o mesmo output)', () => {
    const metrics = coords.computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ])
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: 'e:cutaway:0',
        kind: 'cutaway-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 0,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'e:cutaway:1',
        kind: 'cutaway-wall-trim',
        axis: 'vertical',
        midpointGlobalX: 0.5,
        midpointGlobalY: 0,
      }),
      makeTransition({
        edgeKey: 'e:door:1',
        kind: 'door-threshold-step',
        axis: 'horizontal',
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'e:arch:1',
        kind: 'interior-arch',
        axis: 'vertical',
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ]

    const first = interiorWalls.computeInteriorWallPlacements(transitions, metrics, 3, 42)
    const second = interiorWalls.computeInteriorWallPlacements(transitions, metrics, 3, 42)

    assert.deepEqual(first, second)
  })
})

describe('Interior Wall Layout — Mapeamento de EdgeTransitionKind', () => {
  it('mapeia corretamente todos os tipos de transição e ignora seamless-blend, stairs-module e outer-bevel-border', () => {
    const metrics = coords.computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ])
    const gridSize = 3

    // Arestas bem separadas para não gerar cantos em L neste teste
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: 'edge-cutaway',
        kind: 'cutaway-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 0,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'edge-interior-wall',
        kind: 'interior-wall-trim',
        axis: 'vertical',
        midpointGlobalX: 2.5,
        midpointGlobalY: 0,
      }),
      makeTransition({
        edgeKey: 'edge-door-step',
        kind: 'door-threshold-step',
        axis: 'horizontal',
        midpointGlobalX: 4,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'edge-interior-door',
        kind: 'interior-door-threshold',
        axis: 'vertical',
        midpointGlobalX: 5.5,
        midpointGlobalY: 2,
      }),
      makeTransition({
        edgeKey: 'edge-interior-arch',
        kind: 'interior-arch',
        axis: 'horizontal',
        midpointGlobalX: 0,
        midpointGlobalY: 2.5,
      }),
      makeTransition({
        edgeKey: 'edge-seamless',
        kind: 'seamless-blend',
        axis: 'horizontal',
        midpointGlobalX: 2,
        midpointGlobalY: 2.5,
      }),
      makeTransition({
        edgeKey: 'edge-stairs',
        kind: 'stairs-module',
        axis: 'vertical',
        midpointGlobalX: 3.5,
        midpointGlobalY: 2,
      }),
      makeTransition({
        edgeKey: 'edge-outer-border',
        kind: 'outer-bevel-border',
        axis: 'horizontal',
        midpointGlobalX: 4,
        midpointGlobalY: 2.5,
      }),
    ]

    const placements = interiorWalls.computeInteriorWallPlacements(transitions, metrics, gridSize)
    assert.equal(placements.length, 5)

    const byEdgeKey = new Map(placements.map(p => [p.sourceEdgeKey, p]))

    const cutaway = byEdgeKey.get('edge-cutaway')
    assert.ok(cutaway)
    assert.ok(
      cutaway.modelUrl === interiorWalls.INTERIOR_WALL_MODELS.straight ||
        cutaway.modelUrl === interiorWalls.INTERIOR_WALL_MODELS.window,
    )
    assert.equal(cutaway.rotationY, 0)

    const interiorWall = byEdgeKey.get('edge-interior-wall')
    assert.ok(interiorWall)
    assert.equal(interiorWall.kind, 'straight')
    assert.equal(interiorWall.modelUrl, interiorWalls.INTERIOR_WALL_MODELS.straight)
    assert.ok(Math.abs(interiorWall.rotationY - Math.PI / 2) < 1e-12)

    const doorStep = byEdgeKey.get('edge-door-step')
    assert.ok(doorStep)
    assert.equal(doorStep.kind, 'doorway')
    assert.equal(doorStep.modelUrl, interiorWalls.INTERIOR_WALL_MODELS.doorway)
    assert.equal(doorStep.rotationY, 0)

    const interiorDoor = byEdgeKey.get('edge-interior-door')
    assert.ok(interiorDoor)
    assert.equal(interiorDoor.kind, 'doorway')
    assert.equal(interiorDoor.modelUrl, interiorWalls.INTERIOR_WALL_MODELS.doorway)
    assert.ok(Math.abs(interiorDoor.rotationY - Math.PI / 2) < 1e-12)

    const arch = byEdgeKey.get('edge-interior-arch')
    assert.ok(arch)
    assert.equal(arch.kind, 'arch')
    assert.equal(arch.modelUrl, interiorWalls.INTERIOR_WALL_MODELS.arch)
    assert.equal(arch.rotationY, 0)

    // Ignorados
    assert.equal(byEdgeKey.has('edge-seamless'), false)
    assert.equal(byEdgeKey.has('edge-stairs'), false)
    assert.equal(byEdgeKey.has('edge-outer-border'), false)

    // Base sempre em Y = 0 e URLs válidas
    for (const p of placements) {
      assert.equal(p.position[1], 0)
      assert.ok(p.modelUrl.startsWith('/models/interior-walls/interior_wall_'))
    }
  })

  it('alterna cutaway-wall-trim deterministicamente entre straight (~70%) e window (~30%) via FNV-1a', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])
    const sampleCount = 200
    const transitions: EdgeTransitionSpec[] = Array.from({ length: sampleCount }, (_, i) =>
      makeTransition({
        edgeKey: `cutaway-sample-${i}`,
        kind: 'cutaway-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: i * 3,
        midpointGlobalY: 0.5,
      }),
    )

    const placements = interiorWalls.computeInteriorWallPlacements(transitions, metrics, 3)
    const wallPlacements = placements.filter(p => p.kind !== 'corner')
    assert.equal(wallPlacements.length, sampleCount)

    const windowCount = wallPlacements.filter(p => p.kind === 'window').length
    const straightCount = wallPlacements.filter(p => p.kind === 'straight').length

    assert.equal(windowCount + straightCount, sampleCount)
    // Distribuição aproximada de 30% janelas / 70% retas
    assert.ok(
      windowCount >= 35 && windowCount <= 85,
      `Esperado ~30% de janelas em ${sampleCount} amostras, obtido ${windowCount}`,
    )
  })
})

describe('Interior Wall Layout — Detecção de Cantos em L e Escala', () => {
  it('detecta os 4 cantos em L de uma sala fechada 1×1 com rotações ortogonais exatas', () => {
    const metrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }])
    const gridSize = 3

    // Sala fechada em torno da zona (1, 1):
    // Norte: horizontal em (1, 0.5) -> extremos (0.5, 0.5) e (1.5, 0.5)
    // Sul:   horizontal em (1, 1.5) -> extremos (0.5, 1.5) e (1.5, 1.5)
    // Oeste: vertical em (0.5, 1)   -> extremos (0.5, 0.5) e (0.5, 1.5)
    // Leste: vertical em (1.5, 1)   -> extremos (1.5, 0.5) e (1.5, 1.5)
    const transitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: 'room-north',
        kind: 'interior-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'room-south',
        kind: 'cutaway-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 1,
        midpointGlobalY: 1.5,
      }),
      makeTransition({
        edgeKey: 'room-west',
        kind: 'door-threshold-step',
        axis: 'vertical',
        midpointGlobalX: 0.5,
        midpointGlobalY: 1,
      }),
      makeTransition({
        edgeKey: 'room-east',
        kind: 'interior-arch',
        axis: 'vertical',
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ]

    const placements = interiorWalls.computeInteriorWallPlacements(transitions, metrics, gridSize)
    const corners = placements.filter(p => p.kind === 'corner')
    assert.equal(corners.length, 4)

    const byId = new Map(corners.map(c => [c.id, c]))

    // Vértice NW (0.5, 0.5) -> q=(1,1): braços em +X e +Z => rotationY = -Math.PI / 2
    const nw = byId.get('corner:1,1')
    assert.ok(nw)
    assert.ok(Math.abs(nw.rotationY - -Math.PI / 2) < 1e-12)
    assert.equal(nw.position[1], 0)
    assert.equal(nw.modelUrl, interiorWalls.INTERIOR_WALL_MODELS.corner)

    // Vértice NE (1.5, 0.5) -> q=(3,1): braços em -X e +Z => rotationY = Math.PI
    const ne = byId.get('corner:3,1')
    assert.ok(ne)
    assert.ok(Math.abs(ne.rotationY - Math.PI) < 1e-12)
    assert.equal(ne.position[1], 0)

    // Vértice SW (0.5, 1.5) -> q=(1,3): braços em +X e -Z => rotationY = 0
    const sw = byId.get('corner:1,3')
    assert.ok(sw)
    assert.equal(sw.rotationY, 0)
    assert.equal(sw.position[1], 0)

    // Vértice SE (1.5, 1.5) -> q=(3,3): braços em -X e -Z => rotationY = +Math.PI / 2
    const se = byId.get('corner:3,3')
    assert.ok(se)
    assert.ok(Math.abs(se.rotationY - Math.PI / 2) < 1e-12)
    assert.equal(se.position[1], 0)
  })

  it('não emite canto em continuação reta colinear nem em junção T (grau 3)', () => {
    const metrics = coords.computeBoardGridMetrics([
      { coord: { col: 0, row: 0 } },
      { coord: { col: 1, row: 0 } },
    ])

    // 1) Continuação reta colinear no vértice (1.5, 0.5):
    const collinearTransitions: readonly EdgeTransitionSpec[] = [
      makeTransition({
        edgeKey: 'col-1',
        kind: 'interior-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 1,
        midpointGlobalY: 0.5,
      }),
      makeTransition({
        edgeKey: 'col-2',
        kind: 'interior-wall-trim',
        axis: 'horizontal',
        midpointGlobalX: 2,
        midpointGlobalY: 0.5,
      }),
    ]
    const collinearResult = interiorWalls.computeInteriorWallPlacements(
      collinearTransitions,
      metrics,
      3,
    )
    assert.equal(collinearResult.filter(p => p.kind === 'corner').length, 0)

    // 2) Junção T no vértice (1.5, 0.5) (grau 3: -X, +X, +Z):
    const tJunctionTransitions: readonly EdgeTransitionSpec[] = [
      ...collinearTransitions,
      makeTransition({
        edgeKey: 't-stem',
        kind: 'interior-wall-trim',
        axis: 'vertical',
        midpointGlobalX: 1.5,
        midpointGlobalY: 1,
      }),
    ]
    const tResult = interiorWalls.computeInteriorWallPlacements(
      tJunctionTransitions,
      metrics,
      3,
    )
    assert.equal(tResult.filter(p => p.kind === 'corner').length, 0)
  })

  it('calcula scaleX = cellSize / 1.6667 proporcionalmente para diferentes tileSize e gridSize', () => {
    const defaultMetrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }], 5.0)
    const customMetrics = coords.computeBoardGridMetrics([{ coord: { col: 0, row: 0 } }], 6.0)
    const edge = makeTransition({
      edgeKey: 'scale-test',
      kind: 'interior-wall-trim',
      axis: 'horizontal',
      midpointGlobalX: 0,
      midpointGlobalY: 0.5,
    })

    const defaultPlacements = interiorWalls.computeInteriorWallPlacements([edge], defaultMetrics, 3)
    assert.equal(defaultPlacements.length, 1)
    assert.ok(Math.abs(defaultPlacements[0].scaleX - (5.0 / 3) / 1.6667) < 1e-12)
    assert.equal(defaultPlacements[0].scale[0], defaultPlacements[0].scaleX)
    assert.equal(defaultPlacements[0].scale[1], 1)
    assert.equal(defaultPlacements[0].scale[2], 1)

    const customPlacements = interiorWalls.computeInteriorWallPlacements([edge], customMetrics, 2)
    assert.equal(customPlacements.length, 1)
    assert.ok(Math.abs(customPlacements[0].scaleX - 3.0 / 1.6667) < 1e-12)
  })
})

describe('Interior Wall Doorway GLB — Regressão contra porta/arco duplicados', () => {
  it('mantém o vão central livre acima da soleira para a porta interativa DoorMarker3D', async () => {
    const fsMod = (await import('node:fs')) as unknown as {
      readFileSync: (path: URL) => Uint8Array
    }
    const glbUrl = new URL('../../../../../public/models/interior-walls/interior_wall_doorway.glb', import.meta.url)
    const bytes = fsMod.readFileSync(glbUrl)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const decoder = new TextDecoder('utf-8')
    assert.equal(decoder.decode(bytes.subarray(0, 4)), 'glTF', 'interior_wall_doorway.glb deve ser um arquivo GLB válido')

    const jsonChunkLen = view.getUint32(12, true)
    const gltf = JSON.parse(decoder.decode(bytes.subarray(20, 20 + jsonChunkLen))) as {
      accessors?: Array<{
        bufferView?: number
        byteOffset?: number
        componentType: number
        count: number
        type: string
        min?: number[]
        max?: number[]
      }>
      bufferViews?: Array<{ byteOffset?: number; byteStride?: number }>
      meshes?: Array<{ primitives: Array<{ attributes?: { POSITION?: number } }> }>
    }

    const binChunkHeaderOffset = 20 + jsonChunkLen
    const binDataOffset = binChunkHeaderOffset + 8

    const positionAccessors = new Set<number>()
    for (const mesh of gltf.meshes ?? []) {
      for (const prim of mesh.primitives) {
        if (typeof prim.attributes?.POSITION === 'number') {
          positionAccessors.add(prim.attributes.POSITION)
        }
      }
    }
    assert.ok(positionAccessors.size > 0, 'GLB deve conter ao menos um primitivo com atributo POSITION')

    let maxY = -Infinity
    let obstructingVertices = 0

    for (const accIdx of positionAccessors) {
      const acc = gltf.accessors?.[accIdx]
      assert.ok(acc && acc.type === 'VEC3' && acc.componentType === 5126, 'POSITION deve ser VEC3 FLOAT')
      if (acc.max && acc.max[1] > maxY) {
        maxY = acc.max[1]
      }
      const bv = gltf.bufferViews?.[acc.bufferView ?? -1]
      assert.ok(bv, 'BufferView de POSITION deve existir')
      const baseOffset = binDataOffset + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0)
      const stride = bv.byteStride ?? 12

      for (let i = 0; i < acc.count; i++) {
        const off = baseOffset + i * stride
        const x = view.getFloat32(off, true)
        const y = view.getFloat32(off + 4, true)
        if (Math.abs(x) < 0.32 && y > 0.06) {
          obstructingVertices++
        }
      }
    }

    assert.ok(
      maxY <= 0.65,
      `Altura do vão de porta (${maxY.toFixed(3)}m) excede a parede lateral (0.62m), indicando arco duplicado`,
    )
    assert.equal(
      obstructingVertices,
      0,
      `Foram encontrados ${obstructingVertices} vértices obstruindo o vão central da porta (porta estática duplicada)`,
    )
  })
})
