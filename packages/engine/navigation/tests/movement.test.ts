import test from 'node:test'
import assert from 'node:assert/strict'
import { createGraph } from '../graph.ts'
import {
  createNavigationState,
  getMovementCost,
  canMove,
  moveEntity,
} from '../movement.ts'
import { NAVIGATION_ERROR_CODES } from '../errors.ts'
import { createSimpleMapInput } from '../fixtures/simple-map.ts'
import { createComplexMapInput } from '../fixtures/complex-map.ts'

test('move entidade entre zonas conectadas consumindo ação, incrementando revisão e emitindo evento', () => {
  const graph = createGraph(createSimpleMapInput())
  const initialState = createNavigationState({
    graph,
    activePlayerId: 'player-1',
    revision: 0,
    entities: [
      { id: 'hero-1', zoneId: 'A', actionsRemaining: 3, controllerId: 'player-1' },
    ],
  })

  const command = {
    commandId: 'cmd-1',
    entityId: 'hero-1',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 0,
  }

  assert.equal(canMove(initialState, command).valid, true)

  const result = moveEntity(initialState, command)
  assert.equal(result.ok, true)
  assert.equal(result.costApplied, 1)
  assert.equal(result.state.entities['hero-1'].zoneId, 'B')
  assert.equal(result.state.entities['hero-1'].actionsRemaining, 2)
  assert.equal(result.state.revision, 1)
  assert.equal(result.events.length, 1)
  assert.deepEqual(result.events[0], {
    type: 'ENTITY_MOVED',
    entityId: 'hero-1',
    playerId: 'player-1',
    fromZoneId: 'A',
    toZoneId: 'B',
    cost: 1,
    revision: 1,
  })

  // Imutabilidade: o estado original permanece intacto
  assert.equal(initialState.entities['hero-1'].zoneId, 'A')
  assert.equal(initialState.entities['hero-1'].actionsRemaining, 3)
  assert.equal(initialState.revision, 0)
})

test('recusa movimento bloqueado por parede ou porta fechada sem consumir ação nem alterar estado', () => {
  const graph = createGraph(createSimpleMapInput())
  const stateAtA = createNavigationState({
    graph,
    activePlayerId: 'player-1',
    revision: 4,
    entities: [
      { id: 'hero-1', zoneId: 'A', actionsRemaining: 2, controllerId: 'player-1' },
    ],
  })

  // Parede A-C
  const wallAttempt = moveEntity(stateAtA, {
    entityId: 'hero-1',
    targetZoneId: 'C',
    playerId: 'player-1',
    expectedRevision: 4,
  })
  assert.equal(wallAttempt.ok, false)
  assert.equal(wallAttempt.errorCode, NAVIGATION_ERROR_CODES.PATH_BLOCKED)
  assert.equal(wallAttempt.costApplied, 0)
  assert.deepEqual(wallAttempt.state, stateAtA)
  assert.equal(wallAttempt.events[0]?.type, 'MOVEMENT_REJECTED')

  // Mover para B e tentar atravessar portão fechado B-C
  const movedToB = moveEntity(stateAtA, {
    entityId: 'hero-1',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 4,
  })
  assert.equal(movedToB.ok, true)

  const doorAttempt = moveEntity(movedToB.state, {
    entityId: 'hero-1',
    targetZoneId: 'C',
    playerId: 'player-1',
    expectedRevision: movedToB.state.revision,
  })
  assert.equal(doorAttempt.ok, false)
  assert.equal(doorAttempt.errorCode, NAVIGATION_ERROR_CODES.DOOR_CLOSED)
  assert.equal(doorAttempt.costApplied, 0)
  assert.deepEqual(doorAttempt.state, movedToB.state)
  assert.equal(doorAttempt.state.entities['hero-1'].zoneId, 'B')
  assert.equal(doorAttempt.state.entities['hero-1'].actionsRemaining, 1)
  assert.equal(doorAttempt.state.revision, 5)
})

test('recusa movimento para destino inexistente, não adjacente ou mesma zona preservando estado', () => {
  const graph = createGraph(createComplexMapInput())
  const state = createNavigationState({
    graph,
    activePlayerId: 'p1',
    revision: 0,
    entities: [
      { id: 'e1', zoneId: 'A', actionsRemaining: 3, controllerId: 'p1' },
    ],
  })

  const invalidZone = moveEntity(state, {
    entityId: 'e1',
    targetZoneId: 'NOPE',
    playerId: 'p1',
    expectedRevision: 0,
  })
  assert.equal(invalidZone.ok, false)
  assert.equal(invalidZone.errorCode, NAVIGATION_ERROR_CODES.INVALID_ZONE)
  assert.deepEqual(invalidZone.state, state)

  const notAdjacent = moveEntity(state, {
    entityId: 'e1',
    targetZoneId: 'F',
    playerId: 'p1',
    expectedRevision: 0,
  })
  assert.equal(notAdjacent.ok, false)
  assert.equal(notAdjacent.errorCode, NAVIGATION_ERROR_CODES.NOT_ADJACENT)
  assert.deepEqual(notAdjacent.state, state)

  const sameZone = moveEntity(state, {
    entityId: 'e1',
    targetZoneId: 'A',
    playerId: 'p1',
    expectedRevision: 0,
  })
  assert.equal(sameZone.ok, false)
  assert.equal(sameZone.errorCode, NAVIGATION_ERROR_CODES.SAME_ZONE)
  assert.deepEqual(sameZone.state, state)
})

test('suporta política configurável de custo de movimento e recusa saldo insuficiente', () => {
  const graph = createGraph(createSimpleMapInput())
  const state = createNavigationState({
    graph,
    activePlayerId: 'p1',
    revision: 0,
    entities: [
      { id: 'e1', zoneId: 'A', actionsRemaining: 2, controllerId: 'p1' },
    ],
  })

  const heavyCostPolicy = () => 3
  const conn = graph.connections['conn-ab']
  assert.equal(getMovementCost(state, state.entities['e1'], conn, heavyCostPolicy), 3)

  const rejected = moveEntity(
    state,
    {
      entityId: 'e1',
      targetZoneId: 'B',
      playerId: 'p1',
      expectedRevision: 0,
    },
    { costPolicy: heavyCostPolicy },
  )
  assert.equal(rejected.ok, false)
  assert.equal(rejected.errorCode, NAVIGATION_ERROR_CODES.INSUFFICIENT_ACTIONS)
  assert.deepEqual(rejected.state, state)

  const exactCostPolicy = () => 2
  const accepted = moveEntity(
    state,
    {
      entityId: 'e1',
      targetZoneId: 'B',
      playerId: 'p1',
      expectedRevision: 0,
    },
    { costPolicy: exactCostPolicy },
  )
  assert.equal(accepted.ok, true)
  assert.equal(accepted.costApplied, 2)
  assert.equal(accepted.state.entities['e1'].actionsRemaining, 0)
})
