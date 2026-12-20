// @ts-nocheck
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  assembledLayoutToZoneBounds,
  domainTileToWorldCenter,
  domainZoneToWorldBounds,
  isPointerDrag,
  pointInZoneBounds,
  pointerNDCToScreen,
  quarterTurnToRadians,
  rotateTextureUV,
  screenToPointerNDC,
  textureUVToWorld,
  worldToDomainTile,
  worldToTextureUV,
} from '../coordinates.ts'
import {
  createNavigationIntentController,
  createRejectionFeedback,
} from '../intents.ts'
import {
  createConfirmedMovementTrack,
  hasConfirmedZoneChanged,
  sampleMovementTrack,
  sampleMovementTrackInto,
} from '../interpolation.ts'
import { projectNavigationOverlays } from '../projection.ts'
import { NavigationResourcePool } from '../resources.ts'
import {
  DEFAULT_NAVIGATION_THEME,
  getAccessibilityCue,
  mergeNavigationTheme,
} from '../theme.ts'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  NAVIGATION_LAYER_Y,
  REFERENCE_TILE_SIZE,
} from '../types.ts'

const boardEngine = await import(
  new URL('../../../../../../packages/engine/board/index.ts', import.meta.url).href
)
const navEngine = await import(
  new URL('../../../../../../packages/engine/navigation/index.ts', import.meta.url).href
)
const viewEngine = await import(
  new URL('../../../../../../packages/engine/view/index.ts', import.meta.url).href
)

const { assembleBoardGraph } = boardEngine
const {
  createGraph,
  createNavigationState,
  evaluateLineOfSight,
  findShortestPath,
  moveEntity,
  NAVIGATION_ERROR_CODES,
} = navEngine
const { explainCommandRejection, projectBoardView } = viewEngine

test('Contrato 3D e conversão entre domínio, textura (UV), mundo 3D e ponteiro', () => {
  assert.equal(REFERENCE_TILE_SIZE, 5)
  assert.ok(DEFAULT_TILE_SIZE > 0)
  assert.equal(DEFAULT_TILE_THICKNESS, 0.16)

  // Todas as camadas de navegação permanecem em Y ∈ [0.02, 0.06]
  for (const y of Object.values(NAVIGATION_LAYER_Y)) {
    assert.ok(y >= 0.02 && y <= 0.06, `Camada Y fora do intervalo [0.02, 0.06]: ${y}`)
  }

  // Rotação QuarterTurn -> radianos Three.js (-(rotation * Math.PI) / 180)
  assert.equal(quarterTurnToRadians(0), 0)
  assert.ok(Math.abs(quarterTurnToRadians(90) - -Math.PI / 2) < 1e-9)
  assert.ok(Math.abs(quarterTurnToRadians(180) - -Math.PI) < 1e-9)
  assert.ok(Math.abs(quarterTurnToRadians(270) - (-3 * Math.PI) / 2) < 1e-9)

  // Grade 3x3 centrada em (0, 0, 0) com DEFAULT_TILE_SIZE = 5
  const spec = { cols: 3, rows: 3, tileSize: 5 }
  assert.deepEqual(domainTileToWorldCenter({ col: 0, row: 0 }, spec), [-5, 0, -5])
  assert.deepEqual(domainTileToWorldCenter({ col: 1, row: 1 }, spec), [0, 0, 0])
  assert.deepEqual(domainTileToWorldCenter({ col: 2, row: 2 }, spec), [5, 0, 5])

  assert.deepEqual(worldToDomainTile([0, 0, 0], spec), { col: 1, row: 1 })
  assert.deepEqual(worldToDomainTile([-4.9, 0, -4.9], spec), { col: 0, row: 0 })
  assert.equal(worldToDomainTile([100, 0, 100], spec), null)

  // Sub-zona 2x2 com rotação 90° e polígono hit-test
  const bounds = domainZoneToWorldBounds(
    { zoneId: 'z-sub', tileId: 't-1', col: 1, row: 1, localX: 0, localY: 0, gridSize: 2, rotation: 90 },
    spec,
  )
  // (0, 0) em 2x2 rotacionado 90° horário -> (1, 0) -> (+1.25, 0, -1.25)
  assert.deepEqual(bounds.center, [1.25, 0, -1.25])
  assert.equal(bounds.width, 2.5)
  assert.equal(bounds.depth, 2.5)
  assert.equal(pointInZoneBounds([1.25, 0, -1.25], bounds), true)
  assert.equal(pointInZoneBounds([-1.25, 0, 1.25], bounds), false)

  // Conversão UV <-> Mundo com rotação 90°
  const uv = { u: 0.25, v: 0.75 }
  const rotUv = rotateTextureUV(uv, 90)
  assert.ok(Math.abs(rotUv.u - 0.25) < 1e-9)
  assert.ok(Math.abs(rotUv.v - 0.25) < 1e-9)

  const worldPt = textureUVToWorld(uv, [0, 0, 0], 5, 90, 0.03)
  assert.equal(worldPt[1], 0.03)
  const roundTripUv = worldToTextureUV(worldPt, [0, 0, 0], 5, 90)
  assert.ok(Math.abs(roundTripUv.u - uv.u) < 1e-9)
  assert.ok(Math.abs(roundTripUv.v - uv.v) < 1e-9)

  // Conversão Ponteiro (Screen <-> NDC) e filtro de arraste da câmera (C02)
  const viewport = { left: 100, top: 50, width: 800, height: 600 }
  const centerNdc = screenToPointerNDC({ x: 500, y: 350 }, viewport)
  assert.deepEqual(centerNdc, { x: 0, y: 0 })
  const backToScreen = pointerNDCToScreen(centerNdc, viewport)
  assert.deepEqual(backToScreen, { x: 500, y: 350 })

  const topLeftNdc = screenToPointerNDC({ x: 100, y: 50 }, viewport)
  assert.deepEqual(topLeftNdc, { x: -1, y: 1 })

  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 12, y: 12 }, 5), false)
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 16, y: 10 }, 5), true)
})

