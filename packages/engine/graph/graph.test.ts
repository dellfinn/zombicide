import test from 'node:test'
import assert from 'node:assert/strict'
import { createBoard } from '../board/board.factory.ts'
import { createC06SampleBoard } from '../fixtures/sample-board.ts'
import { openDoor } from '../obstacles/doors.ts'
import { buildAdjacencyList, getAdjacentZoneIds } from './adjacency.ts'
import { findReachableZones, findShortestPath } from './pathfinding.ts'

test('gera adjacência respeitando portão fechado, abertura e parede', () => {
  const board = createC06SampleBoard()

  assert.deepEqual(getAdjacentZoneIds(board, 'A'), ['B'])
  assert.deepEqual(getAdjacentZoneIds(board, 'B'), ['A'])
  assert.deepEqual(getAdjacentZoneIds(board, 'C'), [])

  const opened = openDoor(board, 'c-bc').board
  assert.deepEqual(getAdjacentZoneIds(opened, 'B'), ['A', 'C'])
  assert.deepEqual(getAdjacentZoneIds(opened, 'C'), ['B'])
  // Parede A-C continua fora das arestas navegáveis
  assert.deepEqual(getAdjacentZoneIds(opened, 'A'), ['B'])
})

test('BFS determinístico encontra menor caminho e desempata pelo menor ID', () => {
  const diamond = createBoard({
    id: 'diamond',
    tiles: [
      {
        id: 't1',
        face: 'f1',
        rotation: 0,
        coordinates: { x: 0, y: 0 },
        zoneIds: ['Z0', 'Z1', 'Z2', 'Z3'],
        connectors: [],
      },
    ],
    zones: [
      { id: 'Z0', type: 'street', tileId: 't1', occupants: [] },
      { id: 'Z1', type: 'street', tileId: 't1', occupants: [] },
      { id: 'Z2', type: 'street', tileId: 't1', occupants: [] },
      { id: 'Z3', type: 'street', tileId: 't1', occupants: [] },
    ],
    connections: [
      { id: 'c2', from: 'Z0', to: 'Z2', kind: 'open', direction: 'bidirectional' },
      { id: 'c1', from: 'Z0', to: 'Z1', kind: 'open', direction: 'bidirectional' },
      { id: 'c3', from: 'Z2', to: 'Z3', kind: 'open', direction: 'bidirectional' },
      { id: 'c4', from: 'Z1', to: 'Z3', kind: 'open', direction: 'bidirectional' },
    ],
    obstacles: [],
  })

  const path = findShortestPath(diamond, 'Z0', 'Z3')
  assert.equal(path.reachable, true)
  assert.equal(path.distance, 2)
  assert.deepEqual(path.path, ['Z0', 'Z1', 'Z3'])

  const reachable = findReachableZones(diamond, 'Z0', 1)
  assert.deepEqual(
    reachable.map(item => item.zoneId),
    ['Z1', 'Z2'],
  )
})

test('respeita conexões de mão única e caminhos bloqueados', () => {
  const oneWayBoard = createBoard({
    id: 'one-way',
    tiles: [
      {
        id: 't1',
        face: 'f1',
        rotation: 0,
        coordinates: { x: 0, y: 0 },
        zoneIds: ['A', 'B'],
        connectors: [],
      },
    ],
    zones: [
      { id: 'A', type: 'street', tileId: 't1', occupants: [] },
      { id: 'B', type: 'street', tileId: 't1', occupants: [] },
    ],
    connections: [
      { id: 'c-ab', from: 'A', to: 'B', kind: 'open', direction: 'one_way' },
    ],
    obstacles: [],
  })

  const adj = buildAdjacencyList(oneWayBoard)
  assert.deepEqual(adj['A'].map(e => e.to), ['B'])
  assert.deepEqual(adj['B'], [])
  assert.equal(findShortestPath(oneWayBoard, 'A', 'B').reachable, true)
  assert.equal(findShortestPath(oneWayBoard, 'B', 'A').reachable, false)
})
