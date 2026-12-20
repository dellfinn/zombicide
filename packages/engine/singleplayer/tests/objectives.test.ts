import test from 'node:test'
import assert from 'node:assert/strict'
import { createSoloMatch, dispatchSoloCommand } from '../solo.ts'
import {
  executeSoloCommandSequence,
  planMoveAndPickupObjective,
} from '../tacticalClickPlan.ts'
import { checkPoolConservation } from '../../spawning/index.ts'
import { checkInventoryConservation } from '../../inventory/index.ts'
import type { SoloMatchState } from '../types.ts'

function placeActiveSurvivorAt(state: SoloMatchState, zoneId: string): SoloMatchState {
  const activeParticipant = state.match.participants.find(
    p => p.playerId === state.match.activePlayerId,
  )!
  const charId = activeParticipant.characterId
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [charId]: {
          ...state.match.characters[charId],
          zoneId,
          actionsRemaining: 3,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [charId]: {
            ...state.match.navigation.entities[charId],
            zoneId,
            actionsRemaining: 3,
          },
        },
      },
    },
  }
}

test('Quest 0: coletar objetivo azul concede +5 XP, destrava porta azul e bloqueia recoleta', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann'],
    difficulty: 'normal',
    seed: 2026,
  })

  const blueToken = state.match.mission.objectiveTokens?.['q0-obj-blue']
  assert.ok(blueToken, 'Quest 0 deve possuir o token de objetivo azul q0-obj-blue')
  assert.equal(blueToken.taken, false)
  assert.equal(blueToken.revealed, true)

  const blueDoor = state.match.missionDefinition.coloredDoors?.find(d => d.color === 'blue')
  assert.ok(blueDoor, 'Quest 0 deve possuir porta azul configurada')
  assert.equal(state.match.navigation.graph.doors[blueDoor.doorId]?.state, 'locked')
  assert.equal(state.match.navigation.graph.doors[blueDoor.doorId]?.metadata?.color, 'blue')

  // Tentar coletar fora da zona do objetivo falha sem alterar revisão
  const revBefore = state.match.revision
  const wrongZone = dispatchSoloCommand(state, { type: 'pickup_objective' })
  assert.equal(wrongZone.ok, false)
  assert.equal(wrongZone.errorCode, 'INVALID_OBJECTIVE')
  assert.equal(wrongZone.state.match.revision, revBefore)

  // Posiciona Clovis na zona do objetivo azul e coleta
  state = placeActiveSurvivorAt(state, blueToken.zoneId)
  const pickup = dispatchSoloCommand(state, { type: 'pickup_objective' })
  assert.equal(pickup.ok, true, pickup.message)
  assert.equal(pickup.state.match.revision, revBefore + 1)
  assert.equal(pickup.state.match.mission.objectiveTokens?.['q0-obj-blue']?.taken, true)
  assert.equal(pickup.state.match.characters.clovis.xp, 5)
  assert.equal(pickup.state.match.characters.clovis.actionsRemaining, 2)
  assert.equal(pickup.state.match.navigation.graph.doors[blueDoor.doorId]?.state, 'closed')
  assert.match(pickup.message, /\+5 XP/i)

  // Não pode coletar o mesmo objetivo duas vezes
  const again = dispatchSoloCommand(pickup.state, {
    type: 'pickup_objective',
    objectiveId: 'q0-obj-blue',
  })
  assert.equal(again.ok, false)
  assert.equal(again.errorCode, 'OBJECTIVE_ALREADY_TAKEN')
})

test('Quest 0: coletar objetivo verde revela cor, destrava porta verde e ativa spawn verde em match.spawnZones', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann'],
    difficulty: 'normal',
    seed: 2026,
  })

  const greenToken = state.match.mission.objectiveTokens?.['q0-obj-green']
  assert.ok(greenToken, 'Quest 0 deve possuir o token de objetivo verde q0-obj-green')
  assert.equal(greenToken.revealed, false)

  const greenDoor = state.match.missionDefinition.coloredDoors?.find(d => d.color === 'green')
  assert.ok(greenDoor, 'Quest 0 deve possuir porta verde configurada')
  assert.equal(state.match.navigation.graph.doors[greenDoor.doorId]?.state, 'locked')
  assert.equal(state.match.navigation.graph.doors[greenDoor.doorId]?.metadata?.color, 'green')

  const greenSpawn = state.match.missionDefinition.coloredSpawnZones?.find(s => s.color === 'green')
  assert.ok(greenSpawn, 'Quest 0 deve possuir zona de spawn verde configurada')
  assert.equal(state.match.spawnZones.includes(greenSpawn.zoneId), false)

  state = placeActiveSurvivorAt(state, greenToken.zoneId)
  const pickup = dispatchSoloCommand(state, { type: 'pickup_objective' })
  assert.equal(pickup.ok, true, pickup.message)
  assert.equal(pickup.state.match.mission.objectiveTokens?.['q0-obj-green']?.taken, true)
  assert.equal(pickup.state.match.mission.objectiveTokens?.['q0-obj-green']?.revealed, true)
  assert.equal(pickup.state.match.navigation.graph.doors[greenDoor.doorId]?.state, 'closed')
  assert.equal(pickup.state.match.spawnZones.includes(greenSpawn.zoneId), true)
  assert.equal(
    pickup.state.spawnTokens.some(t => t.zoneId === greenSpawn.zoneId && t.color === 'green' && t.active),
    true,
  )
})

