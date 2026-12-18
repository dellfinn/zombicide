import test from 'node:test'
import assert from 'node:assert/strict'
import { createGraph } from '../graph.ts'
import { createNavigationState, moveEntity } from '../movement.ts'
import { NAVIGATION_ERROR_CODES } from '../errors.ts'
import { createSimpleMapInput } from '../fixtures/simple-map.ts'

test('valida jogador incorreto, turno ativo, entidade inexistente, revisão desatualizada e comando duplicado', () => {
  const graph = createGraph(createSimpleMapInput())
  const state = createNavigationState({
    graph,
    activePlayerId: 'player-1',
    revision: 2,
    entities: [
      { id: 'hero-1', zoneId: 'A', actionsRemaining: 3, controllerId: 'player-1' },
      { id: 'hero-2', zoneId: 'A', actionsRemaining: 3, controllerId: 'player-2' },
    ],
  })

  // Revisão desatualizada
  const stale = moveEntity(state, {
    entityId: 'hero-1',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 1,
  })
  assert.equal(stale.ok, false)
  assert.equal(stale.errorCode, NAVIGATION_ERROR_CODES.STALE_REVISION)
  assert.deepEqual(stale.state, state)

  // Entidade inexistente
  const missingEntity = moveEntity(state, {
    entityId: 'ghost',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 2,
  })
  assert.equal(missingEntity.ok, false)
  assert.equal(missingEntity.errorCode, NAVIGATION_ERROR_CODES.INVALID_ENTITY)
  assert.deepEqual(missingEntity.state, state)

  // Jogador que não é o controlador da entidade
  const wrongController = moveEntity(state, {
    entityId: 'hero-2',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 2,
  })
  assert.equal(wrongController.ok, false)
  assert.equal(wrongController.errorCode, NAVIGATION_ERROR_CODES.INVALID_PLAYER)
  assert.deepEqual(wrongController.state, state)

  // Jogador fora do turno ativo
  const wrongTurn = moveEntity(state, {
    entityId: 'hero-2',
    targetZoneId: 'B',
    playerId: 'player-2',
    expectedRevision: 2,
  })
  assert.equal(wrongTurn.ok, false)
  assert.equal(wrongTurn.errorCode, NAVIGATION_ERROR_CODES.INVALID_PLAYER)
  assert.deepEqual(wrongTurn.state, state)

  // Comando duplicado (mesmo commandId reenviado após sucesso)
  const first = moveEntity(state, {
    commandId: 'cmd-unique-1',
    entityId: 'hero-1',
    targetZoneId: 'B',
    playerId: 'player-1',
    expectedRevision: 2,
  })
  assert.equal(first.ok, true)

  const duplicate = moveEntity(first.state, {
    commandId: 'cmd-unique-1',
    entityId: 'hero-1',
    targetZoneId: 'A',
    playerId: 'player-1',
    expectedRevision: first.state.revision,
  })
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.errorCode, NAVIGATION_ERROR_CODES.DUPLICATE_COMMAND)
  assert.deepEqual(duplicate.state, first.state)
})
