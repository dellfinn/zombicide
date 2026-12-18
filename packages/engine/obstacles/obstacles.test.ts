import test from 'node:test'
import assert from 'node:assert/strict'
import { createC06SampleBoard } from '../fixtures/sample-board.ts'
import { findConnection } from '../board/board.factory.ts'
import { closeDoor, openDoor } from './doors.ts'
import {
  blocksMovement,
  blocksSight,
  getConnectionEffectiveState,
} from './walls.ts'

test('portão fechado bloqueia movimento e visão; ao abrir libera ambos os sentidos', () => {
  const board = createC06SampleBoard()
  const doorConn = findConnection(board, 'c-bc')!
  const wallConn = findConnection(board, 'c-ac')!

  assert.equal(getConnectionEffectiveState(board, doorConn), 'closed')
  assert.equal(blocksMovement(board, doorConn), true)
  assert.equal(blocksSight(board, doorConn), true)

  const opened = openDoor(board, 'c-bc')
  assert.equal(opened.ok, true)
  assert.equal(getConnectionEffectiveState(opened.board, doorConn), 'open')
  assert.equal(blocksMovement(opened.board, doorConn), false)
  assert.equal(blocksSight(opened.board, doorConn), false)

  // Original permanece imutável
  assert.equal(blocksMovement(board, doorConn), true)

  // Parede continua bloqueando movimento e visão
  assert.equal(blocksMovement(opened.board, wallConn), true)
  assert.equal(blocksSight(opened.board, wallConn), true)
})

test('recusa abrir portão já aberto, parede ou obstáculo inexistente', () => {
  const board = createC06SampleBoard()
  const opened = openDoor(board, 'obs-door-bc')
  assert.equal(opened.ok, true)

  const openAgain = openDoor(opened.board, 'obs-door-bc')
  assert.equal(openAgain.ok, false)
  assert.equal(openAgain.errorCode, 'DOOR_ALREADY_OPEN')

  const openWall = openDoor(board, 'c-ac')
  assert.equal(openWall.ok, false)
  assert.equal(openWall.errorCode, 'NOT_A_DOOR')

  const missing = openDoor(board, 'c-inexistente')
  assert.equal(missing.ok, false)
  assert.equal(missing.errorCode, 'DOOR_NOT_FOUND')

  const closed = closeDoor(opened.board, 'c-bc')
  assert.equal(closed.ok, true)
  assert.equal(
    blocksMovement(closed.board, findConnection(closed.board, 'c-bc')!),
    true,
  )
})