test('Comando interact delega para pickup_objective quando há objetivo disponível na zona atual', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann'],
    difficulty: 'normal',
    seed: 2026,
  })

  const redToken = state.match.mission.objectiveTokens?.['q0-obj-red-1']
  assert.ok(redToken, 'Quest 0 deve possuir o token de objetivo vermelho q0-obj-red-1')

  state = placeActiveSurvivorAt(state, redToken.zoneId)
  const res = dispatchSoloCommand(state, { type: 'interact' })
  assert.equal(res.ok, true, res.message)
  assert.equal(res.state.match.mission.objectiveTokens?.['q0-obj-red-1']?.taken, true)
  assert.equal(res.state.match.characters.clovis.xp, 5)
})

test('Quest 1: objetivo azul dispara spawn_necromancer_or_abomination preservando conservação de miniaturas', () => {
  let state = createSoloMatch({
    scenarioId: 1,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann', 'samson', 'silas'],
    difficulty: 'normal',
    seed: 101,
  })

  const blueToken = state.match.mission.objectiveTokens?.['q1-obj-blue']
  assert.ok(blueToken, 'Quest 1 deve possuir o token de objetivo azul q1-obj-blue')

  state = placeActiveSurvivorAt(state, blueToken.zoneId)
  const res = dispatchSoloCommand(state, { type: 'pickup_objective' })
  assert.equal(res.ok, true, res.message)
  assert.equal(res.state.match.mission.objectiveTokens?.['q1-obj-blue']?.taken, true)
  assert.equal(
    res.state.match.enemies.some(e => e.typeId === 'necromancer' && e.zoneId === blueToken.zoneId),
    true,
    'Deveria spawnar Necromante na zona do objetivo azul da Quest 1',
  )
  assert.equal(checkPoolConservation(res.state.match.spawning).valid, true)
  assert.equal(
    checkInventoryConservation(
      res.state.match.equipmentDeck,
      Object.values(res.state.match.inventories),
      res.state.match.conservation.expectedEquipmentCards,
    ).valid,
    true,
  )
})

test('Quest 3: coletar todos os objetivos conclui a missão com vitória e preserva conservação', () => {
  let state = createSoloMatch({
    scenarioId: 3,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann', 'samson', 'silas'],
    difficulty: 'normal',
    seed: 303,
  })

  const tokens = Object.values(state.match.mission.objectiveTokens ?? {})
  assert.ok(tokens.length > 0, 'Quest 3 deve possuir tokens de objetivo')

  for (const token of tokens) {
    state = placeActiveSurvivorAt(state, token.zoneId)
    const res = dispatchSoloCommand(state, { type: 'pickup_objective', objectiveId: token.id })
    assert.equal(res.ok, true, `Falha ao coletar objetivo ${token.id} em ${token.zoneId}: ${res.message}`)
    state = res.state
    assert.equal(checkPoolConservation(state.match.spawning).valid, true)
  }

  assert.equal(state.match.mission.status, 'victory')
  assert.match(state.match.mission.outcomeReason ?? '', /THE SHEPHERDS/i)
})

function openDoorInState(state: SoloMatchState, doorId: string): SoloMatchState {
  const nextConnections = { ...state.match.navigation.graph.connections }
  for (const [connId, conn] of Object.entries(nextConnections)) {
    if (conn.doorId === doorId) {
      nextConnections[connId] = {
        ...conn,
        passage: 'open',
        visibility: 'open',
      }
    }
  }
  return {
    ...state,
    match: {
      ...state.match,
      navigation: {
        ...state.match.navigation,
        graph: {
          ...state.match.navigation.graph,
          doors: {
            ...state.match.navigation.graph.doors,
            [doorId]: {
              ...state.match.navigation.graph.doors[doorId],
              state: 'open',
            },
          },
          connections: nextConnections,
        },
      },
    },
  }
}

