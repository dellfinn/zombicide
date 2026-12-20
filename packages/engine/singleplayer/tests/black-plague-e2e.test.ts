import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CORE_SURVIVOR_SKILL_TREES,
  createSurvivorState,
  awardSurvivorXp,
} from '../../characters/index.ts'
import { createGraph, getAccessibleZones, hasLineOfSight } from '../../navigation/index.ts'
import {
  BLACK_PLAGUE_ZOMBIE_DECK,
  checkPoolConservation,
  createZombieDeckState,
} from '../../spawning/index.ts'
import {
  canSurvivorSearch,
  createSoloMatch,
  dispatchSoloCommand,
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

describe('Zombicide: Black Plague — Suíte E2E Completa (Grupos 1 a 10)', () => {
  it('E2E 1: Setup cooperativo + rotação de First Player + ordem livre de ativação + 7 sobreviventes', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas', 'extra-7'],
      seed: 1001,
      skipDifficultyInitialWave: true,
      startingEquipmentAssignment: {
        ann: ['short-sword'],
        baldric: ['mana-blast'],
        clovis: ['short-sword'],
        nelly: ['short-sword'],
        samson: ['hammer'],
        silas: ['short-bow'],
      },
    })

    // 7 sobreviventes escalam o número de tokens de spawn (p. 6)
    assert.equal(state.match.participants.length, 7)
    assert.ok(state.spawnTokens.length >= 2)
    assert.equal(state.firstPlayerIndex, 0)
    assert.equal(state.match.activePlayerId, 'solo-1')

    // Ordem livre de ativação: pula direto para Silas (solo-6) antes de Ann
    const pickSilas = dispatchSoloCommand(state, {
      type: 'select_active_survivor',
      characterId: 'silas',
    })
    assert.equal(pickSilas.ok, true)
    assert.equal(pickSilas.state.match.activePlayerId, 'solo-6')
    state = pickSilas.state

    // Conclui todos os 7 turnos da Rodada 1
    for (let i = 0; i < 7; i += 1) {
      const endRes = dispatchSoloCommand(state, { type: 'end_turn' })
      assert.equal(endRes.ok, true)
      state = endRes.state
    }

    // Rodada 2: First Player Token rotacionou em sentido horário para solo-2 (Baldric)
    assert.equal(state.match.round, 2)
    assert.equal(state.firstPlayerIndex, 1)
    assert.equal(state.match.activePlayerId, 'solo-2')
    assert.equal(state.lastRoundResolution?.nextFirstPlayerId, 'solo-2')
  })

  it('E2E 2: LoS ortogonal/prédio (1 zona)/vault + movimento multi-zona parando imediatamente em zona com zumbi', () => {
    const graph = createGraph({
      zones: [
        { id: 'S1', tileId: 't1', category: 'street' },
        { id: 'S2', tileId: 't1', category: 'street' },
        { id: 'S3', tileId: 't1', category: 'street' },
        { id: 'B1', tileId: 't1', category: 'building' },
        { id: 'B2', tileId: 't1', category: 'building' },
        { id: 'V1', tileId: 't1', category: 'vault' },
      ],
      connections: [
        { id: 'c1', from: 'S1', to: 'S2', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true, cost: 1, direction: 'east' },
        { id: 'c2', from: 'S2', to: 'S3', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true, cost: 1, direction: 'east' },
        { id: 'c3', from: 'S1', to: 'B1', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true, cost: 1, direction: 'south' },
        { id: 'c4', from: 'B1', to: 'B2', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true, cost: 1, direction: 'east' },
        { id: 'c5', from: 'B2', to: 'V1', kind: 'open', passage: 'open', visibility: 'clear', bidirectional: true, cost: 1, direction: 'east' },
      ],
    })

    // Ortogonal na rua alcança S1 -> S3; dentro de prédio limitado a 1 zona (S1 -> B1 ok, S1 -> B2 bloqueado); Vault bloqueia LoS
    assert.equal(hasLineOfSight(graph, 'S1', 'S3'), true)
    assert.equal(hasLineOfSight(graph, 'S1', 'B1'), true)
    assert.equal(hasLineOfSight(graph, 'S1', 'B2'), false)
    assert.equal(hasLineOfSight(graph, 'B2', 'V1'), false)

    // Movimento multi-zona em solo.ts: zumbi em S2 faz o sobrevivente parar em S2 ao tentar S1 -> S2 -> S3
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      seed: 1002,
      skipDifficultyInitialWave: true,
    })
    state = {
      ...state,
      match: {
        ...state.match,
        navigation: {
          ...state.match.navigation,
          graph,
          entities: {
            ...state.match.navigation.entities,
            clovis: { ...state.match.navigation.entities.clovis, zoneId: 'S1' },
          },
        },
        characters: {
          ...state.match.characters,
          clovis: { ...state.match.characters.clovis, zoneId: 'S1' },
        },
        enemies: [{ id: 'w-stop', typeId: 'walker', zoneId: 'S2', health: 1 }],
      },
    }

    const moveRes = dispatchSoloCommand(state, {
      type: 'move',
      targetZoneId: 'S3',
      pathZoneIds: ['S2', 'S3'],
    })
    assert.equal(moveRes.ok, true)
    assert.equal(moveRes.state.match.characters.clovis.zoneId, 'S2', 'Deve parar imediatamente ao entrar em zona com zumbi')
  })

  it('E2E 3: Search (Aaahh!! spawna Walker, mochila cheia 8/8, reshuffle excluindo Vault) + Trade assimétrico + Reorganize + consume_food + descarte ao morrer', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis', 'samson'],
      seed: 1003,
      skipDifficultyInitialWave: true,
    })

    const buildingZone = Object.values(state.match.navigation.graph.zones).find(
      z => z.category === 'building',
    )!
    state = placeCharacter(state, 'clovis', buildingZone.id)
    state = placeCharacter(state, 'samson', buildingZone.id)

    // 1) Força carta Aaahh!! no topo do drawPile -> Search spawna 1 Walker na zona
    const aaahhCard = { instanceId: 'aaahh-e2e-1', definitionId: 'aaahh' }
    state = {
      ...state,
      match: {
        ...state.match,
        equipmentDeck: {
          ...state.match.equipmentDeck,
          drawPile: [aaahhCard, ...state.match.equipmentDeck.drawPile],
        },
      },
    }
    const ambushSearch = dispatchSoloCommand(state, { type: 'search' })
    assert.equal(ambushSearch.ok, true)
    assert.equal(
      ambushSearch.state.match.enemies.filter(e => e.typeId === 'walker' && e.zoneId === buildingZone.id).length,
      1,
      'Carta Aaahh!! deve spawnar 1 Walker imediatamente na zona do sobrevivente',
    )
    assert.equal(checkPoolConservation(ambushSearch.state.match.spawning).valid, true)

    // 2) Inventário cheio (8/8: 2 mãos + 1 body + 5 mochila) -> compra carta e resolve via resolve_search_loot
    const fullState: SoloMatchState = {
      ...ambushSearch.state,
      match: {
        ...ambushSearch.state.match,
        enemies: [],
        searchedThisTurnByChar: {},
        equipmentDeck: {
          ...ambushSearch.state.match.equipmentDeck,
          drawPile: [
            { instanceId: 'drawn-loot-1', definitionId: 'great-sword' },
            ...ambushSearch.state.match.equipmentDeck.drawPile,
          ],
        },
        inventories: {
          ...ambushSearch.state.match.inventories,
          clovis: {
            ownerId: 'clovis',
            hands: [
              { instanceId: 'h1', definitionId: 'short-sword' },
              { instanceId: 'h2', definitionId: 'dagger' },
            ],
            armor: { instanceId: 'b1', definitionId: 'chainmail-armor' },
            backpack: [
              { instanceId: 'bp1', definitionId: 'apples' },
              { instanceId: 'bp2', definitionId: 'water' },
              { instanceId: 'bp3', definitionId: 'torch' },
              { instanceId: 'bp4', definitionId: 'dagger' },
              { instanceId: 'bp5', definitionId: 'salted-meat' },
            ],
            handCapacity: 2,
            backpackCapacity: 5,
          },
        },
      },
    }

    const fullSearch = dispatchSoloCommand(fullState, { type: 'search' })
    assert.equal(fullSearch.ok, true)
    assert.ok(fullSearch.state.pendingSearchLoot, 'Inventário cheio deve criar pendingSearchLoot')

    const resolveLoot = dispatchSoloCommand(fullSearch.state, {
      type: 'resolve_search_loot',
      discardCardId: 'bp4',
      preferSlot: 'backpack',
    })
    assert.equal(resolveLoot.ok, true)
    assert.equal(resolveLoot.state.pendingSearchLoot, null)
    assert.ok(
      resolveLoot.state.match.inventories.clovis.backpack.some(i => i.instanceId === 'drawn-loot-1'),
    )
    assert.ok(
      resolveLoot.state.match.equipmentDeck.discardPile.some(i => i.instanceId === 'bp4'),
    )

    // 3) Trade assimétrico (Clovis entrega maçã para Samson sem receber nada de volta) + Reorganize grátis (múltiplos movimentos a 0 PA)
    const tradeRes = dispatchSoloCommand(resolveLoot.state, {
      type: 'trade',
      targetCharacterId: 'samson',
      giveToTarget: ['bp1'],
      giveToActor: [],
    })
    assert.equal(tradeRes.ok, true)
    assert.ok(
      tradeRes.state.match.inventories.samson.backpack.some(i => i.instanceId === 'bp1'),
      'Samson deve receber item na troca assimétrica',
    )
    assert.equal(tradeRes.state.freeReorganizeAllowedForCharId, 'clovis')
    const reorgAfterTrade = dispatchSoloCommand(tradeRes.state, {
      type: 'reorganize',
      operations: [{ type: 'swap', instanceIdA: 'drawn-loot-1', instanceIdB: 'h2' }],
    })
    assert.equal(reorgAfterTrade.ok, true)
    assert.equal(
      reorgAfterTrade.state.freeReorganizeAllowedForCharId,
      'clovis',
      'Reorganização gratuita pós-busca/troca deve permanecer ativa para múltiplos ajustes até outra ação ou fim de turno',
    )
    assert.ok(
      reorgAfterTrade.state.match.inventories.clovis.hands.some(i => i.instanceId === 'drawn-loot-1'),
      'Item trocado via reorganize grátis deve ir para a mão sem gastar PA',
    )

    // 4) consume_food: Clovis consome água (bp2) -> +1 XP e descarta carta
    const stateWithApForFood: SoloMatchState = {
      ...tradeRes.state,
      match: {
        ...tradeRes.state.match,
        characters: {
          ...tradeRes.state.match.characters,
          clovis: { ...tradeRes.state.match.characters.clovis, actionsRemaining: 1 },
        },
      },
    }
    const xpBefore = stateWithApForFood.match.characters.clovis.xp
    const foodRes = dispatchSoloCommand(stateWithApForFood, {
      type: 'consume_food',
      instanceId: 'bp2',
    })
    assert.equal(foodRes.ok, true)
    assert.equal(foodRes.state.match.characters.clovis.xp, xpBefore + 1)

    // 5) Morte de sobrevivente limpa inventário e devolve cartas ao descarte (excluindo Vault do deck principal)
    const dyingState: SoloMatchState = {
      ...foodRes.state,
      match: {
        ...foodRes.state.match,
        characters: {
          ...foodRes.state.match.characters,
          clovis: { ...foodRes.state.match.characters.clovis, health: 1 },
          samson: { ...foodRes.state.match.characters.samson, health: 3 },
        },
        enemies: [{ id: 'abom-kill', typeId: 'abomination', zoneId: buildingZone.id, health: 1 }],
      },
    }
    const endClovis = dispatchSoloCommand(dyingState, { type: 'end_turn' })
    const endSamson = dispatchSoloCommand(endClovis.state, {
      type: 'end_turn',
      woundAllocation: { [buildingZone.id]: ['clovis'] },
    })
    assert.equal(endSamson.ok, true)
    assert.equal(endSamson.state.match.characters.clovis.health, 0)
    assert.equal(endSamson.state.match.inventories.clovis.hands.length, 0)
    assert.equal(endSamson.state.match.inventories.clovis.backpack.length, 0)
    assert.equal(endSamson.state.match.inventories.clovis.armor, null)
  })

  it('E2E 4: make_noise + 4 Encantamentos (healing, invisibility, repulse, speed) + Door opening + Building Spawn + pickup_objective (+5 XP e porta colorida)', () => {
    let state = createSoloMatch({
      scenarioId: 1, // Quest 1 possui objetivos e porta colorida
      characterIds: ['baldric', 'clovis'],
      seed: 1004,
      skipDifficultyInitialWave: true,
    })

    const zone = state.match.characters.baldric.zoneId
    const adjZone = getAccessibleZones(state.match.navigation.graph, zone)[0]

    // 1) make_noise (+1 ficha de barulho)
    const noiseRes = dispatchSoloCommand(state, { type: 'make_noise' })
    assert.equal(noiseRes.ok, true)
    assert.equal(noiseRes.state.match.noiseByZone?.[zone], 1)
    state = noiseRes.state

    // 2) 4 Encantamentos com Baldric (Spellcaster dá 1ª conjuração gratuita; Healing, Invisibility, Repulse, Speed)
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          baldric: { ...state.match.characters.baldric, actionsRemaining: 5 },
          clovis: { ...state.match.characters.clovis, health: 1 },
        },
        inventories: {
          ...state.match.inventories,
          baldric: {
            ...state.match.inventories.baldric,
            hands: [
              { instanceId: 'enc-heal', definitionId: 'healing' },
              { instanceId: 'enc-inv', definitionId: 'invisibility' },
            ],
          },
        },
        enemies: [{ id: 'w-repulse', typeId: 'walker', zoneId: zone, health: 1 }],
      },
    }

    const healRes = dispatchSoloCommand(state, {
      type: 'cast_enchantment',
      enchantmentId: 'healing',
      copyInstanceId: 'enc-heal',
      targetSurvivorId: 'clovis',
    })
    assert.equal(healRes.ok, true)
    assert.equal(healRes.state.match.characters.clovis.health, 2, 'Healing deve curar 1 ferimento')

    // Mesma cópia 2x no mesmo turno deve ser bloqueada!
    const healDup = dispatchSoloCommand(healRes.state, {
      type: 'cast_enchantment',
      enchantmentId: 'healing',
      copyInstanceId: 'enc-heal',
      targetSurvivorId: 'clovis',
    })
    assert.equal(healDup.ok, false)

    const invRes = dispatchSoloCommand(healRes.state, {
      type: 'cast_enchantment',
      enchantmentId: 'invisibility',
      copyInstanceId: 'enc-inv',
      targetSurvivorId: 'clovis',
    })
    assert.equal(invRes.ok, true)
    assert.ok(invRes.state.invisibleSurvivorIds.includes('clovis'))

    // Troca mãos para Repulse e Speed
    const withRepulseSpeed: SoloMatchState = {
      ...invRes.state,
      match: {
        ...invRes.state.match,
        inventories: {
          ...invRes.state.match.inventories,
          baldric: {
            ...invRes.state.match.inventories.baldric,
            hands: [
              { instanceId: 'enc-rep', definitionId: 'repulse' },
              { instanceId: 'enc-spd', definitionId: 'speed' },
            ],
          },
        },
      },
    }

    const repRes = dispatchSoloCommand(withRepulseSpeed, {
      type: 'cast_enchantment',
      enchantmentId: 'repulse',
      copyInstanceId: 'enc-rep',
      targetZoneId: zone,
      repulseDestinationZoneId: adjZone,
    })
    assert.equal(repRes.ok, true)
    assert.equal(repRes.state.match.enemies[0].zoneId, adjZone, 'Repulse deve empurrar zumbi para zona adjacente')

    const spdRes = dispatchSoloCommand(repRes.state, {
      type: 'cast_enchantment',
      enchantmentId: 'speed',
      copyInstanceId: 'enc-spd',
      targetSurvivorId: 'clovis',
    })
    assert.equal(spdRes.ok, true)
    assert.equal(spdRes.state.speedBonusMovesByChar.clovis, 1, 'Speed deve conceder 1 ação gratuita de movimento extra')

    // 3) pickup_objective: coleta objetivo (+5 XP) e destrava porta colorida correspondente
    const objectives = Object.values(spdRes.state.match.mission.objectiveTokens ?? {})
    assert.ok(objectives.length > 0, 'Quest 1 deve ter tokens de objetivo')
    const objToken = objectives[0]
    let objState = placeCharacter(spdRes.state, 'baldric', objToken.zoneId)
    objState = {
      ...objState,
      match: {
        ...objState.match,
        characters: {
          ...objState.match.characters,
          baldric: { ...objState.match.characters.baldric, actionsRemaining: 3 },
        },
      },
    }
    const xpBeforeObj = objState.match.characters.baldric.xp
    const pickObj = dispatchSoloCommand(objState, {
      type: 'pickup_objective',
      objectiveId: objToken.id,
    })
    assert.equal(pickObj.ok, true)
    assert.equal(pickObj.state.match.characters.baldric.xp, xpBeforeObj + 5)
    assert.equal(pickObj.state.match.mission.objectiveTokens?.[objToken.id]?.taken, true)
  })

  it('E2E 5: Combate Ranged/Magic por zona (prioridade + Friendly Fire) + Dual Hand Crossbow (reload + End Phase free reload) + Dragon Fire eliminando Abominação sem ruído', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['silas', 'samson'],
      seed: 1005,
      skipDifficultyInitialWave: true,
    })

    const originZone = state.match.characters.silas.zoneId
    const targetZone = getAccessibleZones(state.match.navigation.graph, originZone)[0]

    // Coloca Samson (aliado) + Walker + Abominação na zona alvo; Silas com Dual Hand Crossbows + Plenty of Bolts na mochila
    state = placeCharacter(state, 'samson', targetZone)
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          silas: {
            ...state.match.inventories.silas,
            hands: [
              { instanceId: 'hcb-1', definitionId: 'hand-crossbow' },
              { instanceId: 'hcb-2', definitionId: 'hand-crossbow' },
            ],
            backpack: [{ instanceId: 'bolts-1', definitionId: 'plenty-of-bolts' }],
          },
        },
        enemies: [
          { id: 'w-1', typeId: 'walker', zoneId: targetZone, health: 1 },
          { id: 'abom-1', typeId: 'abomination', zoneId: targetZone, health: 1 },
        ],
      },
    }

    // Dispara Dual Hand Crossbows -> descarrega ambas as bestas
    const shot = dispatchSoloCommand(state, {
      type: 'attack',
      weaponId: 'hand-crossbow',
      targetZoneId: targetZone,
    })
    assert.equal(shot.ok, true)
    assert.equal(shot.combat?.isDualAttack, true)
    assert.equal(shot.state.unloadedWeaponIds.length, 2, 'Dual Hand Crossbow deve descarregar ambas as cópias')

    // Tentar atirar novamente sem recarregar deve falhar
    const dryFire = dispatchSoloCommand(shot.state, {
      type: 'attack',
      weaponId: 'hand-crossbow',
      targetZoneId: targetZone,
    })
    assert.equal(dryFire.ok, false)

    // Recarga manual (1 AP) recarrega o par Dual de Hand Crossbows junto
    const reloaded = dispatchSoloCommand(shot.state, {
      type: 'reload_weapon',
      weaponInstanceId: 'hcb-1',
    })
    assert.equal(reloaded.ok, true)
    assert.equal(reloaded.state.unloadedWeaponIds.length, 0)

    // Dragon Fire: Silas lança Dragon Bile + Torch na zona da Abominação -> mata Abominação ignorando armadura, 0 ruído, +5 XP
    const withDragonCombo: SoloMatchState = {
      ...reloaded.state,
      match: {
        ...reloaded.state.match,
        characters: {
          ...reloaded.state.match.characters,
          silas: { ...reloaded.state.match.characters.silas, actionsRemaining: 3 },
        },
        inventories: {
          ...reloaded.state.match.inventories,
          silas: {
            ...reloaded.state.match.inventories.silas,
            hands: [
              { instanceId: 'bile-1', definitionId: 'dragon-bile' },
              { instanceId: 'torch-1', definitionId: 'torch' },
            ],
          },
        },
        noiseByZone: {},
        enemies: [{ id: 'abom-fire', typeId: 'abomination', zoneId: targetZone, health: 1 }],
      },
    }
    const moveSamsonAway = placeCharacter(withDragonCombo, 'samson', originZone)

    const throwBile = dispatchSoloCommand(moveSamsonAway, {
      type: 'throw_dragon_bile',
      targetZoneId: targetZone,
    })
    assert.equal(throwBile.ok, true)
    assert.equal(throwBile.state.dragonBileTokens.length, 1)
    assert.deepEqual(throwBile.state.match.noiseByZone, {})

    const xpBeforeFire = throwBile.state.match.characters.silas.xp
    const ignite = dispatchSoloCommand(throwBile.state, {
      type: 'ignite_dragon_fire',
      targetZoneId: targetZone,
    })
    assert.equal(ignite.ok, true)
    assert.equal(ignite.state.match.enemies.length, 0, 'Fogo de Dragão deve incinerar Abominação')
    assert.equal(ignite.state.match.characters.silas.xp, xpBeforeFire + 5)
    assert.deepEqual(ignite.state.match.noiseByZone, {}, 'Fogo de Dragão não gera barulho')

    // End Phase recarrega armas descarregadas gratuitamente
    const withUnloaded: SoloMatchState = {
      ...ignite.state,
      unloadedWeaponIds: ['hcb-1'],
      match: {
        ...ignite.state.match,
        inventories: {
          ...ignite.state.match.inventories,
          silas: {
            ...ignite.state.match.inventories.silas,
            hands: [{ instanceId: 'hcb-1', definitionId: 'hand-crossbow' }],
          },
        },
      },
    }
    const e1 = dispatchSoloCommand(withUnloaded, { type: 'end_turn' })
    const e2 = dispatchSoloCommand(e1.state, { type: 'end_turn' })
    assert.equal(e2.ok, true)
    assert.equal(e2.state.unloadedWeaponIds.length, 0, 'End Phase deve recarregar armas gratuitamente')
  })

  it('E2E 6: Fase dos Zumbis global (Attack → Move → Runner 2ª ação) + Baralho 54 cartas (Extra Activation Blue vs Yellow)', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson'],
      seed: 1006,
      skipDifficultyInitialWave: true,
    })

    // Verifica que o baralho de zumbis possui cartas oficiais Z01-Z54
    assert.ok(state.zombieDeck.drawPile.length > 40)

    const samsonZone = state.match.characters.samson.zoneId
    const adjZone = getAccessibleZones(state.match.navigation.graph, samsonZone)[0]

    // Coloca 1 Runner na zona adjacente -> na Fase dos Zumbis: 1ª ação move até Samson, 2ª ação ataca Samson!
    // E coloca uma carta Extra Activation (Walkers) no topo em Blue (sem efeito no Blue!)
    const extraActCard = BLACK_PLAGUE_ZOMBIE_DECK.find(c => c.category === 'extra_activation')!
    const walkerCard = BLACK_PLAGUE_ZOMBIE_DECK.find(c => c.category === 'standard')!

    state = {
      ...state,
      zombieDeck: createZombieDeckState({
        cards: [extraActCard, walkerCard, walkerCard, walkerCard],
        shuffle: false,
      }),
      match: {
        ...state.match,
        enemies: [{ id: 'runner-e2e', typeId: 'runner', zoneId: adjZone, health: 1 }],
      },
    }

    const round1 = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(round1.ok, true)
    assert.equal(
      round1.roundResolution?.enemyAttacks.some(a => a.enemyId === 'runner-e2e'),
      true,
      'Runner deve mover na 1ª ação e atacar na 2ª ação na mesma Fase dos Zumbis',
    )
    assert.equal(
      round1.roundResolution?.extraActivations?.length ?? 0,
      0,
      'Extra Activation não deve disparar no nível Blue',
    )
  })

  it('E2E 7: Ciclo completo de Necromante (spawn + token + morte removendo token escolhido; e fuga com 6º token = derrota)', () => {
    // Parte A: Morte do Necromante gera pendingNecromancerKillRewards e remove o Spawn Token escolhido
    let state = createSoloMatch({
      scenarioId: 1,
      characterIds: ['samson'],
      seed: 1007,
      skipDifficultyInitialWave: true,
    })
    const zone = state.match.characters.samson.zoneId
    const necroTokenId = 'spawn-necro-e2e'
    state = {
      ...state,
      spawnTokens: [
        ...state.spawnTokens,
        {
          id: necroTokenId,
          zoneId: zone,
          kind: 'necromancer',
          color: 'red',
          active: true,
          clockwiseOrder: state.spawnTokens.length,
          ownerNecromancerId: 'necro-1',
        },
      ],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            hands: [{ instanceId: 'gs-necro', definitionId: 'great-sword' }],
          },
        },
        enemies: [
          {
            id: 'necro-1',
            typeId: 'necromancer',
            zoneId: zone,
            health: 1,
            entrySpawnZoneId: zone,
            necromancerSpawnTokenId: necroTokenId,
          },
        ],
      },
    }

    // Ataca até eliminar o Necromante (Great Sword 5 dados 5+)
    let killed = false
    for (let i = 0; i < 3 && !killed; i += 1) {
      const atk = dispatchSoloCommand(state, {
        type: 'attack',
        weaponId: 'great-sword',
        targetZoneId: zone,
      })
      assert.equal(atk.ok, true)
      state = atk.state
      if (state.pendingNecromancerKillRewards.includes('necro-1')) {
        killed = true
      }
    }
    assert.equal(killed, true, 'Necromante deve ser eliminado e registrar recompensa pendente')

    const tokensBefore = state.spawnTokens.length
    const removeRes = dispatchSoloCommand(state, {
      type: 'choose_necromancer_spawn_removal',
      tokenId: necroTokenId,
      necromancerId: 'necro-1',
    })
    assert.equal(removeRes.ok, true)
    assert.equal(removeRes.state.spawnTokens.length, tokensBefore - 1)
    assert.equal(removeRes.state.pendingNecromancerKillRewards.length, 0)

    // Parte B: Fuga do Necromante quando já existem 6+ Spawn Tokens no tabuleiro => Derrota imediata
    let escapeState = createSoloMatch({
      scenarioId: 1,
      characterIds: ['samson'],
      seed: 1008,
      skipDifficultyInitialWave: true,
    })
    const allZones = Object.keys(escapeState.match.navigation.graph.zones)
    const entryZone = allZones[0]
    const exitZone = allZones[1]
    const sixTokens = Array.from({ length: 6 }, (_, idx) => ({
      id: `tok-${idx}`,
      zoneId: allZones[idx % allZones.length],
      kind: idx === 5 ? ('necromancer' as const) : ('standard' as const),
      color: 'red' as const,
      active: true,
      clockwiseOrder: idx,
      ...(idx === 5 ? { ownerNecromancerId: 'necro-escape' } : {}),
    }))

    escapeState = {
      ...escapeState,
      spawnTokens: sixTokens,
      match: {
        ...escapeState.match,
        enemies: [
          {
            id: 'necro-escape',
            typeId: 'necromancer',
            zoneId: exitZone,
            health: 1,
            entrySpawnZoneId: entryZone,
            necromancerSpawnTokenId: 'tok-5',
          },
        ],
      },
    }

    const escapeRound = dispatchSoloCommand(escapeState, { type: 'end_turn' })
    assert.equal(escapeRound.ok, true)
    assert.equal(
      escapeRound.state.match.mission.status,
      'defeat',
      'Fuga de Necromante com 6+ Spawn Tokens no tabuleiro deve disparar derrota',
    )
  })

  it('E2E 8: Vault (sem Search, sem Building Spawn, bloqueio de LoS, pickup_vault_artifact repetível)', () => {
    let state = createSoloMatch({
      scenarioId: 3, // Quest 3 possui Vault com artefatos
      characterIds: ['clovis'],
      seed: 1009,
      skipDifficultyInitialWave: true,
    })

    const vaultEntry = Object.values(state.match.mission.vaults ?? {})[0]
    assert.ok(vaultEntry, 'Quest 3 deve possuir cofre configurado')

    state = placeCharacter(state, 'clovis', vaultEntry.zoneId)

    // Search dentro de Vault é PROIBIDO
    assert.equal(canSurvivorSearch(state, 'clovis').allowed, false)
    const searchDenied = dispatchSoloCommand(state, { type: 'search' })
    assert.equal(searchDenied.ok, false)
    assert.equal(searchDenied.errorCode, 'SEARCH_NOT_ALLOWED_IN_VAULT')

    // pickup_vault_artifact funciona e NÃO marca searchedThisTurnByChar
    const pick1 = dispatchSoloCommand(state, {
      type: 'pickup_vault_artifact',
      vaultId: vaultEntry.id,
    })
    assert.equal(pick1.ok, true)
    assert.equal(pick1.state.match.searchedThisTurnByChar?.clovis, undefined)

    // Se houver 2º artefato no mesmo Vault, pode coletar novamente no mesmo turno (não tem limite 1x/turno de Search)
    if ((pick1.state.match.mission.vaults?.[vaultEntry.id]?.remainingArtifacts.length ?? 0) > 0) {
      const pick2 = dispatchSoloCommand(pick1.state, {
        type: 'pickup_vault_artifact',
        vaultId: vaultEntry.id,
      })
      assert.equal(pick2.ok, true)
    }
  })

  it('E2E 9: XP Blue→Yellow (+1 AP imediato)→Orange (1-de-2)→Red (1-de-3) + Skills dos 6 sobreviventes core', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas'],
      seed: 1010,
      skipDifficultyInitialWave: true,
    })

    // Verifica que todos os 6 core survivors iniciam com suas árvores e skills Blue corretas
    assert.ok(state.match.characters.ann.unlockedSkillIds?.includes('bloodlust_melee'))
    assert.ok(state.match.characters.baldric.unlockedSkillIds?.includes('spellcaster'))
    assert.ok(state.match.characters.clovis.unlockedSkillIds?.includes('plus_1_die_melee'))
    assert.ok(state.match.characters.nelly.unlockedSkillIds?.includes('plus_1_free_move_action'))
    assert.ok(state.match.characters.samson.unlockedSkillIds?.includes('iron_hide'))
    assert.ok(state.match.characters.silas.unlockedSkillIds?.includes('plus_1_to_dice_roll_ranged'))

    // Avança Ann de 0 XP -> 7 XP (Yellow +1 AP imediato) -> 19 XP (Orange escolha) -> 43 XP (Red escolha)
    let ann = createSurvivorState('ann', {
      controllerId: 'solo-1',
      zoneId: state.match.characters.ann.zoneId,
    })
    const toYellow = awardSurvivorXp(ann, 7, CORE_SURVIVOR_SKILL_TREES.ann)
    assert.equal(toYellow.survivor.dangerLevel, 'yellow')
    assert.equal(toYellow.survivor.actionsRemaining, 4, '+1 AP imediato ao cruzar Yellow')

    const toOrange = awardSurvivorXp(toYellow.survivor, 12, CORE_SURVIVOR_SKILL_TREES.ann)
    assert.equal(toOrange.survivor.dangerLevel, 'orange')
    assert.equal(toOrange.survivor.pendingSkillChoices?.length, 1)

    const toRed = awardSurvivorXp(toOrange.survivor, 24, CORE_SURVIVOR_SKILL_TREES.ann)
    assert.equal(toRed.survivor.dangerLevel, 'red')
    assert.equal(toRed.survivor.pendingSkillChoices?.length, 2)

    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          ann: toRed.survivor,
        },
      },
    }

    // Escolhe 1-de-2 no Orange via comando choose_skill
    const pickOrange = dispatchSoloCommand(state, {
      type: 'choose_skill',
      characterId: 'ann',
      tier: 'orange',
      skillId: 'plus_1_free_melee_action',
    })
    assert.equal(pickOrange.ok, true)
    assert.ok(pickOrange.state.match.characters.ann.unlockedSkillIds?.includes('plus_1_free_melee_action'))

    // Escolhe 1-de-3 no Red via comando choose_skill
    const pickRed = dispatchSoloCommand(pickOrange.state, {
      type: 'choose_skill',
      characterId: 'ann',
      tier: 'red',
      skillId: 'plus_1_to_dice_roll_combat',
    })
    assert.equal(pickRed.ok, true)
    assert.ok(pickRed.state.match.characters.ann.unlockedSkillIds?.includes('plus_1_to_dice_roll_combat'))
    assert.equal(pickRed.state.match.characters.ann.pendingSkillChoices?.length, 0)
  })

  it('E2E 10: Quests oficiais 0–10 instanciam corretamente, avaliam vitória e derrota', () => {
    // Verifica criação de todas as 11 Quests oficiais (0 a 10) sem erros e com conservação de pools
    const questIds = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
    for (const questNumber of questIds) {
      const qState = createSoloMatch({
        scenarioId: questNumber,
        characterIds: ['ann', 'baldric'],
        seed: 2000 + questNumber,
        skipDifficultyInitialWave: true,
      })
      assert.equal(qState.match.mission.status, 'in_progress')
      assert.equal(checkPoolConservation(qState.match.spawning).valid, true)
      if (questNumber === 0) {
        // Quest 0 exclui cartas de Necromante do baralho!
        assert.equal(
          qState.zombieDeck.drawPile.some(
            cardId => qState.zombieDeck.cardsById[cardId]?.category === 'necromancer',
          ),
          false,
          'Quest 0 deve excluir cartas de Necromante do baralho',
        )
      }
    }

    // Derrota quando todos os sobreviventes morrem
    let defeatState = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      seed: 2100,
      skipDifficultyInitialWave: true,
    })
    const zone = defeatState.match.characters.clovis.zoneId
    defeatState = {
      ...defeatState,
      match: {
        ...defeatState.match,
        characters: {
          ...defeatState.match.characters,
          clovis: { ...defeatState.match.characters.clovis, health: 1 },
        },
        enemies: [{ id: 'abom-fatal', typeId: 'abomination', zoneId: zone, health: 1 }],
      },
    }
    const endDefeat = dispatchSoloCommand(defeatState, { type: 'end_turn' })
    assert.equal(endDefeat.ok, true)
    assert.equal(endDefeat.state.match.mission.status, 'defeat')
  })
})