test('Integração com assembleBoardGraph de packages/engine/board gera ZoneWorldBounds coerentes', () => {
  const tileDef = {
    id: 'tile-2x2',
    face: '1R',
    gridSize: 2,
    zones: [
      { localId: 'nw', category: 'street', x: 0, y: 0 },
      { localId: 'ne', category: 'street', x: 1, y: 0 },
      { localId: 'sw', category: 'building', x: 0, y: 1 },
      { localId: 'se', category: 'building', x: 1, y: 1 },
    ],
    connections: [
      { localId: 'c1', fromLocalZoneId: 'nw', toLocalZoneId: 'ne', kind: 'open', passage: 'open', visibility: 'clear' },
    ],
    edgeConnectors: [],
  }
  const placed = [{ tileInstanceId: 't0', tileDefId: 'tile-2x2', col: 0, row: 0, rotation: 0 }]
  const assembled = assembleBoardGraph({ 'tile-2x2': tileDef }, placed)
  const boundsMap = assembledLayoutToZoneBounds(
    assembled.zonesLayout,
    placed,
    { 'tile-2x2': tileDef },
    { cols: 1, rows: 1, tileSize: 5 },
  )

  assert.equal(Object.keys(boundsMap).length, 4)
  assert.deepEqual(boundsMap['t0:nw'].center, [-1.25, 0, -1.25])
  assert.deepEqual(boundsMap['t0:se'].center, [1.25, 0, 1.25])
})

