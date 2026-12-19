import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assembleBoardGraph } from '../../../../../../../packages/engine/board/index.ts'
import type {
  AssembledBoardResult,
  AssembledZoneLayout,
} from '../../../../../../../packages/engine/board/types.ts'
import { createGraph } from '../../../../../../../packages/engine/navigation/index.ts'
import type {
  ConnectionInput,
  Door,
  Zone,
  ZoneCategory,
} from '../../../../../../../packages/engine/navigation/types.ts'
import { SCENARIO_CATALOG } from '../../../../../../../packages/engine/scenarios/catalog.ts'
import { TILE_DEFINITIONS } from '../../../../../../../packages/engine/scenarios/tiles.ts'
import {
  DEFAULT_FLOOR_MANIFEST,
  EXTERIOR_DOOR_EXCLUSION_RADIUS,
  FLOOR_DECAL_Y,
  FLOOR_NAVIGATION_OVERLAY_MIN_Y,
  FLOOR_SURFACE_Y,
  FLOOR_TRANSITION_MAX_Y,
  INTERIOR_DOOR_EXCLUSION_RADIUS,
  RESERVED_FLOOR_DECAL_IDS,
  RESERVED_FLOOR_VARIANT_IDS,
  parseFloorManifest,
  resolveBoardFloorPlan,
  validateFloorPlan,
  type BoardFloorPlan,
  type FloorTextureManifest,
} from '../index.ts'

interface GridCellInput {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly category: ZoneCategory
  readonly tileInstanceId?: string
}

function makeSyntheticBoard(params: {
  readonly cells: readonly GridCellInput[]
  readonly connections?: readonly ConnectionInput[]
  readonly doors?: readonly Door[]
}): AssembledBoardResult {
  const zones: Zone[] = []
  const zonesLayout: Record<string, AssembledZoneLayout> = {}

  for (const cell of params.cells) {
    const tileInstanceId = cell.tileInstanceId ?? 't0'
    zones.push({
      id: cell.id,
      tileId: tileInstanceId,
      category: cell.category,
    })
    zonesLayout[cell.id] = {
      zoneId: cell.id,
      tileInstanceId,
      tileDefId: 'synthetic',
      face: 'SYN',
      localId: cell.id,
      globalX: cell.x,
      globalY: cell.y,
    }
  }

  const graph = createGraph({
    zones,
    connections: params.connections ?? [],
    doors: params.doors ?? [],
  })

  return {
    graph,
    zonesLayout,
    crossTileConnectionsCount: 0,
    mismatches: [],
  }
}

describe('Floor Catalog & Manifest Validation', () => {
  it('expõe exatamente 12 variantes e 6 decalques canônicos no DEFAULT_FLOOR_MANIFEST', () => {
    assert.equal(DEFAULT_FLOOR_MANIFEST.variants.length, 12)
    assert.equal(DEFAULT_FLOOR_MANIFEST.decals.length, 6)

    assert.deepEqual(
      DEFAULT_FLOOR_MANIFEST.variants.map(v => v.id),
      [...RESERVED_FLOOR_VARIANT_IDS],
    )
    assert.deepEqual(
      DEFAULT_FLOOR_MANIFEST.decals.map(d => d.id),
      [...RESERVED_FLOOR_DECAL_IDS],
    )

    const parsed = parseFloorManifest(structuredClone(DEFAULT_FLOOR_MANIFEST))
    assert.deepEqual(parsed, DEFAULT_FLOOR_MANIFEST)
  })

  it('rejeita manifestos inválidos ou com IDs duplicados', () => {
    assert.throws(() => parseFloorManifest(null), /objeto JSON/)
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          variants: [DEFAULT_FLOOR_MANIFEST.variants[0], DEFAULT_FLOOR_MANIFEST.variants[0]],
        }),
      /duplicado/,
    )
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          decals: [DEFAULT_FLOOR_MANIFEST.decals[0], DEFAULT_FLOOR_MANIFEST.decals[0]],
        }),
      /duplicado/,
    )
    assert.throws(
      () =>
        parseFloorManifest({
          ...DEFAULT_FLOOR_MANIFEST,
          variants: [
            {
              ...DEFAULT_FLOOR_MANIFEST.variants[0],
              category: 'lava',
            },
          ],
        }),
      /categoria desconhecida/,
    )
  })
})

