import assert from 'node:assert/strict'
import test from 'node:test'
import { createSoloMatch } from '../../../../../../packages/engine/singleplayer/index.ts'
import {
  debugRunFullRoundEnd,
  formatZombieCardEffect,
} from '../../../../../../packages/engine/singleplayer/debugSimulation.ts'
import {
  buildRoundPresentationQueue,
  computeHiddenSpawnEnemyIds,
  computePresentationEnemyState,
} from '../roundPresentationQueue.ts'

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

test('buildRoundPresentationQueue separa Double Spawn (origin) e zona alvo (target x2/x4) por ponto de spawn', () => {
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
      zoneId: idx === 0 ? 'T1_Z0' : idx === 1 ? 'T2_Z0' : 'T3_Z0',
      dangerLevel: 'blue' as const,
      wrapAroundPass: false,
      reshuffledBeforeDraw: false,
      effectSummary: formatZombieCardEffect(card, 'blue'),
      spawnedCount: idx < 2 ? 0 : 1,
      spawnedEnemyIds: idx < 2 ? [] : [`walker-${idx}`],
    })),
  })

  // 3 zonas de spawn -> 3 passos sequenciais (origin x2 -> origin x4 -> target x4)
  assert.equal(chainedQueue.length, 3)
  assert.equal(chainedQueue[0].kind, 'spawn_card')
  assert.equal(chainedQueue[1].kind, 'spawn_card')
  assert.equal(chainedQueue[2].kind, 'spawn_card')
  if (
    chainedQueue[0].kind === 'spawn_card' &&
    chainedQueue[1].kind === 'spawn_card' &&
    chainedQueue[2].kind === 'spawn_card'
  ) {
    assert.equal(chainedQueue[0].zoneId, 'T1_Z0')
    assert.equal(chainedQueue[0].doubleSpawnStage, 'origin')
    assert.equal(chainedQueue[0].multiplier, 2)
    assert.equal(chainedQueue[0].revealedEnemyIds.length, 0)

    assert.equal(chainedQueue[1].zoneId, 'T2_Z0')
    assert.equal(chainedQueue[1].doubleSpawnStage, 'origin')
    assert.equal(chainedQueue[1].multiplier, 4)

    assert.equal(chainedQueue[2].zoneId, 'T3_Z0')
    assert.equal(chainedQueue[2].doubleSpawnStage, 'target')
    assert.equal(chainedQueue[2].multiplier, 4)
    assert.equal(chainedQueue[2].cards.length, 4)
    assert.deepEqual(
      chainedQueue[2].cards.map(c => c.cardCode),
      ['Z08', 'Z11', 'Z09', 'Z07'],
    )
  }

  // Double Spawn simples na Zona 1 -> 2 cartas na Zona 2
  const singleDoubleQueue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z47,
        zoneId: 'T1_Z0',
        dangerLevel: 'yellow' as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z47, 'yellow'),
        spawnedCount: 0,
        spawnedEnemyIds: [],
      },
      {
        card: z08,
        zoneId: 'T2_Z0',
        dangerLevel: 'yellow' as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, 'yellow'),
        spawnedCount: 1,
        spawnedEnemyIds: ['walker-1'],
      },
      {
        card: z11,
        zoneId: 'T2_Z0',
        dangerLevel: 'yellow' as const,
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z11, 'yellow'),
        spawnedCount: 1,
        spawnedEnemyIds: ['fatty-1'],
      },
    ],
  })

  assert.equal(singleDoubleQueue.length, 2)
  if (singleDoubleQueue[0].kind === 'spawn_card' && singleDoubleQueue[1].kind === 'spawn_card') {
    assert.equal(singleDoubleQueue[0].zoneId, 'T1_Z0')
    assert.equal(singleDoubleQueue[0].doubleSpawnStage, 'origin')
    assert.equal(singleDoubleQueue[0].multiplier, 2)
    assert.equal(singleDoubleQueue[1].zoneId, 'T2_Z0')
    assert.equal(singleDoubleQueue[1].doubleSpawnStage, 'target')
    assert.equal(singleDoubleQueue[1].multiplier, 2)
    assert.equal(singleDoubleQueue[1].cards.length, 2)
    // Na etapa 1 (origin em T1_Z0), os zumbis da etapa 2 (T2_Z0) ficam ocultos
    const hiddenAtOrigin = computeHiddenSpawnEnemyIds(singleDoubleQueue)
    assert.equal(hiddenAtOrigin.has('walker-1'), true)
    assert.equal(hiddenAtOrigin.has('fatty-1'), true)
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

test('buildRoundPresentationQueue inclui armor_roll para defesa e zombie_attack para dano direto/ignorado', () => {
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

  assert.equal(queue.length, 2)
  assert.equal(queue[0].kind, 'armor_roll')
  if (queue[0].kind === 'armor_roll') {
    assert.equal(queue[0].survivorName, 'Clovis')
    assert.equal(queue[0].armorTarget, 4)
    assert.deepEqual(queue[0].rolls, [5])
  }
  assert.equal(queue[1].kind, 'zombie_attack')
  if (queue[1].kind === 'zombie_attack') {
    assert.equal(queue[1].survivorName, 'Clovis')
    assert.equal(queue[1].totalDamage, 1)
    assert.equal(queue[1].remainingHealth, 2)
    assert.equal(queue[1].armorIgnored, true)
  }
})

test('buildRoundPresentationQueue e computePresentationEnemyState coreografam 3 atos (ataque -> ondas de movimento -> spawn)', () => {
  const state = makeBaseState()
  const z08 = state.zombieDeck.cardsById['Z08']
  assert.ok(z08)

  const queue = buildRoundPresentationQueue({
    survivorNamesById: { clovis: 'Clovis' },
    enemyAttacks: [
      {
        enemyId: 'walker-atk',
        targetSurvivorId: 'clovis',
        zoneId: 't0:s',
        damageApplied: 1,
        remainingHealth: 2,
        armorRolls: [],
        armorThreshold: null,
        blockedByArmor: false,
        armorIgnored: false,
      },
    ],
    enemyMoves: [
      {
        enemyId: 'walker-1',
        typeId: 'walker',
        fromZoneId: 't5:e',
        toZoneId: 't4:s',
        step: 'first_action',
      },
      {
        enemyId: 'runner-1',
        typeId: 'runner',
        fromZoneId: 't5:e',
        toZoneId: 't4:s',
        step: 'first_action',
      },
      {
        enemyId: 'runner-1',
        typeId: 'runner',
        fromZoneId: 't4:s',
        toZoneId: 't3:s',
        step: 'runner_second_action',
      },
    ],
    drawnCards: [
      {
        card: z08,
        zoneId: 't5:e',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, 'blue'),
        spawnedCount: 1,
        spawnedEnemyIds: ['walker-new'],
      },
    ],
  })

  assert.deepEqual(
    queue.map(i => i.kind),
    ['zombie_attack', 'zombie_movement', 'zombie_movement', 'spawn_card'],
  )

  const act1State = computePresentationEnemyState(queue)
  assert.equal(act1State.zoneOverrides['walker-1'], 't5:e')
  assert.equal(act1State.zoneOverrides['runner-1'], 't5:e')
  assert.deepEqual(act1State.activeMoveFromZones, {})
  assert.equal(act1State.activeWaveKey, null)

  const wave1State = computePresentationEnemyState(queue.slice(1))
  assert.equal(wave1State.zoneOverrides['walker-1'], 't4:s')
  assert.equal(wave1State.zoneOverrides['runner-1'], 't4:s')
  assert.equal(wave1State.activeMoveFromZones['walker-1'], 't5:e')
  assert.equal(wave1State.activeMoveFromZones['runner-1'], 't5:e')
  assert.ok(wave1State.activeWaveKey)

  const wave2State = computePresentationEnemyState(queue.slice(2))
  assert.equal(wave2State.zoneOverrides['runner-1'], 't3:s')
  assert.equal(wave2State.activeMoveFromZones['runner-1'], 't4:s')
  assert.equal(wave2State.activeMoveFromZones['walker-1'], undefined)

  const act3State = computePresentationEnemyState(queue.slice(3))
  assert.deepEqual(act3State.zoneOverrides, {})
  assert.deepEqual(act3State.activeMoveFromZones, {})
  assert.equal(act3State.activeWaveKey, null)
})

