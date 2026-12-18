import test from 'node:test'
import assert from 'node:assert/strict'
import { createC06SampleBoard } from '../fixtures/sample-board.ts'
import { openDoor } from '../obstacles/doors.ts'
import {
  checkVisibility,
  getVisibleZoneIds,
  hasLineOfSight,
} from './visibility.ts'

test('parede e portão fechado bloqueiam visão; abrir portão libera visão nos dois sentidos', () => {
  const board = createC06SampleBoard()

  assert.equal(hasLineOfSight(board, 'A', 'B'), true)
  assert.equal(hasLineOfSight(board, 'B', 'C'), false)
  assert.equal(hasLineOfSight(board, 'A', 'C'), false)
  assert.deepEqual(getVisibleZoneIds(board, 'A'), ['A', 'B'])

  const opened = openDoor(board, 'c-bc').board
  assert.equal(hasLineOfSight(opened, 'B', 'C'), true)
  assert.equal(hasLineOfSight(opened, 'C', 'B'), true)

  // A consegue ver C apenas dando a volta por B (distância 2), nunca diretamente pela parede A-C (distância 1)
  const directCheck = checkVisibility(opened, 'A', 'C', 1)
  assert.equal(directCheck.visible, false)
  assert.equal(directCheck.distance, 2)
  assert.deepEqual(directCheck.path, ['A', 'B', 'C'])
})