test('Quest 0: clicar em objetivo adjacente com porta aberta move e coleta em 1 clique (caso Nelly)', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['nelly', 'clovis', 'baldric', 'ann'],
    difficulty: 'normal',
    seed: 2026,
  })

  // Nelly em t0:s (adjacente ao objetivo azul em t0:se), com porta t0:door:d2 ainda fechada
  state = placeActiveSurvivorAt(state, 't0:s')
  const blocked = planMoveAndPickupObjective(state, 'q0-obj-blue', 'nelly')
  assert.equal(blocked.ok, false)
  assert.equal(blocked.reasonCode, 'UNREACHABLE')

  // Abre a porta t0:door:d2 entre t0:s e t0:se
  state = openDoorInState(state, 't0:door:d2')

  // Nelly tem 1 ação livre de movimento: entrar em t0:se custa 0 PA + coletar 1 PA = 1 PA total
  const plan = planMoveAndPickupObjective(state, 'q0-obj-blue', 'nelly')
  assert.equal(plan.ok, true, plan.message)
  assert.equal(plan.willPickup, true)
  assert.equal(plan.moveSteps, 1)
  assert.equal(plan.moveApCost, 0)
  assert.equal(plan.pickupApCost, 1)
  assert.equal(plan.totalApCost, 1)
  assert.deepEqual(plan.commands, [
    { type: 'move', targetZoneId: 't0:se' },
    { type: 'pickup_objective', objectiveId: 'q0-obj-blue' },
  ])

  const exec = executeSoloCommandSequence(state, plan.commands)
  assert.equal(exec.ok, true)
  assert.equal(exec.finalState.match.characters.nelly.zoneId, 't0:se')
  assert.equal(exec.finalState.match.mission.objectiveTokens?.['q0-obj-blue']?.taken, true)
  assert.equal(exec.finalState.match.characters.nelly.xp, 5)
  assert.equal(exec.finalState.match.characters.nelly.actionsRemaining, 2)
})

test('planMoveAndPickupObjective move sem coletar quando só há PA para entrar na zona', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis', 'nelly', 'baldric', 'ann'],
    difficulty: 'normal',
    seed: 2026,
  })

  state = openDoorInState(placeActiveSurvivorAt(state, 't0:s'), 't0:door:d2')
  state = {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, actionsRemaining: 1 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          clovis: { ...state.match.navigation.entities.clovis, actionsRemaining: 1 },
        },
      },
    },
  }

  const plan = planMoveAndPickupObjective(state, 'q0-obj-blue', 'clovis')
  assert.equal(plan.ok, true, plan.message)
  assert.equal(plan.willPickup, false)
  assert.equal(plan.totalApCost, 1)
  assert.deepEqual(plan.commands, [{ type: 'move', targetZoneId: 't0:se' }])
})

