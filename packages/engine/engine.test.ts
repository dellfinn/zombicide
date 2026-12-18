import test from 'node:test'
import assert from 'node:assert/strict'
import {
  act,
  createGame,
  createGraph,
  getPlayerAccessibleDestinations,
  getPlayerActionsRemaining,
  getPlayerZoneId,
  hasLineOfSight,
  join,
  leave,
  snapshot,
  supply,
} from './engine.ts'
import { createSimpleMapInput } from './navigation/fixtures/simple-map.ts'

test('distribui duas cartas, valida turnos e devolve itens ao sair', () => {
  const g = createGame()
  for (const id of 'abcd') join(g, id)
  assert.throws(() => join(g, 'e'))
  assert.equal(g.deck.length, 16)
  assert.ok(g.players.every(p => p.hand.length === 2))
  assert.ok(!('deck' in snapshot(g)))
  const draw = { type: 'draw', revision: g.revision }
  assert.throws(() => act(g, 'b', draw))
  act(g, 'a', draw)
  assert.throws(() => act(g, 'a', draw))
  assert.throws(() => act(g, 'a', { ...draw, revision: g.revision }))
  leave(g, 'a')
  assert.equal(g.active, 'b')
  assert.equal(g.deck.length, 18)
  assert.equal(getPlayerZoneId(g, 'a'), undefined)
})

test('esgota baralho e reserva sem fabricar itens', () => {
  const g = createGame()
  join(g, 'a')
  for (let i = 0; i < 22; i++) {
    act(g, 'a', { type: 'draw', revision: g.revision })
    act(g, 'a', { type: 'end', revision: g.revision })
  }
  assert.throws(() => act(g, 'a', { type: 'draw', revision: g.revision }))
  assert.equal(g.players[0].hand.length, 24)
  assert.equal(g.reserve, 0)
  assert.equal(g.enemies.reduce((a, b) => a + b), supply)
})

test('Entrega A (C05/C06): integra navigation ao motor com turno, controlador, custo, revisão e idempotência', () => {
  const graph = createGraph(createSimpleMapInput())
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: 'A',
    actionsPerTurn: 3,
    autoEndTurnWhenOutOfActions: false,
  })
  join(g, 'p1')
  join(g, 'p2')

  assert.equal(g.phase, 'player_turn')
  assert.equal(getPlayerZoneId(g, 'p1'), 'A')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 3)
  assert.deepEqual(getPlayerAccessibleDestinations(g, 'p1'), ['B'])

  // 1. Mover A -> B consome 1 ação, incrementa revisão uma vez e emite ENTITY_MOVED
  const rev0 = g.revision
  act(g, 'p1', { type: 'move', to: 'B', revision: rev0, commandId: 'cmd-move-ab' })
  assert.equal(getPlayerZoneId(g, 'p1'), 'B')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 2)
  assert.equal(g.revision, rev0 + 1)
  assert.equal(g.events.at(-1)?.type, 'ENTITY_MOVED')

  // 2. Repetir o mesmo commandId na revisão atual não duplica efeito nem altera revisão
  const snapAfterMove = snapshot(g)
  assert.throws(
    () => act(g, 'p1', { type: 'move', to: 'A', revision: g.revision, commandId: 'cmd-move-ab' }),
    /duplicado/i,
  )
  assert.deepEqual(snapshot(g), snapAfterMove)

  // 3. Tentar atravessar portão fechado B -> C falha preservando estado intacto
  assert.throws(
    () => act(g, 'p1', { type: 'move', to: 'C', revision: g.revision }),
    /fechada/i,
  )
  assert.deepEqual(snapshot(g), snapAfterMove)

  // 4. Jogador fora do turno ou tentando controlar entidade de outro jogador falha sem alterar estado
  assert.throws(
    () => act(g, 'p2', { type: 'move', to: 'B', revision: g.revision }),
    /Fora do turno/,
  )
  assert.throws(
    () => act(g, 'p1', { type: 'move', entityId: 'p2', to: 'B', revision: g.revision }),
    /não controla/i,
  )
  assert.deepEqual(snapshot(g), snapAfterMove)

  // 5. Abrir portão B-C libera passagem e visão em ambos os sentidos
  const revBeforeOpen = g.revision
  act(g, 'p1', { type: 'open_door', doorId: 'door-bc', revision: revBeforeOpen })
  assert.equal(g.revision, revBeforeOpen + 1)
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 1)
  assert.equal(hasLineOfSight(g.navigation.graph, 'B', 'C'), true)
  assert.equal(hasLineOfSight(g.navigation.graph, 'C', 'B'), true)
  assert.equal(hasLineOfSight(g.navigation.graph, 'A', 'C', { maxRange: 1 }), false)

  // 6. Mover B -> C esgota as ações do turno; tentativa extra falha sem alterar estado
  act(g, 'p1', { type: 'move', to: 'C', revision: g.revision })
  assert.equal(getPlayerZoneId(g, 'p1'), 'C')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 0)

  const snapZeroActions = snapshot(g)
  assert.throws(
    () => act(g, 'p1', { type: 'move', to: 'B', revision: g.revision }),
    /insuficiente/i,
  )
  assert.deepEqual(snapshot(g), snapZeroActions)

  // 7. Encerrar turno restaura saldo de ações para p2 e permite cruzar B <-> C
  act(g, 'p1', { type: 'end', revision: g.revision })
  assert.equal(g.active, 'p2')
  assert.equal(getPlayerActionsRemaining(g, 'p2'), 3)
  act(g, 'p2', { type: 'move', to: 'B', revision: g.revision })
  act(g, 'p2', { type: 'move', to: 'C', revision: g.revision })
  act(g, 'p2', { type: 'move', to: 'B', revision: g.revision })
  assert.equal(getPlayerZoneId(g, 'p2'), 'B')
})