describe('Floor Resolver — Determinismo, Variação e Anti-Repetição', () => {
  it('gera resultado estritamente determinístico para a mesma entrada e varia entre missões', () => {
    const mission1 = SCENARIO_CATALOG[1]
    const assembled = assembleBoardGraph(TILE_DEFINITIONS, mission1.board.placements)

    const planA = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
    })
    const planB = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
    })

    assert.deepEqual(planA, planB)

    const planOtherMission = resolveBoardFloorPlan({
      missionId: 'scenario-alt-mission',
      assembledBoard: assembled,
    })
    const planOtherOffset = resolveBoardFloorPlan({
      missionId: mission1.id,
      assembledBoard: assembled,
      seedOffset: 7,
    })

    assert.notEqual(planA.seed, planOtherMission.seed)
    assert.notEqual(planA.seed, planOtherOffset.seed)
    assert.notDeepEqual(
      planA.zones.map(z => `${z.variantId}:${z.rotationDeg}:${z.flipX}:${z.flipY}`),
      planOtherMission.zones.map(z => `${z.variantId}:${z.rotationDeg}:${z.flipX}:${z.flipY}`),
    )
  })

  it('evita repetição ortogonal em grade 4×4 de ruas e aplica simetria D4', () => {
    const cells: GridCellInput[] = []
    const connections: ConnectionInput[] = []

    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const id = `s_${x}_${y}`
        cells.push({ id, x, y, category: 'street' })
        if (x > 0) {
          connections.push({
            id: `c_h_${x}_${y}`,
            from: `s_${x - 1}_${y}`,
            to: id,
            kind: 'open',
            passage: 'open',
            visibility: 'clear',
            bidirectional: true,
          })
        }
        if (y > 0) {
          connections.push({
            id: `c_v_${x}_${y}`,
            from: `s_${x}_${y - 1}`,
            to: id,
            kind: 'open',
            passage: 'open',
            visibility: 'clear',
            bidirectional: true,
          })
        }
      }
    }

    const board = makeSyntheticBoard({ cells, connections })
    const plan = resolveBoardFloorPlan({
      missionId: 'grid-4x4-street',
      assembledBoard: board,
    })

    const validation = validateFloorPlan(plan, board)
    assert.equal(validation.valid, true, JSON.stringify(validation.violations))

    const byCoord = new Map(plan.zones.map(z => [`${z.globalX},${z.globalY}`, z]))
    for (const z of plan.zones) {
      const west = byCoord.get(`${z.globalX - 1},${z.globalY}`)
      const north = byCoord.get(`${z.globalX},${z.globalY - 1}`)
      if (west) {
        assert.notEqual(z.variantId, west.variantId, `Repetição oeste em ${z.zoneId}`)
      }
      if (north) {
        assert.notEqual(z.variantId, north.variantId, `Repetição norte em ${z.zoneId}`)
      }
    }

    const distinctRotations = new Set(plan.zones.map(z => z.rotationDeg))
    assert.ok(distinctRotations.size >= 2, 'Deve variar rotações D4 na grade 4×4')
  })

  it('respeita allowMirror=false impedindo flipX e flipY', () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: 'e0', x: 0, y: 0, category: 'exit' },
        { id: 'e1', x: 1, y: 0, category: 'exit' },
        { id: 'e2', x: 2, y: 0, category: 'exit' },
        { id: 'e3', x: 3, y: 0, category: 'exit' },
      ],
    })

    const plan = resolveBoardFloorPlan({
      missionId: 'no-mirror-exit',
      assembledBoard: board,
    })

    for (const zone of plan.zones) {
      assert.equal(zone.variantId, 'exit_sanctum_stone')
      assert.equal(zone.flipX, false)
      assert.equal(zone.flipY, false)
    }
    assert.equal(validateFloorPlan(plan, board).valid, true)
  })
})

