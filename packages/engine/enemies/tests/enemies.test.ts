import test from 'node:test'
import assert from 'node:assert/strict'
import { createGraph } from '../../navigation/index.ts'
import { activateHorde, type EnemyDefinition, type HordeState } from '../index.ts'

const WALKER: EnemyDefinition = {
  typeId: 'walker',
  name: 'Lerdo',
  actionsPerActivation: 1,
  damage: 1,
  armor: 1,
  maxHealth: 1,
}

const RUNNER: EnemyDefinition = {
  typeId: 'runner',
  name: 'Corredor',
  actionsPerActivation: 2,
  damage: 1,
  armor: 1,
  maxHealth: 1,
}

test('C09: cada inimigo age uma vez, segue o menor caminho aberto até uma luz acesa e empate favorece menor ID', () => {
  // Grafo em diamante: S -> B -> D (luz) e S -> C -> E (luz), mesma distância 2.
  // Também há uma zona isolada X (sem saída aberta).
  const graph = createGraph({
    zones: [
      { id: 'S', tileId: 't1', category: 'street' },
      { id: 'B', tileId: 't1', category: 'street' },
      { id: 'C', tileId: 't1', category: 'street' },
      { id: 'D', tileId: 't1', category: 'street' },
      { id: 'E', tileId: 't1', category: 'street' },
      { id: 'X', tileId: 't2', category: 'building' },
    ],
    connections: [
      { id: 'sb', from: 'S', to: 'B', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true },
      { id: 'sc', from: 'S', to: 'C', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true },
      { id: 'bd', from: 'B', to: 'D', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true },
      { id: 'ce', from: 'C', to: 'E', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true },
      { id: 'sx', from: 'S', to: 'X', kind: 'wall', passage: 'blocked', visibility: 'blocked', bidirectional: true },
    ],
  })

  const state: HordeState = {
    graph,
    definitions: { walker: WALKER, runner: RUNNER },
    enemies: {
      'e2-isolated': { id: 'e2-isolated', typeId: 'walker', zoneId: 'X', health: 1 },
      'e1-walker': { id: 'e1-walker', typeId: 'walker', zoneId: 'S', health: 1 },
    },
    survivors: {},
    litZones: ['E', 'D'], // D e E estão à distância 2; empate deve favorecer 'D' (menor ID) -> passo para 'B'
  }

  const res = activateHorde(state)
  assert.deepEqual(res.activatedEnemyIds, ['e1-walker', 'e2-isolated'])

  // e1-walker move S -> B (em direção a D, menor ID entre D e E)
  assert.equal(res.state.enemies['e1-walker'].zoneId, 'B')
  assert.deepEqual(res.decisions[0].action, {
    kind: 'move',
    enemyId: 'e1-walker',
    fromZoneId: 'S',
    toZoneId: 'B',
    goalZoneId: 'D',
  })

  // e2-isolated sem caminho aberto permanece em X
  assert.equal(res.state.enemies['e2-isolated'].zoneId, 'X')
  assert.deepEqual(res.decisions[1].action, {
    kind: 'stay',
    enemyId: 'e2-isolated',
    zoneId: 'X',
    reason: 'NO_OPEN_PATH',
  })

  // Determinismo: segunda execução sobre o estado original produz resultado idêntico
  assert.deepEqual(activateHorde(state), res)
})

test('C09: inimigo ataca sobrevivente na mesma zona e corredor executa duas ações por ativação', () => {
  const graph = createGraph({
    zones: [
      { id: 'A', tileId: 't1', category: 'street' },
      { id: 'B', tileId: 't1', category: 'street' },
    ],
    connections: [
      { id: 'ab', from: 'A', to: 'B', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true },
    ],
  })

  const state: HordeState = {
    graph,
    definitions: { runner: RUNNER },
    enemies: {
      'r1': { id: 'r1', typeId: 'runner', zoneId: 'A', health: 1 },
    },
    survivors: {
      'hero-1': { id: 'hero-1', zoneId: 'B', health: 2 },
    },
    litZones: ['B'],
  }

  // Passo 1: corredor move A -> B; Passo 2: ataca hero-1 em B causando 1 de dano
  const res = activateHorde(state)
  assert.equal(res.decisions.length, 2)
  assert.equal(res.decisions[0].action.kind, 'move')
  assert.equal(res.decisions[1].action.kind, 'attack_survivor')
  assert.equal(res.state.enemies['r1'].zoneId, 'B')
  assert.equal(res.state.survivors['hero-1'].health, 1)
})

test('C09: horda prioriza sobreviventes visíveis e segue o maior barulho quando não os vê', () => {
  const graph = createGraph({
    zones: ['a','b','c'].map(id => ({ id, category: 'street' as const, tileId: 't0' })),
    connections: ['a','c'].map((to, i) => ({
      id: to, from: 'b', to, kind: 'open' as const, bidirectional: true, passage: 'open' as const,
      visibility: 'clear' as const, direction: i ? 'east' as const : 'west' as const,
    })),
  })
  const state: HordeState = {
    graph, definitions: { walker: WALKER }, litZones: [],
    enemies: { z: { id: 'z', zoneId: 'b', typeId: 'walker', health: 1 } },
    survivors: {}, noiseByZone: { a: 1, c: 2 },
  }
  const a = { id: 'foo', zoneId: 'a', health: 1 }
  const c = { ...a, id: 'bar', zoneId: 'c' }
  assert.equal(activateHorde(state).state.enemies.z.zoneId, 'c')
  assert.equal(activateHorde({ ...state, survivors: { foo: a } }).state.enemies.z.zoneId, 'a')
  assert.equal(activateHorde({ ...state, survivors: { foo: a, bar: c } }).state.enemies.z.zoneId, 'c')
})
