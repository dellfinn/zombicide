import test from 'node:test'
import assert from 'node:assert/strict'
import {
  act,
  createC06SampleBoard,
  createGame,
  getPlayerAccessibleDestinations,
  getPlayerZoneId,
  hasLineOfSight,
  join,
  leave,
  snapshot,
  supply,
} from './engine.ts'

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

test('C06 integrado ao motor: valida turno, saldo de ações, revisão, portões e paredes', () => {
  const g = createGame(() => 0.5, {
    board: createC06SampleBoard(),
    startZoneId: 'A',
    actionsPerTurn: 3,
  })
  join(g, 'p1')
  join(g, 'p2')

  assert.equal(getPlayerZoneId(g, 'p1'), 'A')
  assert.deepEqual(getPlayerAccessibleDestinations(g, 'p1'), ['B'])
  assert.equal(g.actionsRemaining, 3)

  // Mover A -> B consome 1 ação e incrementa revisão em 1
  const revBeforeMove = g.revision
  act(g, 'p1', { type: 'move', to: 'B', revision: revBeforeMove })
  assert.equal(getPlayerZoneId(g, 'p1'), 'B')
  assert.equal(g.actionsRemaining, 2)
  assert.equal(g.revision, revBeforeMove + 1)

  // Tentar avançar B -> C com portão fechado falha sem consumir ação nem alterar revisão
  const revBeforeBlocked = g.revision
  const snapBeforeBlocked = snapshot(g)
  assert.throws(
    () => act(g, 'p1', { type: 'move', to: 'C', revision: revBeforeBlocked }),
    /fechado/i,
  )
  assert.deepEqual(snapshot(g), snapBeforeBlocked)

  // Comando fora do turno falha sem alterar revisão
  assert.throws(
    () => act(g, 'p2', { type: 'move', to: 'B', revision: g.revision }),
    /Fora do turno/,
  )
  assert.equal(g.revision, revBeforeBlocked)

  // Abrir portão B-C consome 1 ação e libera ambos os sentidos
  act(g, 'p1', {
    type: 'open_door',
    targetZoneId: 'C',
    revision: g.revision,
  })
  assert.equal(g.actionsRemaining, 1)
  assert.equal(hasLineOfSight(g.board, 'B', 'C'), true)
  assert.equal(hasLineOfSight(g.board, 'C', 'B'), true)

  // Avançar B -> C consome a última ação do turno
  act(g, 'p1', { type: 'move', to: 'C', revision: g.revision })
  assert.equal(getPlayerZoneId(g, 'p1'), 'C')
  assert.equal(g.actionsRemaining, 0)

  // Sem ações restantes, tentar voltar C -> B falha preservando o estado
  const snapNoActions = snapshot(g)
  assert.throws(
    () => act(g, 'p1', { type: 'move', to: 'B', revision: g.revision }),
    /Sem ações restantes/,
  )
  assert.deepEqual(snapshot(g), snapNoActions)

  // Passar turno restaura saldo de ações para o próximo jogador e permite cruzar B <-> C
  act(g, 'p1', { type: 'end', revision: g.revision })
  assert.equal(g.active, 'p2')
  assert.equal(g.actionsRemaining, 3)

  act(g, 'p2', { type: 'move', to: 'B', revision: g.revision })
  act(g, 'p2', { type: 'move', to: 'C', revision: g.revision })
  act(g, 'p2', { type: 'move', to: 'B', revision: g.revision })
  assert.equal(getPlayerZoneId(g, 'p2'), 'B')

  // Parede A-C continua bloqueando movimento e visão direta
  assert.equal(hasLineOfSight(g.board, 'A', 'C', 1), false)
})