describe('Floor Resolver — Coerência de Cômodos e Gramática de Transições', () => {
  it('mantém roomGroupId e materialFamily coerentes em prédio multi-zona conectado por open', () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: 'b0', x: 0, y: 0, category: 'building' },
        { id: 'b1', x: 1, y: 0, category: 'building' },
        { id: 'b2', x: 1, y: 1, category: 'building' },
        { id: 'b_sep', x: 0, y: 1, category: 'building' },
      ],
      connections: [
        {
          id: 'c_open_1',
          from: 'b0',
          to: 'b1',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
        },
        {
          id: 'c_open_2',
          from: 'b1',
          to: 'b2',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
        },
        {
          id: 'c_wall',
          from: 'b0',
          to: 'b_sep',
          kind: 'wall',
          passage: 'blocked',
          visibility: 'blocked',
          bidirectional: true,
        },
        {
          id: 'c_door',
          from: 'b_sep',
          to: 'b2',
          kind: 'door',
          passage: 'blocked',
          visibility: 'blocked',
          doorId: 'door:interior:1',
          bidirectional: true,
        },
      ],
      doors: [
        {
          id: 'door:interior:1',
          state: 'closed',
          zones: ['b_sep', 'b2'],
        },
      ],
    })

    const plan = resolveBoardFloorPlan({
      missionId: 'multi-zone-building',
      assembledBoard: board,
    })

    const validation = validateFloorPlan(plan, board)
    assert.equal(validation.valid, true, JSON.stringify(validation.violations))

    const byId = new Map(plan.zones.map(z => [z.zoneId, z]))
    const b0 = byId.get('b0')!
    const b1 = byId.get('b1')!
    const b2 = byId.get('b2')!
    const bSep = byId.get('b_sep')!

    assert.ok(b0.roomGroupId !== null)
    assert.equal(b0.roomGroupId, b1.roomGroupId)
    assert.equal(b1.roomGroupId, b2.roomGroupId)
    assert.equal(b0.materialFamily, b1.materialFamily)
    assert.equal(b1.materialFamily, b2.materialFamily)
    assert.notEqual(bSep.roomGroupId, b0.roomGroupId)

    // Verifica transições internas: open -> interior-arch, wall -> interior-wall-trim, door -> interior-door-threshold
    const transitionsByKind = new Map<string, number>()
    for (const tr of plan.transitions) {
      transitionsByKind.set(tr.kind, (transitionsByKind.get(tr.kind) ?? 0) + 1)
    }
    assert.equal(transitionsByKind.get('interior-arch'), 2)
    assert.equal(transitionsByKind.get('interior-wall-trim'), 1)
    assert.equal(transitionsByKind.get('interior-door-threshold'), 1)
    assert.equal(transitionsByKind.get('outer-bevel-border'), 8)

    const doorEx = plan.doorExclusions.find(e => e.doorId === 'door:interior:1')
    assert.ok(doorEx)
    assert.equal(doorEx.radiusZones, INTERIOR_DOOR_EXCLUSION_RADIUS)
  })

  it('classifica todas as transições (open, door, wall, stairs/vault e outer-bevel-border) respeitando Y < 0.02', () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: 'st0', x: 0, y: 0, category: 'street' },
        { id: 'st1', x: 1, y: 0, category: 'street' },
        { id: 'bld0', x: 0, y: 1, category: 'building' },
        { id: 'bld1', x: 1, y: 1, category: 'building' },
        { id: 'vlt0', x: 2, y: 0, category: 'vault' },
        { id: 'cor0', x: 2, y: 1, category: 'corridor' },
      ],
      connections: [
        // street <-> street (open) -> seamless-blend
        {
          id: 'c1',
          from: 'st0',
          to: 'st1',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
        },
        // street <-> building (door) -> door-threshold-step
        {
          id: 'c2',
          from: 'st0',
          to: 'bld0',
          kind: 'door',
          passage: 'blocked',
          visibility: 'blocked',
          doorId: 'door:ext:1',
          bidirectional: true,
        },
        // street <-> building (wall) -> cutaway-wall-trim
        {
          id: 'c3',
          from: 'st1',
          to: 'bld1',
          kind: 'wall',
          passage: 'blocked',
          visibility: 'blocked',
          bidirectional: true,
        },
        // building <-> building (open) -> interior-arch
        {
          id: 'c4',
          from: 'bld0',
          to: 'bld1',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
        },
        // street <-> vault (open) -> stairs-module (entrada de vault)
        {
          id: 'c5',
          from: 'st1',
          to: 'vlt0',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          direction: 'east',
          bidirectional: true,
        },
        // building <-> corridor (stairs explícito) -> stairs-module
        {
          id: 'c6',
          from: 'bld1',
          to: 'cor0',
          kind: 'stairs',
          passage: 'open',
          visibility: 'clear',
          direction: 'east',
          bidirectional: true,
        },
        // vault <-> corridor (wall) -> cutaway-wall-trim
        {
          id: 'c7',
          from: 'vlt0',
          to: 'cor0',
          kind: 'wall',
          passage: 'blocked',
          visibility: 'blocked',
          bidirectional: true,
        },
      ],
      doors: [
        {
          id: 'door:ext:1',
          state: 'closed',
          zones: ['st0', 'bld0'],
        },
      ],
    })

    const plan = resolveBoardFloorPlan({
      missionId: 'all-transitions-showcase',
      assembledBoard: board,
    })

    const validation = validateFloorPlan(plan, board)
    assert.equal(validation.valid, true, JSON.stringify(validation.violations))

    const byPair = new Map(
      plan.transitions
        .filter(t => t.toZoneId !== null)
        .map(t => [`${t.fromZoneId}->${t.toZoneId}`, t]),
    )

    assert.equal(byPair.get('st0->st1')?.kind, 'seamless-blend')
    assert.equal(byPair.get('st0->st1')?.maxElevationY, 0)

    assert.equal(byPair.get('st0->bld0')?.kind, 'door-threshold-step')
    assert.equal(byPair.get('st0->bld0')?.hasStep, true)
    assert.equal(byPair.get('st0->bld0')?.doorId, 'door:ext:1')
    assert.equal(byPair.get('st0->bld0')?.maxElevationY, 0.016)

    assert.equal(byPair.get('st1->bld1')?.kind, 'cutaway-wall-trim')
    assert.equal(byPair.get('bld0->bld1')?.kind, 'interior-arch')
    assert.equal(byPair.get('st1->vlt0')?.kind, 'stairs-module')
    assert.equal(byPair.get('st1->vlt0')?.hasStep, true)
    assert.equal(byPair.get('bld1->cor0')?.kind, 'stairs-module')
    assert.equal(byPair.get('bld1->cor0')?.direction, 'east')

    const extDoorEx = plan.doorExclusions.find(e => e.doorId === 'door:ext:1')
    assert.ok(extDoorEx)
    assert.equal(extDoorEx.radiusZones, EXTERIOR_DOOR_EXCLUSION_RADIUS)
    assert.equal(extDoorEx.centerGlobalX, 0)
    assert.equal(extDoorEx.centerGlobalY, 0.5)

    // Invariantes verticais globais
    for (const z of plan.zones) {
      assert.equal(z.surfaceY, FLOOR_SURFACE_Y)
    }
    for (const t of plan.transitions) {
      assert.ok(t.maxElevationY >= 0 && t.maxElevationY <= FLOOR_TRANSITION_MAX_Y)
      assert.ok(t.maxElevationY < FLOOR_NAVIGATION_OVERLAY_MIN_Y)
    }
    for (const d of plan.decals) {
      assert.equal(d.elevationY, FLOOR_DECAL_Y)
      assert.ok(d.elevationY < FLOOR_NAVIGATION_OVERLAY_MIN_Y)
    }
  })
})