test('Projeção de BoardViewModel, PathResult e LineOfSightResult para overlays acessíveis', () => {
  const graph = createGraph({
    zones: [
      { id: 'z1', tileId: 't1', category: 'street' },
      { id: 'z2', tileId: 't2', category: 'building' },
      { id: 'z3', tileId: 't3', category: 'vault' },
    ],
    connections: [
      {
        id: 'c12',
        from: 'z1',
        to: 'z2',
        kind: 'open',
        passage: 'open',
        visibility: 'clear',
        direction: 'east',
        cost: 1,
      },
      {
        id: 'c23',
        from: 'z2',
        to: 'z3',
        kind: 'door',
        passage: 'blocked',
        visibility: 'blocked',
        doorId: 'door-1',
        direction: 'east',
        cost: 1,
      },
    ],
    doors: [{ id: 'door-1', state: 'closed', zones: ['z2', 'z3'] }],
  })

  const navState = createNavigationState({
    graph,
    activePlayerId: 'p1',
    entities: [
      { id: 'hero-1', zoneId: 'z1', actionsRemaining: 3, controllerId: 'p1' },
      { id: 'hero-2', zoneId: 'z2', actionsRemaining: 3, controllerId: 'p2' },
    ],
  })

  const boardView = projectBoardView({
    navigation: navState,
    activeEntityId: 'hero-1',
    selectedZoneId: 'z1',
    enemies: [{ id: 'zom-1', type: 'walker', zoneId: 'z2', health: 1 }],
  })

  const spec = { cols: 3, rows: 1, tileSize: 5 }
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: 'z1', tileId: 't1', col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: 'z2', tileId: 't2', col: 1, row: 0 }, spec),
    z3: domainZoneToWorldBounds({ zoneId: 'z3', tileId: 't3', col: 2, row: 0 }, spec),
  }

  const pathPreview = findShortestPath(graph, 'z1', 'z2')
  const losBlocked = evaluateLineOfSight(graph, 'z1', 'z3')

  const customTheme = mergeNavigationTheme({
    colors: { allowed: '#2ea043' },
  })
  assert.equal(customTheme.colors.allowed, '#2ea043')
  assert.equal(DEFAULT_NAVIGATION_THEME.colors.allowed, '#3fa35b')

  const visual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    hoveredZoneId: 'z3',
    selectedEntityId: 'hero-1',
    rangeZoneIds: ['z1', 'z2'],
    movementCosts: { z2: 1 },
    pathPreview,
    lineOfSight: losBlocked,
    theme: customTheme,
  })

  // z1 selecionada -> azul + símbolo diamond
  const vz1 = visual.zones.find(z => z.zoneId === 'z1')
  assert.ok(vz1)
  assert.equal(vz1.role, 'selected')
  assert.equal(vz1.color, customTheme.colors.selected)
  assert.equal(vz1.cue.symbol, 'diamond')

  // z2 no caminho e acessível + aglomeração (hero-2 + zom-1 = 2 peças)
  const vz2 = visual.zones.find(z => z.zoneId === 'z2')
  assert.ok(vz2)
  assert.equal(vz2.isAccessibleDestination, true)
  assert.equal(vz2.isOnPath, true)
  assert.equal(vz2.movementCost, 1)
  assert.equal(vz2.isCrowded, true)
  assert.equal(vz2.crowdBadge, '2 peças')

  // z3 em hover -> branco (inspect) + símbolo ring
  const vz3 = visual.zones.find(z => z.zoneId === 'z3')
  assert.ok(vz3)
  assert.equal(vz3.role, 'inspect')
  assert.equal(vz3.color, customTheme.colors.inspect)
  assert.equal(vz3.cue.symbol, 'ring')

  // Porta fechada em amarelo no ponto médio entre z2 (x=0) e z3 (x=5) -> x=2.5, Y ∈ [0.02, 0.06]
  assert.equal(visual.doors.length, 1)
  const door = visual.doors[0]
  assert.equal(door.doorId, 'door-1')
  assert.equal(door.actionable, true)
  assert.equal(door.color, customTheme.colors.interaction)
  assert.equal(door.cue.symbol, 'gate')
  assert.equal(door.position[0], 2.5)
  assert.ok(door.position[1] >= 0.02 && door.position[1] <= 0.06)

  // Caminho e Linha de Visão bloqueada
  assert.ok(visual.path)
  assert.equal(visual.path.reachable, true)
  assert.equal(visual.path.totalCost, 1)
  assert.equal(visual.path.points.length, 2)
  assert.ok(visual.path.points[0][1] >= 0.02 && visual.path.points[0][1] <= 0.06)

  assert.ok(visual.lineOfSight)
  assert.equal(visual.lineOfSight.visible, false)
  assert.equal(visual.lineOfSight.cue.symbol, 'eye-off')
  assert.ok(visual.lineOfSight.blockedPoint)
  assert.equal(getAccessibilityCue('allowed').glyph, '✓')
})

test('Emissão de NavigationIntent (move / open_door) não muta estado definitivo local', () => {
  const graph = createGraph({
    zones: [
      { id: 'z1', tileId: 't1', category: 'street' },
      { id: 'z2', tileId: 't2', category: 'building' },
    ],
    connections: [
      {
        id: 'c12',
        from: 'z1',
        to: 'z2',
        kind: 'door',
        passage: 'blocked',
        visibility: 'blocked',
        doorId: 'door-1',
      },
    ],
    doors: [{ id: 'door-1', state: 'closed', zones: ['z1', 'z2'] }],
  })

  const confirmedState = createNavigationState({
    graph,
    activePlayerId: 'p1',
    entities: [{ id: 'hero-1', zoneId: 'z1', actionsRemaining: 2, controllerId: 'p1' }],
  })

  const emitted = []
  const controller = createNavigationIntentController({
    emitter: {
      emit(intent) {
        emitted.push(intent)
      },
    },
    explainRejection: explainCommandRejection,
    now: () => 1000,
  })

  const moveIntent = controller.requestMove('hero-1', 'z2', 'p1')
  const openDoorIntent = controller.requestOpenDoor('hero-1', 'door-1', 'p1')

  assert.equal(emitted.length, 2)
  assert.equal(moveIntent.kind, 'move')
  assert.equal(moveIntent.targetZoneId, 'z2')
  assert.equal(openDoorIntent.kind, 'open_door')
  assert.equal(openDoorIntent.doorId, 'door-1')
  assert.equal(controller.getPendingIntents().length, 2)

  // Estado definitivo local permanece intacto até confirmação do servidor
  assert.equal(confirmedState.entities['hero-1'].zoneId, 'z1')
  assert.equal(confirmedState.graph.doors['door-1'].state, 'closed')

  controller.acknowledgeCommand(openDoorIntent.commandId)
  assert.equal(controller.getPendingIntents().length, 1)
})