test('escape_exit evacua sobrevivente, bloqueia re-fuga, avança turno e ignora escapado na Fase dos Zumbis até vitória', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis', 'nelly'],
    difficulty: 'normal',
    seed: 2026,
  })

  const exitZoneId = state.match.exitZoneId!
  assert.ok(exitZoneId, 'Quest 0 deve possuir Exit Zone')

  // Coleta todos os objetivos e coloca apenas Clovis na Exit Zone (Nelly permanece na zona inicial)
  const collectedTokens = Object.fromEntries(
    Object.entries(state.match.mission.objectiveTokens).map(([id, tok]) => [
      id,
      { ...tok, collected: true, collectedBy: 'clovis' },
    ]),
  )
  state = {
    ...state,
    match: {
      ...state.match,
      enemies: state.match.enemies.filter(e => e.zoneId !== exitZoneId),
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, zoneId: exitZoneId, actionsRemaining: 3 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          clovis: { ...state.match.navigation.entities.clovis, zoneId: exitZoneId, actionsRemaining: 3 },
        },
      },
      mission: {
        ...state.match.mission,
        objectiveTokens: collectedTokens,
        survivors: {
          ...state.match.mission.survivors,
          clovis: { ...state.match.mission.survivors.clovis, zoneId: exitZoneId },
        },
      },
    },
  }

  // 1. Clovis escapa: fica escaped=true, actionsRemaining=0, e o turno avança automaticamente para Nelly
  const esc1 = dispatchSoloCommand(state, { type: 'escape_exit' })
  assert.equal(esc1.ok, true, esc1.message)
  state = esc1.state
  assert.equal(state.match.mission.survivors.clovis?.escaped, true)
  assert.equal(state.match.characters.clovis.actionsRemaining, 0)
  assert.equal(state.match.mission.status, 'in_progress')
  const activeAfterEsc1 = state.match.participants.find(p => p.playerId === state.match.activePlayerId)!
  assert.equal(activeAfterEsc1.characterId, 'nelly', 'Turno deve avançar imediatamente para Nelly')

  // 2. Não permite selecionar Clovis novamente após escapar
  const selClovis = dispatchSoloCommand(state, { type: 'select_active_survivor', characterId: 'clovis' })
  assert.equal(selClovis.ok, false)
  assert.equal(selClovis.errorCode, 'SURVIVOR_ESCAPED')

  // 3. Se Nelly encerrar o turno sem escapar, Fase dos Zumbis ignora Clovis e Rodada 2 pula Clovis
  const clovisHealthBefore = state.match.characters.clovis.health
  const endNelly = dispatchSoloCommand(state, { type: 'end_turn' })
  assert.equal(endNelly.ok, true, endNelly.message)
  state = endNelly.state
  assert.equal(state.match.round, 2)
  assert.equal(state.match.characters.clovis.health, clovisHealthBefore)
  assert.equal(state.match.characters.clovis.actionsRemaining, 0, 'Sobrevivente escapado não deve restaurar ações')
  const activeRound2 = state.match.participants.find(p => p.playerId === state.match.activePlayerId)!
  assert.equal(activeRound2.characterId, 'nelly', 'Rodada 2 deve ativar apenas Nelly')

  // 4. Nelly chega à Exit Zone limpa e escapa por último: vitória imediata!
  state = {
    ...state,
    match: {
      ...state.match,
      enemies: state.match.enemies.filter(e => e.zoneId !== exitZoneId),
      characters: {
        ...state.match.characters,
        nelly: { ...state.match.characters.nelly, zoneId: exitZoneId, actionsRemaining: 3 },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          nelly: { ...state.match.navigation.entities.nelly, zoneId: exitZoneId, actionsRemaining: 3 },
        },
      },
      mission: {
        ...state.match.mission,
        survivors: {
          ...state.match.mission.survivors,
          nelly: { ...state.match.mission.survivors.nelly, zoneId: exitZoneId },
        },
      },
    },
  }
  const esc2 = dispatchSoloCommand(state, { type: 'escape_exit' })
  assert.equal(esc2.ok, true, esc2.message)
  state = esc2.state
  assert.equal(state.match.mission.survivors.nelly?.escaped, true)
  assert.equal(state.match.mission.status, 'victory')
})

test('descartar item com bônus de descarte (apples/salted-meat/water) via discard e reorganize concede XP e level-up', () => {
  let state = createSoloMatch({
    scenarioId: 0,
    characterIds: ['clovis'],
    difficulty: 'normal',
    seed: 2026,
  })

  // Coloca Maçãs e Água na mochila de Clovis com 6 XP (a 1 XP do nível Amarelo)
  state = {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        clovis: { ...state.match.characters.clovis, xp: 6, actionsRemaining: 3 },
      },
      inventories: {
        ...state.match.inventories,
        clovis: {
          ...state.match.inventories.clovis,
          backpack: [
            ...state.match.inventories.clovis.backpack,
            { instanceId: 'test-apples#1', definitionId: 'apples' },
            { instanceId: 'test-water#1', definitionId: 'water' },
          ],
        },
      },
    },
  }

  // 1. Descarte gratuito (0 PA) de Maçãs deve conceder +1 XP e subir para Amarelo (7 XP)
  const discRes = dispatchSoloCommand(state, { type: 'discard', instanceId: 'test-apples#1' })
  assert.equal(discRes.ok, true, discRes.message)
  state = discRes.state
  assert.equal(state.match.characters.clovis.xp, 7)
  assert.equal(state.match.characters.clovis.dangerLevel, 'yellow')
  assert.equal(state.match.characters.clovis.actionsRemaining, 4, 'Subir para Amarelo deve conceder +1 PA imediato')
  assert.equal(state.stats.totalXpEarned, 1)

  // 2. Descarte dentro de reorganize também deve conceder +1 XP (Água -> 8 XP)
  const reorgRes = dispatchSoloCommand(state, {
    type: 'reorganize',
    free: true,
    operations: [{ type: 'discard', instanceId: 'test-water#1' }],
  })
  assert.equal(reorgRes.ok, true, reorgRes.message)
  state = reorgRes.state
  assert.equal(state.match.characters.clovis.xp, 8)
  assert.equal(state.stats.totalXpEarned, 2)
})
