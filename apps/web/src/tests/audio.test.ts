import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {cuesForEvent, selectMusic} from '../audio/events.ts'
import {tracks} from '../audio/catalog.ts'
import {audioForSoloResult} from '../audio/soloEvents.ts'
import {createSoloMatch, dispatchSoloCommand} from '../../../../packages/engine/singleplayer/index.ts'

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

  it('responde somente a comandos aceitos e à horda efetivamente resolvida', () => {
    const state = createSoloMatch({scenarioId:1, characterIds:['clovis'], difficulty:'veteran', seed:777})
    const invalid = {type:'move', targetZoneId:'inexistente'} as const
    assert.deepEqual(audioForSoloResult(state.match, invalid, dispatchSoloCommand(state, invalid)), [])
    const end = {type:'end_turn'} as const
    const result = dispatchSoloCommand(state, end)
    assert.equal(result.ok, true)
    assert.ok(result.roundResolution)
    const events = audioForSoloResult(state.match, end, result)
    assert.equal(events[0].type, 'turn')
    assert.equal(events.filter(event => event.type === 'horde').length,
      Number(result.roundResolution!.activatedEnemyCount > 0) + Number(result.roundResolution!.spawnedEnemies.length > 0))
  })
})