test('Recusa de movimento produz feedback acessível reutilizando explainCommandRejection', () => {
  const graph = createGraph({
    zones: [
      { id: 'z1', tileId: 't1', category: 'street' },
      { id: 'z2', tileId: 't2', category: 'building' },
    ],
    connections: [
      {
        id: 'c12',
        from: 'z1',
        to: 'z2',
        kind: 'door',
        passage: 'blocked',
        visibility: 'blocked',
        doorId: 'door-1',
      },
    ],
    doors: [{ id: 'door-1', state: 'closed', zones: ['z1', 'z2'] }],
  })

  const state = createNavigationState({
    graph,
    activePlayerId: 'p1',
    entities: [{ id: 'hero-1', zoneId: 'z1', actionsRemaining: 1, controllerId: 'p1' }],
  })

  // Tenta atravessar porta fechada no motor real (C06)
  const closedResult = moveEntity(state, {
    entityId: 'hero-1',
    targetZoneId: 'z2',
    playerId: 'p1',
  })
  assert.equal(closedResult.ok, false)
  assert.equal(closedResult.errorCode, NAVIGATION_ERROR_CODES.DOOR_CLOSED)

  const controller = createNavigationIntentController({
    emitter: { emit() {} },
    explainRejection: explainCommandRejection,
    now: () => 2000,
  })

  const doorFeedback = controller.handleRejection({
    code: closedResult.errorCode,
    entityId: 'hero-1',
    targetZoneId: 'z2',
    doorId: 'door-1',
  })

  assert.equal(
    doorFeedback.message,
    explainCommandRejection(NAVIGATION_ERROR_CODES.DOOR_CLOSED),
  )
  assert.equal(doorFeedback.cue.symbol, 'gate')
  assert.equal(doorFeedback.ariaLive, 'assertive')
  assert.equal(controller.getLastRejection()?.code, NAVIGATION_ERROR_CODES.DOOR_CLOSED)

  // Recusa por saldo insuficiente de ações
  const noActionsFeedback = createRejectionFeedback(
    {
      code: NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS,
      entityId: 'hero-1',
      targetZoneId: 'z2',
      timestamp: 2050,
    },
    { explainRejection: explainCommandRejection },
  )

  assert.equal(
    noActionsFeedback.message,
    explainCommandRejection(NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS),
  )
  assert.equal(noActionsFeedback.cue.symbol, 'cross')
  assert.equal(noActionsFeedback.color, DEFAULT_NAVIGATION_THEME.colors.blocked)
})

test('Interpolação visual ocorre apenas entre posições confirmadas e pousa em Y = 0', () => {
  const spec = { cols: 2, rows: 1, tileSize: 5 }
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: 'z1', tileId: 't1', col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: 'z2', tileId: 't2', col: 1, row: 0 }, spec),
  }

  assert.equal(hasConfirmedZoneChanged('z1', 'z1'), false)
  assert.equal(hasConfirmedZoneChanged('z1', 'z2'), true)

  const sameZoneTrack = createConfirmedMovementTrack({
    entityId: 'hero-1',
    fromZoneId: 'z1',
    toZoneId: 'z1',
    zoneBounds,
    confirmedRevision: 1,
    startedAtMs: 0,
  })
  assert.equal(sameZoneTrack, null)

  const track = createConfirmedMovementTrack({
    entityId: 'hero-1',
    fromZoneId: 'z1',
    toZoneId: 'z2',
    zoneBounds,
    confirmedRevision: 2,
    startedAtMs: 100,
    durationMs: 200,
    arcHeight: 0.2,
  })
  assert.ok(track)

  const startPose = sampleMovementTrack(track, 100)
  assert.deepEqual(startPose.position, [-2.5, 0, 0])
  assert.equal(startPose.done, false)

  const midPose = sampleMovementTrack(track, 200)
  assert.ok(midPose.position[0] > -2.5 && midPose.position[0] < 2.5)
  assert.ok(midPose.position[1] > 0)
  assert.equal(midPose.done, false)

  const out = { x: 0, y: 0, z: 0 }
  const done = sampleMovementTrackInto(track, 300, out)
  assert.equal(done, true)
  assert.deepEqual(out, { x: 2.5, y: 0, z: 0 })
})