describe('Floor Resolver — Exclusão de Decalques em Portas e Validador', () => {
  it('descarta decalques que invadiriam qualquer DoorExclusionZone', () => {
    const board = makeSyntheticBoard({
      cells: [
        { id: 's0', x: 0, y: 0, category: 'street' },
        { id: 'b0', x: 1, y: 0, category: 'building' },
        { id: 's1', x: 0, y: 1, category: 'street' },
        { id: 'b1', x: 1, y: 1, category: 'building' },
      ],
      connections: [
        {
          id: 'c_d1',
          from: 's0',
          to: 'b0',
          kind: 'door',
          passage: 'blocked',
          visibility: 'blocked',
          doorId: 'd1',
          bidirectional: true,
        },
        {
          id: 'c_d2',
          from: 's1',
          to: 'b1',
          kind: 'door',
          passage: 'blocked',
          visibility: 'blocked',
          doorId: 'd2',
          bidirectional: true,
        },
        {
          id: 'c_d3',
          from: 's0',
          to: 's1',
          kind: 'open',
          passage: 'open',
          visibility: 'clear',
          bidirectional: true,
        },
        {
          id: 'c_d4',
          from: 'b0',
          to: 'b1',
          kind: 'door',
          passage: 'blocked',
          visibility: 'blocked',
          doorId: 'd3',
          bidirectional: true,
        },
      ],
      doors: [
        { id: 'd1', state: 'closed', zones: ['s0', 'b0'] },
        { id: 'd2', state: 'closed', zones: ['s1', 'b1'] },
        { id: 'd3', state: 'closed', zones: ['b0', 'b1'] },
      ],
    })

    // Testa múltiplas seeds para garantir zero invasões em larga amostra
    for (let seedOffset = 0; seedOffset < 25; seedOffset++) {
      const plan = resolveBoardFloorPlan({
        missionId: 'door-exclusion-stress',
        assembledBoard: board,
        seedOffset,
      })

      const result = validateFloorPlan(plan, board)
      assert.equal(result.valid, true, JSON.stringify(result.violations))

      const zoneById = new Map(plan.zones.map(z => [z.zoneId, z]))
      for (const decal of plan.decals) {
        const z = zoneById.get(decal.zoneId)!
        for (const ex of plan.doorExclusions) {
          const dist = Math.hypot(
            z.globalX + decal.offsetU - ex.centerGlobalX,
            z.globalY + decal.offsetV - ex.centerGlobalY,
          )
          assert.ok(dist > ex.radiusZones)
        }
      }
    }
  })

  it('detecta violações deliberadas no validateFloorPlan', () => {
    const mission = SCENARIO_CATALOG[0]
    const assembled = assembleBoardGraph(TILE_DEFINITIONS, mission.board.placements)
    const validPlan = resolveBoardFloorPlan({
      missionId: mission.id,
      assembledBoard: assembled,
    })

    assert.equal(validateFloorPlan(validPlan, assembled).valid, true)

    const doorEx = validPlan.doorExclusions[0]
    assert.ok(doorEx, 'Cenário 0 deve possuir ao menos uma porta')
    const zoneNearDoor = validPlan.zones.find(
      z =>
        Math.hypot(z.globalX - doorEx.centerGlobalX, z.globalY - doorEx.centerGlobalY) <= 0.6,
    )!

    const corrupted: BoardFloorPlan = {
      ...validPlan,
      transitions: [
        ...validPlan.transitions,
        {
          ...validPlan.transitions[0],
          maxElevationY: 0.025, // excede limite < 0.02 e duplica edgeKey
        },
      ],
      decals: [
        ...validPlan.decals,
        {
          id: 'bad-decal',
          decalId: 'decal_cracks',
          zoneId: zoneNearDoor.zoneId,
          offsetU: Math.max(-0.35, Math.min(0.35, doorEx.centerGlobalX - zoneNearDoor.globalX)),
          offsetV: Math.max(-0.35, Math.min(0.35, doorEx.centerGlobalY - zoneNearDoor.globalY)),
          scale: 0.35,
          rotationRad: 0,
          opacity: 0.5,
          elevationY: 0.021, // cota inválida
        },
      ],
    }

    const report = validateFloorPlan(corrupted, assembled)
    assert.equal(report.valid, false)
    const codes = new Set(report.violations.map(v => v.code))
    assert.ok(codes.has('DUPLICATE_EDGE_KEY'))
    assert.ok(codes.has('INVALID_TRANSITION_ELEVATION'))
    assert.ok(codes.has('INVALID_DECAL_ELEVATION'))
    assert.ok(codes.has('DECAL_IN_DOOR_EXCLUSION'))
  })

  it('aceita manifesto customizado validado por parseFloorManifest', () => {
    const customManifest: FloorTextureManifest = parseFloorManifest(
      structuredClone(DEFAULT_FLOOR_MANIFEST),
    )
    const assembled = assembleBoardGraph(
      TILE_DEFINITIONS,
      SCENARIO_CATALOG[0].board.placements,
    )
    const plan = resolveBoardFloorPlan({
      missionId: SCENARIO_CATALOG[0].id,
      assembledBoard: assembled,
      manifest: customManifest,
    })
    assert.equal(validateFloorPlan(plan, assembled, customManifest).valid, true)
  })
})

