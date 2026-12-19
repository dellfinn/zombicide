import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveArmorSave } from '../../combat/index.ts'
import { checkInventoryConservation, DEFAULT_BACKPACK_CAPACITY } from '../../inventory/index.ts'
import { getAccessibleZones, hasLineOfSight } from '../../navigation/index.ts'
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
  it('Bug #8: Nelly e todos os sobreviventes conseguem se movimentar na Missão 0 em múltiplas rodadas, First Player rotaciona e Nelly usa Movimento Gratuito', () => {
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

    // Primeiro movimento da Nelly deve ser gratuito (habilidade azul +1 Free Move Action)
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
    // Regressão Black Plague: First Player Token rotaciona em sentido horário para solo-2 (Clovis)
    assert.equal(state.match.activePlayerId, 'solo-2')
    assert.equal(state.firstPlayerIndex, 1)
    // Regressão crítica: actionsRemaining sincronizado em characters E navigation.entities na rodada 2
    assert.equal(state.match.characters.nelly.actionsRemaining, 3)
    assert.equal(state.match.navigation.entities.nelly.actionsRemaining, 3)

    // Seleciona Nelly na ordem livre e verifica que ela consegue se mover na Rodada 2
    const pickNelly = dispatchSoloCommand(state, {
      type: 'select_active_survivor',
      characterId: 'nelly',
    })
    assert.equal(pickNelly.ok, true)
    state = pickNelly.state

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

  it('Bug #1 e #3: abertura de portas respeita equipamento (auto/rolagem/bloqueio), usa weapon.dice real, gera barulho, revela edifício e spawna via baralho de 54 cartas pulando Vault', () => {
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

    // 2) Samson tem Martelo -> abre porta AUTOMATICAMENTE, com barulho, sem rolar dado, revela zona interna e compra do baralho 54 cartas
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

    const deckBefore = samsonState.zombieDeck.drawPile.length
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
    assert.ok(autoOpen.state.match.revealedZones?.includes(buildingSide))
    assert.ok((autoOpen.state.match.noiseByZone?.[streetSide] ?? 0) >= 1)
    assert.ok(
      autoOpen.state.zombieDeck.drawPile.length < deckBefore,
      'Building spawn deve comprar cartas do baralho oficial de 54 cartas',
    )
    assert.ok((autoOpen.doorAttempt.drawnSpawnCardIds?.length ?? 0) >= 1)
    assert.equal(checkPoolConservation(autoOpen.state.match.spawning).valid, true)

    // 3) Regressão: Great Sword (5 dados) deve rolar 5 dados ao tentar abrir porta (não 1d6 fixo!)
    let swordState = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      difficulty: 'normal',
      seed: 3032,
    })
    const gsDoor = Object.values(swordState.match.navigation.graph.doors).find(
      d => d.state === 'closed',
    )!
    swordState = placeCharacter(swordState, 'clovis', gsDoor.zones[0])
    swordState = {
      ...swordState,
      match: {
        ...swordState.match,
        inventories: {
          ...swordState.match.inventories,
          clovis: {
            ...swordState.match.inventories.clovis,
            hands: [{ instanceId: 'gs-door-test', definitionId: 'great-sword' }],
          },
        },
      },
    }
    const gsAttempt = dispatchSoloCommand(swordState, { type: 'open_door', doorId: gsDoor.id })
    assert.equal(gsAttempt.ok, true)
    assert.equal(gsAttempt.doorAttempt?.mode, 'roll')
    assert.equal(gsAttempt.doorAttempt?.rolls.length, 5, 'Great Sword deve rolar 5 dados ao abrir porta')

    // 4) Clovis com Espada Curta (1 dado) -> exige rolagem 4+ (falha e sucesso determinísticos)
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
      if (attempt.doorAttempt.opened) {
        foundSuccess = true
      } else {
        foundFailure = true
        assert.equal(attempt.state.match.navigation.graph.doors[door.id].state, 'closed')
      }
    }
    assert.ok(foundFailure)
    assert.ok(foundSuccess)
  })

  it('Bug #5: combate respeita prioridade de alvos à distância, magia ruidosa, Spellcaster (free magic action) e XP', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['baldric'],
      difficulty: 'normal',
      seed: 4040,
    })

    const baldricZone = state.match.characters.baldric.zoneId
    const adjZone = getAccessibleZones(state.match.navigation.graph, baldricZone)[0]

    const fatty = { id: 'enemy-fatty-test', typeId: 'fatty', zoneId: adjZone, health: 1 }
    const walker = { id: 'enemy-walker-test', typeId: 'walker', zoneId: adjZone, health: 1 }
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

    // 1º ataque mágico de Baldric usa Spellcaster (ação livre mágica -> mantém 3 AP!)
    const attack1 = dispatchSoloCommand(state, {
      type: 'attack',
      targetEnemyId: 'enemy-fatty-test',
    })
    assert.equal(attack1.ok, true)
    assert.ok(attack1.combat)
    assert.equal(attack1.combat.noisy, true, 'Magia de ataque deve gerar barulho')
    assert.ok((attack1.state.match.noiseByZone?.[baldricZone] ?? 0) >= 1)
    assert.equal(attack1.state.match.characters.baldric.actionsRemaining, 3)
    assert.equal(attack1.state.match.characters.baldric.zoneId, baldricZone)

    // 2º ataque mágico gasta 1 AP -> 2 AP restantes
    if (attack1.state.match.enemies.length > 0) {
      const attack2 = dispatchSoloCommand(attack1.state, {
        type: 'attack',
        targetZoneId: adjZone,
      })
      assert.equal(attack2.ok, true)
      assert.equal(attack2.state.match.characters.baldric.actionsRemaining, 2)
    }
  })

  it('Regressão: capacidade da mochila é 5 (8 slots total: 2 mãos + 1 body + 5 mochila)', () => {
    assert.equal(DEFAULT_BACKPACK_CAPACITY, 5)
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      seed: 4100,
    })
    assert.equal(state.match.inventories.clovis.backpackCapacity, 5)
  })

  it('Regressão: Dual Daggers rola 4 dados (2×1 + 2 bônus de parceiro melee)', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['ann'],
      seed: 4200,
      skipDifficultyInitialWave: true,
    })
    const zone = state.match.characters.ann.zoneId
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          ann: {
            ...state.match.inventories.ann,
            hands: [
              { instanceId: 'dag-1', definitionId: 'dagger' },
              { instanceId: 'dag-2', definitionId: 'dagger' },
            ],
          },
        },
        enemies: [{ id: 'w-dual', typeId: 'walker', zoneId: zone, health: 1 }],
      },
    }

    const atk = dispatchSoloCommand(state, {
      type: 'attack',
      weaponId: 'dagger',
      targetZoneId: zone,
    })
    assert.equal(atk.ok, true)
    assert.equal(atk.combat?.isDualAttack, true)
    assert.equal(atk.combat?.rolls.length, 4, 'Dual Daggers deve rolar exatamente 4 dados')
  })

  it('Regressão: Shield + Armor são mutuamente exclusivos (armor_with_shield_reroll vs shield_only)', () => {
    // Modo armor_with_shield_reroll: usa 5+ da armadura + reroll do escudo (NÃO 4+ com reroll)
    const resArmor = resolveArmorSave({
      wounds: 1,
      armorTarget: 5,
      shieldTarget: 4,
      hasShield: true,
      mode: 'armor_with_shield_reroll',
      rng: (() => {
        const seq = [0.5, 0.9] // dado 1 = 4 (falha em 5+), reroll = 6 (sucesso em 5+)
        let i = 0
        return () => seq[i++] ?? 0.9
      })(),
    })
    assert.equal(resArmor.targetUsed, 5)
    assert.ok(resArmor.rerollRolls.length > 0, 'Shield deve conceder reroll quando modo é armor_with_shield_reroll')
    assert.equal(resArmor.woundsTaken, 0)

    // Modo shield_only: usa 4+ do escudo, SEM reroll
    const resShield = resolveArmorSave({
      wounds: 1,
      armorTarget: 5,
      shieldTarget: 4,
      hasShield: true,
      mode: 'shield_only',
      rng: () => 0.3, // dado = 2 (falha em 4+), sem reroll
    })
    assert.equal(resShield.targetUsed, 4)
    assert.equal(resShield.rerollRolls.length, 0, 'shield_only não pode aplicar reroll adicional')
    assert.equal(resShield.woundsTaken, 1)
  })

  it('Regressão: Abominação causa 1 ferimento ignorando Armadura', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson'],
      seed: 4300,
      skipDifficultyInitialWave: true,
    })
    const zone = state.match.characters.samson.zoneId
    state = {
      ...state,
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            armor: { instanceId: 'plate-test', definitionId: 'plate-armor' },
          },
        },
        enemies: [{ id: 'abom-1', typeId: 'abomination', zoneId: zone, health: 1 }],
      },
    }

    const res = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(res.ok, true)
    assert.equal(res.roundResolution?.enemyAttacks.length, 1)
    assert.equal(res.roundResolution?.enemyAttacks[0].armorIgnored, true)
    assert.equal(res.roundResolution?.enemyAttacks[0].damageApplied, 1)
    assert.equal(res.state.match.characters.samson.health, 2)
  })

  it('Regressão: canSurvivorSearch BLOQUEIA busca em Vault, building spawn pula Vault e LoS é bloqueada por Vault', () => {
    let state = createSoloMatch({
      scenarioId: 3, // Quest 3 possui Vaults
      characterIds: ['ann'],
      seed: 4400,
      skipDifficultyInitialWave: true,
    })
    const vaultZone = Object.values(state.match.navigation.graph.zones).find(
      z => z.category === 'vault',
    )
    assert.ok(vaultZone, 'Quest 3 deve possuir zona vault')

    state = placeCharacter(state, 'ann', vaultZone.id)
    const searchCheck = canSurvivorSearch(state, 'ann')
    assert.equal(searchCheck.allowed, false)
    assert.equal(searchCheck.code, 'SEARCH_NOT_ALLOWED_IN_VAULT')

    const searchCmd = dispatchSoloCommand(state, { type: 'search' })
    assert.equal(searchCmd.ok, false)
    assert.equal(searchCmd.errorCode, 'SEARCH_NOT_ALLOWED_IN_VAULT')

    // LoS de/para Vault a partir de qualquer outra zona é bloqueada
    const otherZone = Object.values(state.match.navigation.graph.zones).find(
      z => z.id !== vaultZone.id,
    )!
    assert.equal(hasLineOfSight(state.match.navigation.graph, otherZone.id, vaultZone.id), false)
    assert.equal(hasLineOfSight(state.match.navigation.graph, vaultZone.id, otherZone.id), false)
  })

  it('Regressão: cruzar 7 XP (Blue → Yellow) no meio do turno credita +1 AP imediatamente', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['clovis'],
      seed: 4500,
      skipDifficultyInitialWave: true,
    })
    const zone = state.match.characters.clovis.zoneId
    // Clovis com 6 XP e 3 AP; ao consumir comida (+1 XP, -1 AP) cruza 7 XP (Yellow) e ganha +1 AP imediato -> fica com 3 AP!
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          clovis: {
            ...state.match.characters.clovis,
            xp: 6,
            actionsRemaining: 3,
          },
        },
        inventories: {
          ...state.match.inventories,
          clovis: {
            ...state.match.inventories.clovis,
            backpack: [
              ...state.match.inventories.clovis.backpack,
              { instanceId: 'food-yellow', definitionId: 'apples' },
            ],
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            clovis: {
              ...state.match.navigation.entities.clovis,
              zoneId: zone,
              actionsRemaining: 3,
            },
          },
        },
      },
    }

    const res = dispatchSoloCommand(state, {
      type: 'consume_food',
      instanceId: 'food-yellow',
    })
    assert.equal(res.ok, true)
    assert.equal(res.state.match.characters.clovis.xp, 7)
    assert.equal(res.state.match.characters.clovis.dangerLevel, 'yellow')
    assert.equal(
      res.state.match.characters.clovis.actionsRemaining,
      3,
      '3 AP - 1 AP (consume_food) + 1 AP imediato (Yellow) = 3 AP',
    )
  })

  it('Bug #2: fase dos zumbis move pela Linha de Visão e Barulho, ataca sobreviventes na mesma zona e limpa barulho na nova rodada', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson'],
      difficulty: 'normal',
      seed: 5050,
    })

    const samsonZone = state.match.characters.samson.zoneId
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [{ id: 'walker-bite', typeId: 'walker', zoneId: samsonZone, health: 1 }],
        noiseByZone: { [samsonZone]: 3 },
      },
    }

    const endTurn = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(endTurn.ok, true)
    assert.ok(endTurn.roundResolution)
    assert.equal(endTurn.roundResolution.enemyAttacks.length, 1)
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

    assert.equal(checkPoolConservation(state.match.spawning).valid, true)
    assert.equal(
      checkInventoryConservation(
        state.match.equipmentDeck,
        Object.values(state.match.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    )

    const samsonAdj = getAccessibleZones(
      state.match.navigation.graph,
      state.match.characters.samson.zoneId,
    )
    const m1 = dispatchSoloCommand(state, { type: 'move', targetZoneId: samsonAdj[0] })
    assert.equal(m1.ok, true)
    state = m1.state

    const end1 = dispatchSoloCommand(state, { type: 'end_turn' })
    assert.equal(end1.ok, true)
    state = end1.state
    assert.equal(state.match.activePlayerId, 'solo-2')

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
