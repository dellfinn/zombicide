import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createBoard,
  findConnectionBetween,
  findZone,
  getEntityZone,
  placeEntityInZone,
  removeEntityFromBoard,
} from './board.factory.ts'
import { validateBoard } from './board.validation.ts'
import { createC06SampleBoard } from '../fixtures/sample-board.ts'

test('cria tabuleiro modular serializável com múltiplas zonas por peça física', () => {
  const board = createC06SampleBoard()
  const roundTripped = JSON.parse(JSON.stringify(board))

  assert.deepEqual(roundTripped, board)
  assert.equal(board.tiles.length, 2)
  assert.deepEqual(board.tiles[0].zoneIds, ['A', 'B'])
  assert.equal(findZone(board, 'A')?.tileId, 'tile-1')
  assert.equal(findZone(board, 'B')?.tileId, 'tile-1')
  assert.equal(findZone(board, 'C')?.tileId, 'tile-2')
  assert.equal(findConnectionBetween(board, 'B', 'A')?.id, 'c-ab')
})

test('valida referências inválidas, auto-laços e ocupantes duplicados', () => {
  const validBoard = createC06SampleBoard()
  assert.equal(validateBoard(validBoard).valid, true)

  const invalidBoard = {
    ...validBoard,
    zones: [
      { ...validBoard.zones[0], occupants: ['p1'] },
      { ...validBoard.zones[1], occupants: ['p1'] },
      { ...validBoard.zones[2], tileId: 'tile-inexistente' },
    ],
    connections: [
      ...validBoard.connections,
      {
        id: 'c-self',
        from: 'A',
        to: 'A',
        kind: 'open' as const,
        direction: 'bidirectional' as const,
      },
    ],
  }

  const result = validateBoard(invalidBoard)
  assert.equal(result.valid, false)
  assert.ok(result.errors.some(err => err.includes('múltiplas zonas')))
  assert.ok(result.errors.some(err => err.includes('peça inexistente')))
  assert.ok(result.errors.some(err => err.includes('ela mesma')))
  assert.throws(() => createBoard(invalidBoard))
})

test('posiciona e remove entidades sem mutar o tabuleiro original', () => {
  const board = createC06SampleBoard()
  const placed = placeEntityInZone(board, 'p1', 'A')
  const moved = placeEntityInZone(placed, 'p1', 'B')
  const removed = removeEntityFromBoard(moved, 'p1')

  assert.equal(getEntityZone(board, 'p1'), undefined)
  assert.equal(getEntityZone(placed, 'p1')?.id, 'A')
  assert.equal(getEntityZone(moved, 'p1')?.id, 'B')
  assert.equal(getEntityZone(removed, 'p1'), undefined)
})
