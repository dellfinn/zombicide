import test from 'node:test'
import assert from 'node:assert/strict'
import { createGraph } from '../graph.ts'
import { createNavigationState } from '../movement.ts'
import { openDoor } from '../doors.ts'
import { evaluateLineOfSight, hasLineOfSight } from '../visibility.ts'
import { createSimpleMapInput } from '../fixtures/simple-map.ts'
import { createBlockedMapInput } from '../fixtures/blocked-map.ts'
import {
  createComplexMapInput,
  createWeightedMapInput,
} from '../fixtures/complex-map.ts'

test('separa visibilidade de passagem: grade permite visão sem passagem e escada permite passagem sem visão', () => {
  const blockedGraph = createGraph(createBlockedMapInput())
  // Grade E-F: passagem bloqueada, visibilidade livre
  assert.equal(hasLineOfSight(blockedGraph, 'E', 'F'), true)
  assert.equal(hasLineOfSight(blockedGraph, 'F', 'E'), true)

  // Parede A-B bloqueia visão
  const wallLos = evaluateLineOfSight(blockedGraph, 'A', 'B')
  assert.equal(wallLos.visible, false)

  // Escada B-F no weighted map: passagem livre, visibilidade bloqueada
  const weightedGraph = createGraph(createWeightedMapInput())
  assert.equal(hasLineOfSight(weightedGraph, 'B', 'F', { maxRange: 1 }), false)
})

test('parede e porta fechada bloqueiam visão; abrir porta libera visão mantendo parede bloqueada', () => {
  const graph = createGraph(createSimpleMapInput())

  // A vê B, mas não vê C (parede A-C e porta fechada B-C)
  assert.equal(hasLineOfSight(graph, 'A', 'B'), true)
  assert.equal(hasLineOfSight(graph, 'A', 'C'), false)
  assert.equal(hasLineOfSight(graph, 'B', 'C'), false)

  // Abrir porta B-C libera visão entre B e C e também A -> B -> C em linha reta (leste)
  const state = createNavigationState({
    graph,
    activePlayerId: 'p1',
    revision: 0,
    entities: [
      { id: 'hero', zoneId: 'B', actionsRemaining: 2, controllerId: 'p1' },
    ],
  })
  const opened = openDoor(state, {
    entityId: 'hero',
    doorId: 'door-bc',
    playerId: 'p1',
    expectedRevision: 0,
  })
  assert.equal(opened.ok, true)

  assert.equal(hasLineOfSight(opened.state.graph, 'B', 'C'), true)
  assert.equal(
    hasLineOfSight(opened.state.graph, 'A', 'C', { requireStraightDirection: true }),
    true,
  )
  // A ligação direta A-C (parede) continua bloqueada para visão
  assert.equal(opened.state.graph.connections['conn-ac'].visibility, 'blocked')
})

test('respeita alcance máximo, direção reta e obstáculos configuráveis na linha de visão', () => {
  const graph = createGraph(createComplexMapInput())

  // A -> B -> C é linha reta para leste (alcance 2)
  assert.equal(
    hasLineOfSight(graph, 'A', 'C', { maxRange: 2, requireStraightDirection: true }),
    true,
  )
  assert.equal(
    hasLineOfSight(graph, 'A', 'C', { maxRange: 1, requireStraightDirection: true }),
    false,
  )

  // A -> E faz curva (A->B->E ou A->D->E): bloqueado se requireStraightDirection = true
  assert.equal(
    hasLineOfSight(graph, 'A', 'E', { requireStraightDirection: true }),
    false,
  )
  // Sem restrição de linha reta, A alcança E com visão livre
  assert.equal(
    hasLineOfSight(graph, 'A', 'E', { requireStraightDirection: false }),
    true,
  )

  // Obstáculo intermediário (fumaça/bloqueio na zona B) bloqueia visão A -> C
  assert.equal(
    hasLineOfSight(graph, 'A', 'C', {
      requireStraightDirection: true,
      blockedZoneIds: ['B'],
    }),
    false,
  )

  // Mesma zona sempre tem linha de visão com distância 0
  const selfLos = evaluateLineOfSight(graph, 'A', 'A')
  assert.equal(selfLos.visible, true)
  assert.equal(selfLos.distance, 0)
  assert.deepEqual(selfLos.path, ['A'])
})
