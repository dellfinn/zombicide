import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, join, leave, act, snapshot, supply} from './engine.ts'

test('distribui duas cartas, valida turnos e devolve itens ao sair', () => {
  const g = createGame()
  for (const id of 'abcd') join(g, id)
  assert.throws(() => join(g,'e'))
  assert.equal(g.deck.length, 16)
  assert.ok(g.players.every(p => p.hand.length === 2))
  assert.ok(!('deck' in snapshot(g)))
  const draw = {type:'draw', revision:g.revision}
  assert.throws(() => act(g,'b', draw))
  act(g,'a', draw)
  assert.throws(() => act(g,'a', draw))
  assert.throws(() => act(g,'a', {...draw, revision:g.revision}))
  leave(g,'a')
  assert.equal(g.active,'b')
  assert.equal(g.deck.length,18)
})

test('esgota baralho e reserva sem fabricar itens', () => {
  const g = createGame()
  join(g,'a')
  for (let i=0; i<22; i++) {
    act(g,'a',{type:'draw', revision:g.revision})
    act(g,'a',{type:'end', revision:g.revision})
  }
  assert.throws(() => act(g,'a',{type:'draw', revision:g.revision}))
  assert.equal(g.players[0].hand.length,24)
  assert.equal(g.reserve,0)
  assert.equal(g.enemies.reduce((a,b)=>a+b),supply)
})
