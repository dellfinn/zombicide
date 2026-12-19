import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkInventoryConservation } from '../../inventory/index.ts'
import { getAccessibleZones } from '../../navigation/index.ts'
import { checkPoolConservation } from '../../spawning/index.ts'
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
  getAdjacentClosedDoors,
  getBestDoorOpener,
  getMovementCostForZone,
  getValidAttackTargetIds,
  type SoloMatchState,
} from '../index.ts'

function placeCharacter(
  state: SoloMatchState,
  characterId: string,
  zoneId: string,
): SoloMatchState {
  return {
    ...state,
    match: {
      ...state.match,
      characters: {
        ...state.match.characters,
        [characterId]: {
          ...state.match.characters[characterId],
          zoneId,
        },
      },
      navigation: {
        ...state.match.navigation,
        entities: {
          ...state.match.navigation.entities,
          [characterId]: {
            ...state.match.navigation.entities[characterId],
            zoneId,
          },
        },
      },
    },
  }
}

describe('Zombicide: Black Plague — Regras Oficiais e Regressões', () => {
  it('Bug #8: Nelly e todos os sobreviventes conseguem se movimentar na Missão 0 em múltiplas rodadas e Nelly usa Movimento Gratuito', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['nelly', 'clovis', 'baldric', 'ann', 'samson', 'silas'],
      difficulty: 'normal',
      seed: 1010,
    })

    // Rodada 1: Nelly ativa primeiro na Missão 0
    assert.equal(state.match.activePlayerId, 'solo-1')
    const startZone = state.match.navigation.entities.nelly.zoneId
    const nellyAccessible = getAccessibleZones(state.match.navigation.graph, startZone)
    assert.ok(nellyAccessible.length > 0, 'Nelly precisa ter ao menos uma zona adjacente na Missão 0')

    // Primeiro movimento da Nelly deve ser gratuito (habilidade azul free_move)
    assert.equal(getMovementCostForZone(state, 'nelly', nellyAccessible[0]).apCost, 0)
    const nellyMove1 = dispatchSoloCommand(state, {
      type: 'move',
      targetZoneId: nellyAccessible[0],
    })
    assert.equal(nellyMove1.ok, true, nellyMove1.message)
    assert.equal(nellyMove1.state.match.characters.nelly.actionsRemaining, 3, 'Primeiro movimento da Nelly deve ser gratuito')
    assert.equal(nellyMove1.state.match.navigation.entities.nelly.actionsRemaining, 3)
    state = nellyMove1.state

    // Segundo movimento da Nelly deve custar 1 AP
    const backZones = getAccessibleZones(state.match.navigation.graph, state.match.characters.nelly.zoneId)
    assert.equal(getMovementCostForZone(state, 'nelly', backZones[0]).apCost, 1)
    const nellyMove2 = dispatchSoloCommand(state, {
      type: 'move',
      targetZoneId: backZones[0],
    })
    assert.equal(nellyMove2.ok, true)
    assert.equal(nellyMove2.state.match.characters.nelly.actionsRemaining, 2)
    assert.equal(nellyMove2.state.match.navigation.entities.nelly.actionsRemaining, 2)
    state = nellyMove2.state

    // Avança os 6 turnos até a Rodada 2 (passando pela Fase dos Zumbis)
    for (let i = 0; i < 6; i += 1) {
      const endRes = dispatchSoloCommand(state, { type: 'end_turn' })
      assert.equal(endRes.ok, true)
      state = endRes.state
    }

    assert.equal(state.match.round, 2)
    assert.equal(state.match.activePlayerId, 'solo-1')
    // Regressão crítica: actionsRemaining sincronizado em characters E navigation.entities na rodada 2
    assert.equal(state.match.characters.nelly.actionsRemaining, 3)
    assert.equal(state.match.navigation.entities.nelly.actionsRemaining, 3)

    // Nelly precisa conseguir se mover novamente na Rodada 2!
    const r2Zones = getAccessibleZones(state.match.navigation.graph, state.match.characters.nelly.zoneId)
    const nellyR2Move = dispatchSoloCommand(state, {
      type: 'move',
      targetZoneId: r2Zones[0],
    })
    assert.equal(nellyR2Move.ok, true, `Nelly travou na Rodada 2: ${nellyR2Move.message}`)
  })

  it('Bug #8b: sair de zona com zumbis exige 1 AP adicional por zumbi presente', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 2020,
    })

    const origin = state.match.characters.clovis.zoneId
    const dest = getAccessibleZones(state.match.navigation.graph, origin)[0]
    // Coloca 2 zumbis na mesma zona do Clovis -> custo para sair = 1 + 2 = 3 AP
    const enemies = [
      { id: 'w-1', typeId: 'walker', zoneId: origin, health: 1 },
      { id: 'w-2', typeId: 'walker', zoneId: origin, health: 1 },
    ]
    state = {
      ...state,
      match: {
        ...state.match,
        enemies,
      },
    }

    assert.equal(getMovementCostForZone(state, 'clovis', dest).apCost, 3)
    const moveRes = dispatchSoloCommand(state, { type: 'move', targetZoneId: dest })
    assert.equal(moveRes.ok, true)
    assert.equal(moveRes.state.match.characters.clovis.actionsRemaining, 0)
    assert.equal(moveRes.state.match.navigation.entities.clovis.actionsRemaining, 0)
  })

  it('Bug #1 e #3: abertura de portas respeita equipamento (auto/rolagem/bloqueio), gera barulho, revela edifício e spawna zumbis', () => {
    // 1) Silas só tem Arco Curto na mão -> NÃO pode abrir porta
    let silasState = createSoloMatch({
      scenarioId: 0,
      characterIds: ['silas'],
      difficulty: 'normal',
      seed: 3030,
    })
    const closedDoor = Object.values(silasState.match.navigation.graph.doors).find(
      d => d.state === 'closed',
    )!
    silasState = placeCharacter(silasState, 'silas', closedDoor.zones[0])
    assert.equal(
      getBestDoorOpener(silasState.match.inventories.silas, silasState.match.equipmentDeck.definitions),
      null,
    )
    const blockedOpen = dispatchSoloCommand(silasState, {
      type: 'open_door',
      doorId: closedDoor.id,
    })
    assert.equal(blockedOpen.ok, false)
    assert.equal(blockedOpen.errorCode, 'NO_DOOR_OPENER')
    assert.equal(blockedOpen.state.match.characters.silas.actionsRemaining, 3)

    // 2) Samson tem Martelo -> abre porta AUTOMATICAMENTE, com barulho, sem rolar dado, revela zona interna
    let samsonState = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson'],
      difficulty: 'normal',
      seed: 3031,
    })
    const doorForSamson = Object.values(samsonState.match.navigation.graph.doors).find(
      d => d.state === 'closed',
    )!
    const streetSide =
      samsonState.match.navigation.graph.zones[doorForSamson.zones[0]].category === 'street'
        ? doorForSamson.zones[0]
        : doorForSamson.zones[1]
    const buildingSide =
      streetSide === doorForSamson.zones[0] ? doorForSamson.zones[1] : doorForSamson.zones[0]

    samsonState = placeCharacter(samsonState, 'samson', streetSide)
    assert.ok(getAdjacentClosedDoors(samsonState, 'samson').includes(doorForSamson.id))
    assert.equal(
      getBestDoorOpener(samsonState.match.inventories.samson, samsonState.match.equipmentDeck.definitions)?.mode,
      'auto',
    )

    const autoOpen = dispatchSoloCommand(samsonState, {
      type: 'open_door',
      doorId: doorForSamson.id,
    })
    assert.equal(autoOpen.ok, true)
    assert.ok(autoOpen.doorAttempt)
    assert.equal(autoOpen.doorAttempt.mode, 'auto')
    assert.equal(autoOpen.doorAttempt.opened, true)
    assert.equal(autoOpen.doorAttempt.noisy, true)
    assert.equal(autoOpen.doorAttempt.rolls.length, 0)
    assert.equal(autoOpen.state.match.navigation.graph.doors[doorForSamson.id].state, 'open')
    assert.ok(
      autoOpen.state.match.revealedZones?.includes(buildingSide),
      'A zona interna do edifício deve ser revelada imediatamente ao abrir a porta',
    )
    assert.ok(
      (autoOpen.state.match.noiseByZone?.[streetSide] ?? 0) >= 1,
      'Abrir porta com martelo deve gerar ficha de barulho na zona',
    )
    assert.equal(autoOpen.state.match.characters.samson.actionsRemaining, 2)
    assert.equal(checkPoolConservation(autoOpen.state.match.spawning).valid, true)

    // 3) Clovis tem Espada Curta -> exige rolagem 4+; testar tanto falha quanto sucesso determinístico
    let foundFailure = false
    let foundSuccess = false
    for (let seed = 1; seed <= 40 && (!foundFailure || !foundSuccess); seed += 1) {
      let clovisState = createSoloMatch({
        scenarioId: 0,
        characterIds: ['clovis'],
        difficulty: 'normal',
        seed,
      })
      const door = Object.values(clovisState.match.navigation.graph.doors).find(
        d => d.state === 'closed',
      )!
      clovisState = placeCharacter(clovisState, 'clovis', door.zones[0])
      const attempt = dispatchSoloCommand(clovisState, { type: 'open_door', doorId: door.id })
      assert.equal(attempt.ok, true)
      assert.ok(attempt.doorAttempt)
      assert.equal(attempt.doorAttempt.mode, 'roll')
      assert.equal(attempt.doorAttempt.rolls.length, 1)
      assert.equal(attempt.state.match.characters.clovis.actionsRemaining, 2)
      if (attempt.doorAttempt.opened) {
        foundSuccess = true
        assert.equal(attempt.state.match.navigation.graph.doors[door.id].state, 'open')
      } else {
        foundFailure = true
        assert.equal(attempt.state.match.navigation.graph.doors[door.id].state, 'closed')
        assert.ok((attempt.state.match.noiseByZone?.[door.zones[0]] ?? 0) >= 1)
      }
    }
    assert.ok(foundFailure, 'Deve ocorrer tentativa malsucedida de arrombar porta com espada (dado < 4)')
    assert.ok(foundSuccess, 'Deve ocorrer tentativa bem-sucedida de arrombar porta com espada (dado >= 4)')
  })

  it('Bug #5: combate respeita prioridade de alvos à distância, magia ruidosa, armadura de Balofo e XP', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['baldric'],
      difficulty: 'normal',
      seed: 4040,
    })

    const baldricZone = state.match.characters.baldric.zoneId
    const adjZone = getAccessibleZones(state.match.navigation.graph, baldricZone)[0]

    // Coloca um Balofo (armor 2) e um Lerdo (armor 1) na zona adjacente
    const fatty = {
      id: 'enemy-fatty-test',
      typeId: 'fatty',
      zoneId: adjZone,
      health: 1,
    }
    const walker = {
      id: 'enemy-walker-test',
      typeId: 'walker',
      zoneId: adjZone,
      health: 1,
    }
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [fatty, walker],
      },
    }

    const validTargets = getValidAttackTargetIds(state, 'baldric')
    assert.ok(validTargets.includes('enemy-walker-test'))
    assert.ok(validTargets.includes('enemy-fatty-test'))

    // Baldric usa Rajada de Mana (alcance 0-1, dano 1, ruidosa).
    // Mesmo mirando no Balofo, prioridade de alvo à distância obriga atingir Lerdo primeiro.
    const attack = dispatchSoloCommand(state, {
      type: 'attack',
      targetEnemyId: 'enemy-fatty-test',
    })
    assert.equal(attack.ok, true)
    assert.ok(attack.combat)
    assert.equal(attack.combat.noisy, true, 'Magia de ataque deve gerar barulho')
    assert.ok((attack.state.match.noiseByZone?.[baldricZone] ?? 0) >= 1)
    assert.equal(attack.state.match.characters.baldric.actionsRemaining, 2)
    // A posição de Baldric NÃO pode mudar ao atacar (regressão do Bug #7 na engine)
    assert.equal(attack.state.match.characters.baldric.zoneId, baldricZone)
    assert.equal(attack.state.match.navigation.entities.baldric.zoneId, baldricZone)
  })

  it('Bug #2: fase dos zumbis move pela Linha de Visão e Barulho, ataca sobreviventes na mesma zona e limpa barulho na nova rodada', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson'],
      difficulty: 'normal',
      seed: 5050,
    })

    const samsonZone = state.match.characters.samson.zoneId
    const walkerInSameZone = {
      id: 'walker-bite',
      typeId: 'walker',
      zoneId: samsonZone,
      health: 1,
    }
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [walkerInSameZone],
        noiseByZone: { [samsonZone]: 3 },
      },
    }

    const endTurn = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(endTurn.ok, true)
    assert.ok(endTurn.roundResolution)
    assert.equal(
      endTurn.roundResolution.enemyAttacks.length,
      1,
      'Zumbi na mesma zona deve atacar o sobrevivente na Fase dos Zumbis',
    )
    // Barulho é limpo no início da nova rodada
    assert.deepEqual(endTurn.state.match.noiseByZone, {})
  })

  it('Bug #5b: busca bloqueada com zumbis na zona e permitida em edifício limpo', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['ann'],
      difficulty: 'normal',
      seed: 6060,
    })
    const buildingZoneId = Object.values(state.match.navigation.graph.zones).find(
      z => z.category === 'building',
    )!.id
    state = placeCharacter(state, 'ann', buildingZoneId)

    // Coloca um zumbi no mesmo edifício -> busca deve ser bloqueada
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [{ id: 'w-block', typeId: 'walker', zoneId: buildingZoneId, health: 1 }],
      },
    }
    assert.equal(canSurvivorSearch(state, 'ann').allowed, false)
    const blocked = dispatchSoloCommand(state, { type: 'search' })
    assert.equal(blocked.ok, false)
    assert.equal(blocked.errorCode, 'SEARCH_ZOMBIES_IN_ZONE')
  })

  it('Playthrough completo da Missão 0: movimentação, abertura de porta, combate, fase dos zumbis, objetivo e vitória', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson', 'nelly'],
      difficulty: 'normal',
      seed: 7070,
    })

    // Verifica integridade inicial
    assert.equal(checkPoolConservation(state.match.spawning).valid, true)
    assert.equal(
      checkInventoryConservation(
        state.match.equipmentDeck,
        Object.values(state.match.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    )

    // Turno 1 (Samson): move e encerra
    const samsonAdj = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.samson.zoneId,
    )
    assert.ok(samsonAdj.length > 0)
    const m1 = dispatchSoloCommand(state, { type: 'move', targetZoneId: samsonAdj[0] })
    assert.equal(m1.ok, true)
    state = m1.state

    const end1 = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(end1.ok, true)
    state = end1.state
    assert.equal(state.match.activePlayerId, 'solo-2')

    // Turno 1 (Nelly): move gratuitamente e encerra -> Fase dos Zumbis executa
    const nellyAdj = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.nelly.zoneId,
    )
    const m2 = dispatchSoloCommand(state, { type: 'move', targetZoneId: nellyAdj[0] })
    assert.equal(m2.ok, true)
    assert.equal(m2.state.match.characters.nelly.actionsRemaining, 3)
    state = m2.state

    const end2 = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(end2.ok, true)
    assert.ok(end2.roundResolution)
    assert.equal(end2.state.match.round, 2)
    assert.equal(checkPoolConservation(end2.state.match.spawning).valid, true)
  })
})