describe('Floor Resolver — Regressão Completa nas 11 Missões Oficiais (Quests 0–10)', () => {
  it('valida 100% das 11 missões do SCENARIO_CATALOG com zero violações', () => {
    assert.equal(SCENARIO_CATALOG.length, 11)

    for (const scenario of SCENARIO_CATALOG) {
      const assembled = assembleBoardGraph(
        TILE_DEFINITIONS,
        scenario.board.placements,
      )
      const plan = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      })

      const validation = validateFloorPlan(plan, assembled)
      assert.equal(
        validation.valid,
        true,
        `Missão ${scenario.number} (${scenario.id}) falhou validação: ${JSON.stringify(validation.violations)}`,
      )

      // Confirma cobertura completa de zonas e portas da missão
      assert.equal(plan.zones.length, Object.keys(assembled.zonesLayout).length)
      const expectedDoors = Object.keys(assembled.graph.doors).length
      assert.equal(
        plan.doorExclusions.length,
        expectedDoors,
        `Missão ${scenario.number}: doorExclusions (${plan.doorExclusions.length}) !== doors (${expectedDoors})`,
      )

      // Confirma determinismo por missão
      const secondRun = resolveBoardFloorPlan({
        missionId: scenario.id,
        assembledBoard: assembled,
      })
      assert.deepEqual(plan, secondRun)
    }
  })
})
