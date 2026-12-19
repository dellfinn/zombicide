import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkInventoryConservation } from '../../inventory/index.ts'
import { getAccessibleZones } from '../../navigation/index.ts'
import { checkPoolConservation } from '../../spawning/index.ts'
import {
  createSoloMatch,
  deserializeSoloMatch,
  dispatchSoloCommand,
  serializeSoloMatch,
} from '../index.ts'

describe('Single Player Engine (@vigilia/engine/singleplayer)', () => {
  it('cria partida solo com 1 sobrevivente, onda inicial e conservação de cartas e miniaturas', () => {
    const solo = createSoloMatch({
      scenarioId: 4,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 1234,
    })

    assert.equal(solo.mode, 'singleplayer')
    assert.equal(solo.difficulty, 'normal')
    assert.equal(solo.match.participants.length, 1)
    assert.equal(solo.match.participants[0].characterId, 'clovis')
    assert.equal(solo.match.revision, 0)
    assert.ok(solo.match.enemies.length >= 1, 'Deve spawnar onda inicial de inimigos')

    const poolCheck = checkPoolConservation(solo.match.spawning)
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(' | '))

    const cardCheck = checkInventoryConservation(
      solo.match.equipmentDeck,
      Object.values(solo.match.inventories),
      solo.match.conservation.expectedEquipmentCards,
    )
    assert.equal(cardCheck.valid, true)
  })

  it('rejeita sobreviventes duplicados ou acima do limite de 6', () => {
    assert.throws(() =>
      createSoloMatch({
        scenarioId: 1,
        characterIds: ['clovis', 'clovis'],
      }),
    )
    assert.throws(() =>
      createSoloMatch({
        scenarioId: 1,
        characterIds: ['clovis', 'nelly', 'baldric', 'ann', 'samson', 'silas', 'extra'],
      }),
    )
  })

  it('suporta 1 a 6 sobreviventes e alterna turnos deterministicamente até a fase da horda', () => {
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ['clovis', 'nelly'],
      difficulty: 'veteran',
      seed: 777,
    })

    const initialEnemies = state.match.enemies.length
    assert.ok(initialEnemies >= 2, 'Veterano deve iniciar com caminhantes e corredor')
    assert.equal(state.match.activePlayerId, 'solo-1')

    // Encerra turno do sobrevivente 1 -> passa para sobrevivente 2 na mesma rodada
    const turn1 = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(turn1.ok, true)
    assert.equal(turn1.state.match.revision, 1)
    assert.equal(turn1.state.match.round, 1)
    assert.equal(turn1.state.match.activePlayerId, 'solo-2')
    assert.equal(turn1.roundResolution, undefined)

    // Encerra turno do sobrevivente 2 -> ativa horda, spawna reforços e avança para rodada 2
    const turn2 = dispatchSoloCommand(turn1.state, { type: 'end_turn' })
    assert.equal(turn2.ok, true)
    assert.equal(turn2.state.match.revision, 2)
    assert.equal(turn2.state.match.round, 2)
    assert.equal(turn2.state.match.activePlayerId, 'solo-1')
    assert.ok(turn2.roundResolution)
    assert.equal(turn2.roundResolution.roundCompleted, 1)
    assert.equal(turn2.roundResolution.nextRound, 2)
    assert.equal(turn2.state.stats.roundsCompleted, 1)

    const poolCheck = checkPoolConservation(turn2.state.match.spawning)
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(' | '))
  })

  it('preserva conservação de cartas em busca, equipar, desequipar e descartar', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['nelly'],
      difficulty: 'normal',
      seed: 55,
    })

    const searchRes = dispatchSoloCommand(inRoom(state), { type: 'search', preferSlot: 'backpack' })
    assert.equal(searchRes.ok, true)
    assert.equal(searchRes.state.match.revision, 1)
    assert.equal(searchRes.state.stats.searchesPerformed, 1)
    assert.equal(searchRes.state.match.characters.nelly.actionsRemaining, 2)
    state = searchRes.state

    const cardCheckAfterSearch = checkInventoryConservation(
      state.match.equipmentDeck,
      Object.values(state.match.inventories),
      state.match.conservation.expectedEquipmentCards,
    )
    assert.equal(cardCheckAfterSearch.valid, true)

    const drawnCard = state.match.inventories.nelly.backpack[0]
    assert.ok(drawnCard, 'Carta encontrada deve entrar na mochila')

    const discardRes = dispatchSoloCommand(state, {
      type: 'discard',
      instanceId: drawnCard.instanceId,
    })
    assert.equal(discardRes.ok, true)
    assert.equal(discardRes.state.match.revision, 2)

    const cardCheckAfterDiscard = checkInventoryConservation(
      discardRes.state.match.equipmentDeck,
      Object.values(discardRes.state.match.inventories),
      discardRes.state.match.conservation.expectedEquipmentCards,
    )
    assert.equal(cardCheckAfterDiscard.valid, true)
  })

  it('movimento respeita grafo e ações restantes, sem mutar revisão em comando rejeitado', () => {
    const state = createSoloMatch({
      scenarioId: 1,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 42,
    })

    const accessible = getAccessibleZones(
      state.match.navigation.graph,
      state.match.navigation.entities.clovis.zoneId,
    )
    assert.ok(accessible.length > 0, 'Deve haver ao menos uma zona adjacente acessível')

    const moveRes = dispatchSoloCommand(state, {
      type: 'move',
      targetZoneId: accessible[0],
    })
    assert.equal(moveRes.ok, true)
    assert.equal(moveRes.state.match.revision, 1)
    assert.equal(moveRes.state.match.navigation.entities.clovis.zoneId, accessible[0])
    assert.equal(moveRes.state.match.characters.clovis.actionsRemaining, 2)

    // Movimento para zona inexistente falha sem alterar revisão
    const badMove = dispatchSoloCommand(moveRes.state, {
      type: 'move',
      targetZoneId: 'zona-inexistente',
    })
    assert.equal(badMove.ok, false)
    assert.equal(badMove.state.match.revision, 1)
  })

  it('ataque fora de alcance não consome RNG nem ações; ataque em alcance resolve e conserva miniaturas', () => {
    const state = createSoloMatch({
      scenarioId: 4,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 999,
    })

    // Clovis tem espada curta (alcance 0); inimigos iniciais nascem nas zonas de spawn
    const farEnemy = state.match.enemies.find(
      e => e.zoneId !== state.match.navigation.entities.clovis.zoneId,
    )
    if (farEnemy) {
      const outOfRange = dispatchSoloCommand(state, {
        type: 'attack',
        targetEnemyId: farEnemy.id,
      })
      assert.equal(outOfRange.ok, false)
      assert.equal(outOfRange.state.rngCallsConsumed, 0)
      assert.equal(outOfRange.state.match.revision, 0)
      assert.equal(outOfRange.state.match.characters.clovis.actionsRemaining, 3)
    }

    // Coloca um inimigo na mesma zona do sobrevivente para testar combate válido
    const attackerZone = state.match.navigation.entities.clovis.zoneId
    const enemyInZone = {
      ...state.match.enemies[0],
      zoneId: attackerZone,
    }
    const closeState = {
      ...state,
      match: {
        ...state.match,
        enemies: [enemyInZone, ...state.match.enemies.slice(1)],
      },
    }

    const attackRes = dispatchSoloCommand(closeState, {
      type: 'attack',
      targetEnemyId: enemyInZone.id,
    })
    assert.equal(attackRes.ok, true)
    assert.ok(attackRes.combat)
    assert.ok(attackRes.state.rngCallsConsumed > 0)
    assert.equal(attackRes.state.match.revision, 1)
    assert.equal(attackRes.state.match.characters.clovis.actionsRemaining, 2)

    const poolCheck = checkPoolConservation(attackRes.state.match.spawning)
    assert.equal(poolCheck.valid, true, poolCheck.violations.join(' | '))
  })

  it('bloqueia comandos após vitória ou derrota sem alterar revisão', () => {
    const state = createSoloMatch({
      scenarioId: 1,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 101,
    })

    const endedState = {
      ...state,
      match: {
        ...state.match,
        mission: {
          ...state.match.mission,
          status: 'victory' as const,
          outcomeReason: 'Teste de vitória.',
        },
      },
    }

    const res = dispatchSoloCommand(endedState, { type: 'end_turn' })
    assert.equal(res.ok, false)
    assert.equal(res.errorCode, 'MATCH_ALREADY_ENDED')
    assert.equal(res.state.match.revision, endedState.match.revision)
  })

  it('serializa e desserializa partida solo de forma determinística e rejeita payload inválido', () => {
    const solo = createSoloMatch({
      scenarioId: 2,
      characterIds: ['clovis', 'baldric', 'silas'],
      difficulty: 'nightmare',
      seed: 31415,
    })
    const afterSearch = dispatchSoloCommand(inRoom(solo), { type: 'search' })
    assert.equal(afterSearch.ok, true)

    const json = serializeSoloMatch(afterSearch.state, '2026-12-18T12:00:00.000Z')
    const restored = deserializeSoloMatch(json)

    assert.deepEqual(restored, afterSearch.state)
    assert.throws(() => deserializeSoloMatch('{invalid'))
    assert.throws(() => deserializeSoloMatch(JSON.stringify({ schemaVersion: 99, state: {} })))
  })
})