test('computeHiddenSpawnEnemyIds revela zumbis progressivamente a cada ponto de spawn', () => {
  const state = makeBaseState()
  const z08 = state.zombieDeck.cardsById['Z08']
  const z11 = state.zombieDeck.cardsById['Z11']
  const z09 = state.zombieDeck.cardsById['Z09']

  const queue = buildRoundPresentationQueue({
    drawnCards: [
      {
        card: z08,
        zoneId: 't5:e',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z08, 'blue'),
        spawnedCount: 1,
        spawnedEnemyIds: ['walker-1'],
      },
      {
        card: z11,
        zoneId: 't4:a',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z11, 'blue'),
        spawnedCount: 1,
        spawnedEnemyIds: ['runner-1'],
      },
      {
        card: z09,
        zoneId: 't2:b',
        dangerLevel: 'blue',
        wrapAroundPass: false,
        reshuffledBeforeDraw: false,
        effectSummary: formatZombieCardEffect(z09, 'blue'),
        spawnedCount: 2,
        spawnedEnemyIds: ['walker-2', 'walker-3'],
      },
    ],
  })

  assert.equal(queue.length, 3)
  assert.equal(queue[0].kind, 'spawn_card')
  if (queue[0].kind === 'spawn_card' && queue[1].kind === 'spawn_card' && queue[2].kind === 'spawn_card') {
    assert.equal(queue[0].zoneId, 't5:e')
    assert.equal(queue[0].spawnStepIndex, 1)
    assert.equal(queue[0].spawnStepTotal, 3)
    assert.equal(queue[1].zoneId, 't4:a')
    assert.equal(queue[1].spawnStepIndex, 2)
    assert.equal(queue[2].zoneId, 't2:b')
    assert.equal(queue[2].spawnStepIndex, 3)
  }

  // No Spawn 1/3: walker-1 já aparece; runner-1, walker-2 e walker-3 ficam ocultos
  const hiddenAtStep1 = computeHiddenSpawnEnemyIds(queue)
  assert.equal(hiddenAtStep1.has('walker-1'), false)
  assert.equal(hiddenAtStep1.has('runner-1'), true)
  assert.equal(hiddenAtStep1.has('walker-2'), true)
  assert.equal(hiddenAtStep1.has('walker-3'), true)

  // No Spawn 2/3: runner-1 aparece; walker-2 e walker-3 continuam ocultos
  const hiddenAtStep2 = computeHiddenSpawnEnemyIds(queue.slice(1))
  assert.equal(hiddenAtStep2.has('runner-1'), false)
  assert.equal(hiddenAtStep2.has('walker-2'), true)
  assert.equal(hiddenAtStep2.has('walker-3'), true)

  // No Spawn 3/3: todos já estão visíveis
  const hiddenAtStep3 = computeHiddenSpawnEnemyIds(queue.slice(2))
  assert.equal(hiddenAtStep3.size, 0)
})

test('debugRunFullRoundEnd registra drawnSpawnCards com zona exata e spawnedEnemyIds por ponto de spawn', () => {
  const base = makeBaseState()
  const activeSpawnCount = base.spawnTokens.filter(t => t.active).length
  assert.ok(activeSpawnCount >= 2, 'Cenário 4 deve ter múltiplas zonas de spawn ativas')

  const result = debugRunFullRoundEnd(base)
  assert.equal(result.ok, true)
  assert.ok(result.drawnCards.length >= activeSpawnCount)
  assert.ok(result.state.lastRoundResolution?.drawnSpawnCards)

  const queue = buildRoundPresentationQueue({
    drawnCards: result.drawnCards,
    extraActivations: result.extraActivations,
  })
  assert.ok(queue.length >= 1)
  for (const item of queue) {
    if (item.kind === 'spawn_card' || item.kind === 'necromancer') {
      assert.ok(item.zoneId.length > 0, 'cada etapa de spawn deve trazer zoneId para centralizar a câmera')
    }
  }
})
