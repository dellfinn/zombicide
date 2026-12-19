import assert from 'node:assert/strict'
import { it } from 'node:test'
import { createSoloMatch, dispatchSoloCommand } from '../../../../packages/engine/singleplayer/index.ts'
import { darkInteriors } from '../visual/effects/roomLight.ts'

const start = createSoloMatch({
  scenarioId: 1, characterIds: ['clovis','nelly','baldric'], difficulty: 'normal', seed: 4242,
})

it('mantém a penumbra após tentativa recusada e revela após abrir a porta', () => {
  const door = {type:'open_door', doorId:'t0:door:d1'} as const
  const denied = dispatchSoloCommand(start,door)
  assert.equal(denied.ok,false)
  assert.ok(darkInteriors(denied.state.match).has('t0'))
  const first = dispatchSoloCommand(start,{type:'move',targetZoneId:'t0:se'})
  const second = dispatchSoloCommand(first.state,{type:'move',targetZoneId:'t0:ne'})
  const opened = dispatchSoloCommand(second.state,door)
  assert.ok(opened.ok)
  assert.ok(!darkInteriors(opened.state.match).has('t0'))
  assert.ok(darkInteriors(opened.state.match).has('t2'))
})

it('mantém o interior visível com um zumbi ou uma das duas portas abertas', () => {
  const {match} = start
  assert.ok(!darkInteriors(match).has('t3'))
  assert.ok(darkInteriors({...match,enemies:[]}).has('t3'))
  const graph = match.navigation.graph
  const id = 't3:door:d2'
  const doors = {...graph.doors,[id]:{...graph.doors[id],state:'open' as const}}
  const navigation = {...match.navigation,graph:{...graph,doors}}
  assert.ok(!darkInteriors({...match,navigation,enemies:[]}).has('t3'))
})
