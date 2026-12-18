import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {cuesForEvent, selectMusic} from '../audio/events.ts'
import {tracks} from '../audio/catalog.ts'

describe('áudio da partida', () => {
  it('só associa dano, eliminação e progressão a resultados confirmados', () => {
    assert.deepEqual(cuesForEvent({type:'attack', weapon:'melee', damage:0, defeated:false, enemy:'walker', xp:0, levelUp:false}), ['melee'])
    assert.deepEqual(cuesForEvent({type:'attack', weapon:'magic', damage:2, defeated:true, enemy:'fatty', xp:1, levelUp:true}), ['magic','damage','fatty','xp','level'])
  })

  it('mantém identidades distintas sem atribuir um som a tipos desconhecidos', () => {
    assert.deepEqual(cuesForEvent({type:'horde', enemies:['walker','runner','fatty','abomination','necromancer','other']}), ['walker','runner','fatty','abomination','necromancer'])
  })

  it('prioriza resultado e perigo sobre presença de inimigos', () => {
    assert.equal(selectMusic('in_progress', 0, false), 'exploration')
    assert.equal(selectMusic('in_progress', 1, false), 'tension')
    assert.equal(selectMusic('in_progress', 1, true), 'critical')
    assert.equal(selectMusic('victory', 1, true), 'victory')
    assert.equal(selectMusic('defeat', 0, false), 'defeat')
  })

  it('inclui faixas variadas nas situações da partida', () => {
    for (const track of ['exploration', 'tension', 'combat', 'critical'] as const) {
      assert.ok(tracks[track].length >= 2, `${track} precisa de mais de uma faixa`)
    }
  })
})