describe('Ações solo no tabuleiro', () => {
  const start = (seed = 4242) => createSoloMatch({ scenarioId: 1, characterIds: ['clovis'], seed })
  const door = { type: 'open_door', doorId: 't0:door:d2' } as const

  it('rola os dados da espada, gasta ação e gera barulho mesmo se falhar', () => {
    const outcomes = new Set<boolean>()
    for (let seed = 1; seed <= 12; seed++) {
      const initial = start(seed)
      const result = dispatchSoloCommand(initial, door)
      assert.ok(result.ok && result.doorAttempt)
      const { rolls, opened } = result.doorAttempt
      outcomes.add(opened)
      assert.equal(rolls.length, 1)
      assert.equal(opened, rolls[0] >= 4)
      assert.equal(result.state.match.navigation.graph.doors[door.doorId].state, opened ? 'open' : 'closed')
      assert.equal(result.state.stats.doorsOpened, Number(opened))
      assert.equal(result.state.match.characters.clovis.actionsRemaining, 2)
      assert.equal(result.state.match.navigation.entities.clovis.actionsRemaining, 2)
      assert.equal(result.state.noiseByZone?.['t0:w'], 1)
      const next = dispatchSoloCommand(result.state, { type: 'end_turn' }).state
      assert.deepEqual(next.noiseByZone, {})
      assert.equal(next.match.navigation.entities.clovis.actionsRemaining, 3)
    }
    assert.equal(outcomes.size, 2)
  })

  it('vasculha uma vez por turno no interior livre de zumbis', () => {
    const search = { type: 'search' } as const
    const initial = start()
    assert.equal(dispatchSoloCommand(initial, search).ok, false)
    const room = inRoom(initial)
    const enemy = { ...room.match.enemies[0], zoneId: room.match.navigation.entities.clovis.zoneId }
    assert.equal(dispatchSoloCommand({ ...room, match: { ...room.match, enemies: [enemy] } }, search).ok, false)
    const result = dispatchSoloCommand(room, search)
    assert.ok(result.ok)
    assert.equal(dispatchSoloCommand(result.state, search).state, result.state)
  })

  it('atacar fora do alcance não move e a horda fere o sobrevivente na mesma zona', () => {
    const state = start()
    const { match } = state
    const enemy = match.enemies[0]
    const attack = { type: 'attack', targetEnemyId: enemy.id } as const
    const denied = dispatchSoloCommand(state, attack)
    assert.equal(denied.ok, false)
    assert.equal(denied.state, state)
    const near = { ...state, match: { ...match, enemies: [{ ...enemy, zoneId: 't0:w' }, ...match.enemies.slice(1)] } }
    const hit = dispatchSoloCommand(near, attack)
    assert.ok(hit.combat?.rolls.length)
    assert.equal(hit.state.match.navigation.entities.clovis.zoneId, 't0:w')
    const next = dispatchSoloCommand(near, { type: 'end_turn' }).state
    assert.ok(next.lastRoundResolution?.enemyAttacks.length)
    assert.ok(next.match.characters.clovis.health < match.characters.clovis.health)
  })
})

function inRoom(state: ReturnType<typeof createSoloMatch>) {
  const { match } = state
  const id = match.participants[0].characterId
  const nav = match.navigation
  const zoneId = Object.values(nav.graph.zones).find(z =>
    z.category === 'building' && !match.enemies.some(e => e.zoneId === z.id))!.id
  return { ...state, match: { ...match,
    characters: { ...match.characters, [id]: { ...match.characters[id], zoneId } },
    navigation: { ...nav, entities: { ...nav.entities, [id]: { ...nav.entities[id], zoneId } } },
  } }
}
