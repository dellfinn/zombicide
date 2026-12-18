import test from 'node:test'
import assert from 'node:assert/strict'
import { getEntityZone, placeEntityInZone } from '../board/board.factory.ts'
import { createC06SampleBoard } from '../fixtures/sample-board.ts'
import {
  listAccessibleDestinations,
  moveEntity,
  openDoorForEntity,
} from './movement.service.ts'

test('fluxo completo C06: A -> B livre, bloqueio em B -> C fechado, abertura B-C nos dois sentidos e parede A-C bloqueada', () => {
  const initial = placeEntityInZone(createC06SampleBoard(), 'hero-1', 'A')

  // Em A: apenas B é acessível (parede A-C bloqueia)
  assert.deepEqual(listAccessibleDestinations(initial, 'hero-1'), ['B'])

  // Tentar atravessar parede A -> C falha sem alterar estado
  const wallAttempt = moveEntity(initial, 'hero-1', 'C')
  assert.equal(wallAttempt.ok, false)
  assert.equal(wallAttempt.errorCode, 'WALL_BLOCKING')
  assert.equal(getEntityZone(wallAttempt.board, 'hero-1')?.id, 'A')

  // Mover A -> B pela passagem livre
  const toB = moveEntity(initial, 'hero-1', 'B')
  assert.equal(toB.ok, true)
  assert.equal(getEntityZone(toB.board, 'hero-1')?.id, 'B')
  assert.deepEqual(listAccessibleDestinations(toB.board, 'hero-1'), ['A'])

  // Tentar avançar B -> C com portão fechado falha
  const closedDoorAttempt = moveEntity(toB.board, 'hero-1', 'C')
  assert.equal(closedDoorAttempt.ok, false)
  assert.equal(closedDoorAttempt.errorCode, 'DOOR_CLOSED')
  assert.equal(getEntityZone(closedDoorAttempt.board, 'hero-1')?.id, 'B')

  // Abrir portão B-C
  const opened = openDoorForEntity(toB.board, 'hero-1', { targetZoneId: 'C' })
  assert.equal(opened.ok, true)
  assert.deepEqual(listAccessibleDestinations(opened.board, 'hero-1'), ['A', 'C'])

  // Atravessar B -> C e voltar C -> B (ambos os sentidos)
  const toC = moveEntity(opened.board, 'hero-1', 'C')
  assert.equal(toC.ok, true)
  assert.equal(getEntityZone(toC.board, 'hero-1')?.id, 'C')

  // Em C, a parede C-A continua bloqueada
  const backThroughWall = moveEntity(toC.board, 'hero-1', 'A')
  assert.equal(backThroughWall.ok, false)
  assert.equal(backThroughWall.errorCode, 'WALL_BLOCKING')

  // Mas C -> B funciona normalmente
  const backToB = moveEntity(toC.board, 'hero-1', 'B')
  assert.equal(backToB.ok, true)
  assert.equal(getEntityZone(backToB.board, 'hero-1')?.id, 'B')
})

test('recusa destino inexistente, mesma zona e entidade ausente', () => {
  const board = placeEntityInZone(createC06SampleBoard(), 'hero-1', 'A')

  assert.equal(moveEntity(board, 'hero-1', 'Z').errorCode, 'TARGET_ZONE_NOT_FOUND')
  assert.equal(moveEntity(board, 'hero-1', 'A').errorCode, 'SAME_ZONE')
  assert.equal(moveEntity(board, 'fantasma', 'B').errorCode, 'ENTITY_NOT_FOUND')
})
