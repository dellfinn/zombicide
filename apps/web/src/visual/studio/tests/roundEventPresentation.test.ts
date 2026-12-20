import assert from 'node:assert/strict'
import test from 'node:test'
import { createSoloMatch } from '../../../../../../packages/engine/singleplayer/index.ts'
import { formatZombieCardEffect } from '../../../../../../packages/engine/singleplayer/debugSimulation.ts'
import { buildRoundPresentationQueue } from '../roundPresentationQueue.ts'

function makeBaseState() {
  return createSoloMatch({
    scenarioId: 4,
    characterIds: ['clovis', 'nelly'],
    difficulty: 'normal',
    seed: 2026,
    skipDifficultyInitialWave: true,
  })
}

test('buildRoundPresentationQueue monta overlay de carta normal de spawn', () => {
  const state = makeBaseState()
  const card = state.zombieDeck.cardsById['Z08']
  assert.ok(card, 'Z08 deve existir no baralho')

  const queue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card,
        zoneId: 'T1_Z0',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(card, 'blue'),
        spawnedCount: 1,
      },
    ],
  })

  assert.equal(queue.length, 1)
  assert.equal(queue[0].kind, 'spawn_card')
  if (queue[0].kind === 'spawn_card') {
    assert.equal(queue[0].multiplier, 1)
    assert.equal(queue[0].cards.length, 1)
    assert.equal(queue[0].cards[0].cardCode, 'Z08')
    assert.equal(queue[0].cards[0].title, 'INVASÃO DE ZUMBIS')
    assert.ok(queue[0].cards[0].rowEnemies, 'rowEnemies deve ser preenchido para silhuetas')
    assert.equal(queue[0].cards[0].rowEnemies?.blue, 'walker')
    assert.equal(queue[0].zoneLabel, 'Zona T1_Z0')
  }
})

test('buildRoundPresentationQueue agrupa Double Spawn simples (x2) e encadeado (x4)', () => {
  const state = makeBaseState()
  const z47 = state.zombieDeck.cardsById['Z47']
  const z48 = state.zombieDeck.cardsById['Z48']
  const z08 = state.zombieDeck.cardsById['Z08']
  const z11 = state.zombieDeck.cardsById['Z11']
  const z09 = state.zombieDeck.cardsById['Z09']
  const z07 = state.zombieDeck.cardsById['Z07']

  const chainedQueue = buildRoundPresentationQueue({
    drawnCards: [z47, z48, z08, z11, z09, z07].map((card, idx) => ({
      card,
      zoneId: idx < 2 ? 'T1_Z0' : 'T2_Z0',
      dangerLevel: 'blue' as const,
      wrapAroundPass: false,
      reshuffledBeforeDraw: false,
      effectSummary: formatZombieCardEffect(card, 'blue'),
      spawnedCount: 1,
    })),
  })

  assert.equal(chainedQueue.length, 1)
  assert.equal(chainedQueue[0].kind, 'spawn_card')
  if (chainedQueue[0].kind === 'spawn_card') {
    assert.equal(chainedQueue[0].multiplier, 4)
    assert.equal(chainedQueue[0].cards.length, 4)
    assert.deepEqual(
      chainedQueue[0].cards.map(c => c.cardCode),
      ['Z08', 'Z11', 'Z09', 'Z07'],
    )
  }

  const singleDoubleQueue = buildRoundPresentationQueue({
    drawnCards: [z47, z08, z11].map(card => ({
      card,
      zoneId: 'T2_Z0',
      dangerLevel: 'yellow' as const,
      wrapAroundPass: false,
      reshuffledBeforeDraw: false,
      effectSummary: formatZombieCardEffect(card, 'yellow'),
      spawnedCount: 1,
    })),
  })

  assert.equal(singleDoubleQueue.length, 1)
  assert.equal(singleDoubleQueue[0].kind, 'spawn_card')
  if (singleDoubleQueue[0].kind === 'spawn_card') {
    assert.equal(singleDoubleQueue[0].multiplier, 2)
    assert.equal(singleDoubleQueue[0].cards.length, 2)
  }
})

test('buildRoundPresentationQueue gera overlay de Necromante com carta de escolta', () => {
  const state = makeBaseState()
  const z41 = state.zombieDeck.cardsById['Z41']
  const z08 = state.zombieDeck.cardsById['Z08']

  const queue = buildRoundPresentationQueue({
    activeNecromancersCount: 2,
    drawnCards: [
      {
        card: z41,
        zoneId: 'T1_Z0',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z41, 'blue'),
        spawnedCount: 1,
      },
      {
        card: z08,
        zoneId: 'T1_Z0',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, 'blue'),
        spawnedCount: 1,
      },
    ],
  })

  assert.equal(queue.length, 1)
  assert.equal(queue[0].kind, 'necromancer')
  if (queue[0].kind === 'necromancer') {
    assert.equal(queue[0].activeNecromancersCount, 2)
    assert.match(queue[0].bonusEscortText, /Z08/)
  }
})

test('buildRoundPresentationQueue diferencia Extra Activation no Amarelo (banner) vs Azul (card)', () => {
  const state = makeBaseState()
  const z37 = state.zombieDeck.cardsById['Z37']

  const yellowQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z37,
        zoneId: 'T1_Z0',
        dangerLevel: 'yellow',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z37, 'yellow'),
        spawnedCount: 0,
      },
    ],
  })

  assert.equal(yellowQueue.length, 1)
  assert.equal(yellowQueue[0].kind, 'extra_activation')

  const blueQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z37,
        zoneId: 'T1_Z0',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z37, 'blue'),
        spawnedCount: 0,
      },
    ],
  })

  assert.equal(blueQueue.length, 1)
  assert.equal(blueQueue[0].kind, 'spawn_card')
  if (blueQueue[0].kind === 'spawn_card') {
    assert.equal(blueQueue[0].cards[0].title, 'QUANDO PARECIA QUE NÃO PODIA PIORAR!')
    assert.equal(blueQueue[0].cards[0].rowEnemies?.blue, null)
    assert.equal(blueQueue[0].cards[0].rowEnemies?.yellow, 'walker')
    assert.equal(blueQueue[0].cards[0].rowEnemies?.orange, 'walker')
    assert.equal(blueQueue[0].cards[0].rowEnemies?.red, 'walker')
  }
})

test('buildRoundPresentationQueue inclui rolagem de armadura apenas quando armadura nao e ignorada', () => {
  const queue = buildRoundPresentationQueue({
    survivorNamesById: { clovis: 'Clovis' },
    enemyAttacks: [
      {
        enemyId: 'walker-1',
        targetSurvivorId: 'clovis',
        zoneId: 'T1_Z0',
        damageApplied: 0,
        remainingHealth: 3,
        armorRolls: [5],
        armorThreshold: 4,
        blockedByArmor: true,
        armorIgnored: false,
      },
      {
        enemyId: 'abomination-1',
        targetSurvivorId: 'clovis',
        zoneId: 'T1_Z0',
        damageApplied: 1,
        remainingHealth: 2,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: true,
      },
    ],
  })

  assert.equal(queue.length, 1)
  assert.equal(queue[0].kind, 'armor_roll')
  if (queue[0].kind === 'armor_roll') {
    assert.equal(queue[0].survivorName, 'Clovis')
    assert.equal(queue[0].armorTarget, 4)
    assert.deepEqual(queue[0].rolls, [5])
  }
})