test('configuração autoEndTurnWhenOutOfActions vem ativada por padrão e encerra o turno ao zerar ações', () => {
  const graph = createGraph(createSimpleMapInput())
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: 'A',
    actionsPerTurn: 2,
  })
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, true)

  join(g, 'p1')
  join(g, 'p2')

  const revBeforeFirstMove = g.revision
  act(g, 'p1', { type: 'move', to: 'B', revision: revBeforeFirstMove })
  assert.equal(g.active, 'p1')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 1)
  assert.equal(g.revision, revBeforeFirstMove + 1)

  const revBeforeLastAction = g.revision
  act(g, 'p1', { type: 'open_door', doorId: 'door-bc', revision: revBeforeLastAction })
  assert.equal(g.active, 'p2')
  assert.equal(getPlayerActionsRemaining(g, 'p2'), 2)
  assert.equal(g.revision, revBeforeLastAction + 1)
  assert.equal(g.enemies.reduce((a, b) => a + b, 0) + g.reserve, supply)

  const lastEvent = g.events.at(-1)
  assert.equal(lastEvent?.type, 'TURN_FINISHED')
  if (lastEvent?.type === 'TURN_FINISHED') {
    assert.equal(lastEvent.playerId, 'p1')
    assert.equal(lastEvent.nextPlayerId, 'p2')
    assert.equal(lastEvent.reason, 'auto_out_of_actions')
  }
})

test('configuração autoEndTurnWhenOutOfActions pode ser alternada em tempo de execução', () => {
  const graph = createGraph(createSimpleMapInput())
  const g = createGame(() => 0.5, {
    graph,
    startZoneId: 'A',
    actionsPerTurn: 1,
  })
  join(g, 'p1')
  join(g, 'p2')

  const rev0 = g.revision
  act(g, 'p1', {
    type: 'update_settings',
    settings: { autoEndTurnWhenOutOfActions: false },
    revision: rev0,
    commandId: 'cfg-off',
  })
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, false)
  assert.equal(g.revision, rev0 + 1)
  assert.equal(g.events.at(-1)?.type, 'SETTINGS_UPDATED')

  act(g, 'p1', { type: 'move', to: 'B', revision: g.revision })
  assert.equal(g.active, 'p1')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 0)

  act(g, 'p1', { type: 'end', revision: g.revision })
  assert.equal(g.active, 'p2')
  assert.equal(getPlayerActionsRemaining(g, 'p2'), 1)

  act(g, 'p2', {
    type: 'update_settings',
    settings: { autoEndTurnWhenOutOfActions: true },
    revision: g.revision,
  })
  assert.equal(g.settings.autoEndTurnWhenOutOfActions, true)

  act(g, 'p2', { type: 'move', to: 'B', revision: g.revision })
  assert.equal(g.active, 'p1')
  assert.equal(getPlayerActionsRemaining(g, 'p1'), 1)
})