test('Salas atrás de portas fechadas não recebem amarelo global e exibem véu escuro quando sombreadas', () => {
  const graph = createGraph({
    zones: [
      { id: 'z1', tileId: 't1', category: 'street' },
      { id: 'z2', tileId: 't2', category: 'building' },
      { id: 'z3', tileId: 't3', category: 'vault' },
    ],
    connections: [
      {
        id: 'c12',
        from: 'z1',
        to: 'z2',
        kind: 'door',
        passage: 'blocked',
        visibility: 'blocked',
        doorId: 'door-1',
      },
      {
        id: 'c23',
        from: 'z2',
        to: 'z3',
        kind: 'open',
        passage: 'open',
        visibility: 'clear',
      },
    ],
    doors: [{ id: 'door-1', state: 'closed', zones: ['z1', 'z2'] }],
  })

  const navState = createNavigationState({
    graph,
    activePlayerId: 'p1',
    entities: [{ id: 'hero-1', zoneId: 'z1', actionsRemaining: 3, controllerId: 'p1' }],
  })

  const boardView = projectBoardView({
    navigation: navState,
    activeEntityId: 'hero-1',
    selectedZoneId: null,
  })

  const spec = { cols: 3, rows: 1, tileSize: 5 }
  const zoneBounds = {
    z1: domainZoneToWorldBounds({ zoneId: 'z1', tileId: 't1', col: 0, row: 0 }, spec),
    z2: domainZoneToWorldBounds({ zoneId: 'z2', tileId: 't2', col: 1, row: 0 }, spec),
    z3: domainZoneToWorldBounds({ zoneId: 'z3', tileId: 't3', col: 2, row: 0 }, spec),
  }

  const shroudedVisual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    shroudedZoneIds: ['z2', 'z3'],
  })

  const vz2 = shroudedVisual.zones.find(z => z.zoneId === 'z2')
  const vz3 = shroudedVisual.zones.find(z => z.zoneId === 'z3')
  assert.ok(vz2 && vz3)
  assert.equal(vz2.role, 'neutral')
  assert.equal(vz2.isShrouded, true)
  assert.equal(vz2.color, '#09080b')
  assert.equal(vz2.fillOpacity, 0.38)
  assert.equal(vz3.isShrouded, true)
  assert.equal(vz3.fillOpacity, 0.38)

  // Ao abrir a porta (removendo das zonas sombreadas), o véu desaparece
  const clearedVisual = projectNavigationOverlays({
    boardView,
    zoneBounds,
    shroudedZoneIds: [],
  })
  const vz2Cleared = clearedVisual.zones.find(z => z.zoneId === 'z2')
  assert.ok(vz2Cleared)
  assert.equal(vz2Cleared.isShrouded, false)
  assert.equal(vz2Cleared.fillOpacity, 0)
})

test('Regressão: getZoneFrameGeometry gera moldura plana única em Y = 0 sem sobreposição de cantos', () => {
  const pool = new NavigationResourcePool()
  const frame = pool.getZoneFrameGeometry(2.3, 2.3, 0.06)
  frame.computeBoundingBox()
  assert.ok(frame.boundingBox)
  assert.ok(Math.abs(frame.boundingBox.min.y) < 1e-6, 'Moldura deve permanecer estritamente plana em Y = 0')
  assert.ok(Math.abs(frame.boundingBox.max.y) < 1e-6, 'Moldura não deve ter espessura vertical sujeita a z-fighting')
  assert.ok(Math.abs(frame.boundingBox.max.x - frame.boundingBox.min.x - 2.3) < 1e-5)
  assert.ok(Math.abs(frame.boundingBox.max.z - frame.boundingBox.min.z - 2.3) < 1e-5)

  const cached = pool.getZoneFrameGeometry(2.3, 2.3, 0.06)
  assert.equal(cached, frame)

  const clamped = pool.getZoneFrameGeometry(0.4, 0.4, 5)
  clamped.computeBoundingBox()
  assert.ok(clamped.boundingBox)
  assert.ok(Math.abs(clamped.boundingBox.max.x - clamped.boundingBox.min.x - 0.4) < 1e-5)

  pool.dispose()
  assert.equal(pool.getStats().disposed, true)
  assert.equal(pool.getStats().geometries, 0)
})
