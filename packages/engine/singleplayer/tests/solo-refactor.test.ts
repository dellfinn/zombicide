import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkInventoryConservation } from '../../inventory/index.ts'
import { getAccessibleZones } from '../../navigation/index.ts'
import { checkPoolConservation, checkZombieDeckConservation } from '../../spawning/index.ts'
import * as debugFacade from '../debugSimulation.ts'
import { createDebugScenarioPreset } from '../debug/fixtures.ts'
import { debugRunEndPhase } from '../debug/roundRunner.ts'
import {
  debugSetSurvivorHealth,
  debugSetSurvivorXp,
  debugSpawnEnemy,
  getDebugInvariants,
  stackZombieDeckTop,
} from '../debug/sandboxActions.ts'
import { debugRunSpawnStep } from '../debug/spawnStep.ts'
import { formatZombieCardEffect, getEnemyTypeLabelPt } from '../debug/types.ts'
import { debugRunZombieActivationStep } from '../debug/zombieActivation.ts'
import * as soloFacade from '../solo.ts'
import { createSoloMatch, dispatchSoloCommand } from '../solo.ts'
import { handleAttack, handleReloadWeapon } from '../solo/handlers/combatHandlers.ts'
import { createCommandContext } from '../solo/handlers/context.ts'
import { handleDiscard, handleSearch } from '../solo/handlers/inventoryHandlers.ts'
import { handleMove, handleOpenDoor } from '../solo/handlers/movementHandlers.ts'
import { handleUseSkillAction } from '../solo/handlers/skillHandlers.ts'
import { handleEndTurn } from '../solo/handlers/turnAndZombieHandlers.ts'
import {
  canSurvivorSearch,
  collectBuildingComponent,
  getActivatableSkills,
  getAdjacentClosedDoors,
  getMovementCostForZone,
  getTradeEligibleAllies,
  getValidAttackTargetIds,
  hasFreeMoveAvailable,
  hasUsableTypedFreeAction,
} from '../solo/queries.ts'
import {
  addNoise,
  computeTeamFoodCounts,
  computeZombieCountByZone,
  consumeActionOrTypedFree,
  handleSurvivorDeaths,
  highestDangerLevel,
  syncNavigationEntities,
} from '../solo/stateSync.ts'
import {
  buildReloadableWeaponsList,
  getArmorAndShieldInfo,
  getBestDoorOpener,
  getEquippedWeaponProfiles,
  resolveItemDef,
  toWeaponProfile,
} from '../solo/weapons.ts'

describe('TASK_REFACTOR_02 — Submódulos extraídos de solo/ e debug/', () => {
  it('preserva todos os exports públicos das fachadas solo.ts e debugSimulation.ts', () => {
    const expectedSoloExports = [
      'SOLO_SCHEMA_VERSION',
      'SOLO_DIFFICULTY_META',
      'getSoloDifficultyMeta',
      'getEquippedWeaponProfiles',
      'getBestDoorOpener',
      'getMovementCostForZone',
      'getAdjacentClosedDoors',
      'getTradeEligibleAllies',
      'canSurvivorSearch',
      'getValidAttackTargetIds',
      'hasUsableTypedFreeAction',
      'getActivatableSkills',
      'createSoloMatch',
      'dispatchSoloCommand',
      'serializeSoloMatch',
      'deserializeSoloMatch',
    ]
    for (const key of expectedSoloExports) {
      assert.ok(key in soloFacade, `Export ausente em solo.ts: ${key}`)
    }

    const expectedDebugExports = [
      'DEBUG_SCENARIO_PRESETS',
      'getEnemyTypeLabelPt',
      'formatZombieCardEffect',
      'getDebugInvariants',
      'stackZombieDeckTop',
      'debugSpawnEnemy',
      'debugRemoveEnemy',
      'debugClearEnemiesInZone',
      'debugMoveSurvivor',
      'debugMoveEnemy',
      'debugSetSurvivorHealth',
      'debugSetSurvivorXp',
      'debugSetZoneNoise',
      'debugRunZombieActivationStep',
      'debugRunSpawnStep',
      'debugDrawSpawnCard',
      'debugRunEndPhase',
      'debugRunFullRoundEnd',
      'createDebugScenarioPreset',
    ]
    for (const key of expectedDebugExports) {
      assert.ok(key in debugFacade, `Export ausente em debugSimulation.ts: ${key}`)
    }
  })

  it('solo/weapons.ts resolve perfis de armas, abridores de porta, armadura/escudo e lista recarregável', () => {
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson', 'silas', 'clovis'],
      seed: 9101,
      skipDifficultyInitialWave: true,
    })

    const hammerDef = resolveItemDef(state, 'hammer')
    assert.ok(hammerDef)
    const hammerProfile = toWeaponProfile(hammerDef, 'hammer-inst')
    assert.ok(hammerProfile)
    assert.equal(hammerProfile.kind, 'melee')

    const samsonProfiles = getEquippedWeaponProfiles(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
    )
    assert.ok(samsonProfiles.length >= 1)

    const samsonOpener = getBestDoorOpener(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
    )
    assert.equal(samsonOpener?.mode, 'auto')
    assert.equal(samsonOpener?.noisy, true)

    const silasOpener = getBestDoorOpener(
      state.match.inventories.silas,
      state.match.equipmentDeck.definitions,
    )
    assert.equal(silasOpener, null)

    // Iron Hide (Samson sem armadura equipada recebe 5+)
    const samsonArmor = getArmorAndShieldInfo(
      state.match.inventories.samson,
      state.match.equipmentDeck.definitions,
      state.match.characters.samson,
    )
    assert.equal(samsonArmor.armorTarget, 5)
    assert.equal(samsonArmor.ironHideBonus, 0)

    const stateWithCrossbow = {
      ...state,
      unloadedWeaponIds: ['hc-1'],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          clovis: {
            ...state.match.inventories.clovis,
            hands: [{ instanceId: 'hc-1', definitionId: 'hand-crossbow' }],
          },
        },
      },
    }
    const reloadables = buildReloadableWeaponsList(stateWithCrossbow)
    assert.equal(reloadables.some(w => w.instanceId === 'hc-1' && w.unloaded), true)
  })

  it('solo/stateSync.ts sincroniza perigo, ruído, mortes com descarte e consumo de ações livres', () => {
    const state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['nelly', 'clovis'],
      seed: 9102,
      skipDifficultyInitialWave: true,
    })

    assert.equal(highestDangerLevel(Object.values(state.match.characters)), 'blue')
    const upgradedChars = [
      { ...state.match.characters.nelly, dangerLevel: 'orange' as const },
      { ...state.match.characters.clovis, dangerLevel: 'red' as const, health: 0 },
    ]
    // Sobreviventes mortos não elevam o nível de perigo
    assert.equal(highestDangerLevel(upgradedChars), 'orange')

    const noisy = addNoise(state.match.noiseByZone, 'z-1', 2)
    assert.equal(noisy['z-1'], 2)
    assert.equal(addNoise(noisy, 'z-1', 1)['z-1'], 3)

    const counts = computeZombieCountByZone([
      { id: 'e1', typeId: 'walker', zoneId: 'z-1', health: 1 },
      { id: 'e2', typeId: 'runner', zoneId: 'z-1', health: 1 },
      { id: 'e3', typeId: 'walker', zoneId: 'z-1', health: 0 },
    ])
    assert.equal(counts['z-1'], 2)

    const foodCounts = computeTeamFoodCounts(state.match.inventories, state.match.characters)
    assert.equal(typeof foodCounts, 'object')

    // Consumo de ação livre tipada (Nelly possui Free Move)
    const freeRes = consumeActionOrTypedFree(state.match.characters.nelly, 'move', 1)
    assert.equal(freeRes.ok, true)
    assert.equal(freeRes.usedFreeAction, true)
    assert.equal(freeRes.survivor.actionsRemaining, state.match.characters.nelly.actionsRemaining)

    // Morte de sobrevivente limpa inventário e preserva conservação de cartas
    const deadChars = {
      ...state.match.characters,
      clovis: { ...state.match.characters.clovis, health: 0 },
    }
    const deathRes = handleSurvivorDeaths({
      prevCharacters: state.match.characters,
      nextCharacters: deadChars,
      inventories: state.match.inventories,
      equipmentDeck: state.match.equipmentDeck,
    })
    assert.deepEqual(deathRes.newlyDeadIds, ['clovis'])
    assert.equal(deathRes.inventories.clovis.hands.length, 0)
    assert.equal(
      checkInventoryConservation(
        deathRes.equipmentDeck,
        Object.values(deathRes.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    )

    const syncedNav = syncNavigationEntities(
      state.match.navigation,
      {
        ...state.match.characters,
        nelly: { ...state.match.characters.nelly, actionsRemaining: 1 },
      },
      'solo-1',
    )
    assert.equal(syncedNav.entities.nelly.actionsRemaining, 1)
  })

  it('solo/queries.ts calcula custo de movimento, portas, busca, alvos, aliados e skills ativáveis', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['nelly', 'ann', 'samson'],
      seed: 9103,
      skipDifficultyInitialWave: true,
    })

    const startZone = state.match.characters.nelly.zoneId
    const adjZone = getAccessibleZones(state.match.navigation.graph, startZone)[0]
    assert.ok(adjZone)

    assert.equal(hasFreeMoveAvailable(state, 'nelly'), true)
    const moveCost = getMovementCostForZone(state, 'nelly', adjZone)
    assert.equal(moveCost.usesFreeMove, true)
    assert.equal(moveCost.apCost, 0)

    const allies = getTradeEligibleAllies(state, 'nelly')
    assert.deepEqual(allies, ['ann', 'samson'])

    assert.equal(hasUsableTypedFreeAction(state.match, 'nelly'), true)

    // Busca na rua deve ser bloqueada
    const searchStreet = canSurvivorSearch(state, 'nelly')
    assert.equal(searchStreet.allowed, false)

    // Porta fechada adjacente e componente do edifício
    const closedDoor = Object.values(state.match.navigation.graph.doors).find(
      d => d.state === 'closed',
    )
    if (closedDoor) {
      const buildingZones = collectBuildingComponent(
        state.match.navigation.graph,
        closedDoor.zones,
      )
      assert.ok(buildingZones.length >= 1)

      state = {
        ...state,
        match: {
          ...state.match,
          characters: {
            ...state.match.characters,
            samson: { ...state.match.characters.samson, zoneId: closedDoor.zones[0] },
          },
          navigation: {
            ...state.match.navigation,
            entities: {
              ...state.match.navigation.entities,
              samson: { ...state.match.navigation.entities.samson, zoneId: closedDoor.zones[0] },
            },
          },
        },
      }
      assert.ok(getAdjacentClosedDoors(state, 'samson').includes(closedDoor.id))
    }

    // Zumbi na mesma zona da Ann ativa alvos válidos e habilidade Sede de Sangue
    const annZone = state.match.characters.ann.zoneId
    const annAdj = getAccessibleZones(state.match.navigation.graph, annZone)[0]
    const stateWithEnemies = {
      ...state,
      match: {
        ...state.match,
        activePlayerId: 'solo-2',
        enemies: [
          { id: 'w-q1', typeId: 'walker', zoneId: annZone, health: 1 },
          { id: 'w-q2', typeId: 'walker', zoneId: annAdj, health: 1 },
        ],
      },
    }
    assert.ok(getValidAttackTargetIds(stateWithEnemies, 'ann').includes('w-q1'))
    const annSkills = getActivatableSkills(stateWithEnemies, 'ann')
    assert.equal(annSkills.some(s => s.skillId === 'bloodlust_melee' && s.enabled), true)
  })

  it('solo/handlers/* executam movimento, porta, combate, inventário, skill e fase dos zumbis com conservação total', () => {
    let state = createSoloMatch({
      scenarioId: 0,
      characterIds: ['samson', 'ann'],
      seed: 9104,
      skipDifficultyInitialWave: true,
    })

    // 1. Movimento via movementHandlers
    const samsonOrigin = state.match.characters.samson.zoneId
    const samsonAdj = getAccessibleZones(state.match.navigation.graph, samsonOrigin)[0]
    const moveRes = handleMove(
      state,
      { type: 'move', targetZoneId: samsonAdj },
      createCommandContext(state),
    )
    assert.equal(moveRes.ok, true)
    assert.equal(moveRes.state.match.characters.samson.zoneId, samsonAdj)
    state = moveRes.state

    // 2. Abertura de porta via movementHandlers
    const closedDoor = Object.values(state.match.navigation.graph.doors).find(
      d => d.state === 'closed',
    )!
    state = {
      ...state,
      match: {
        ...state.match,
        characters: {
          ...state.match.characters,
          samson: { ...state.match.characters.samson, zoneId: closedDoor.zones[0] },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            samson: { ...state.match.navigation.entities.samson, zoneId: closedDoor.zones[0] },
          },
        },
      },
    }
    const doorRes = handleOpenDoor(
      state,
      { type: 'open_door', doorId: closedDoor.id },
      createCommandContext(state),
    )
    assert.equal(doorRes.ok, true)
    assert.equal(doorRes.doorAttempt?.opened, true)
    state = doorRes.state

    // 3. Busca e descarte via inventoryHandlers preservando conservação de cartas
    const buildingZone = Object.values(state.match.navigation.graph.zones).find(
      z => z.category === 'building',
    )!
    state = {
      ...state,
      match: {
        ...state.match,
        enemies: [],
        characters: {
          ...state.match.characters,
          samson: {
            ...state.match.characters.samson,
            zoneId: buildingZone.id,
            actionsRemaining: 3,
          },
        },
        navigation: {
          ...state.match.navigation,
          entities: {
            ...state.match.navigation.entities,
            samson: {
              ...state.match.navigation.entities.samson,
              zoneId: buildingZone.id,
              actionsRemaining: 3,
            },
          },
        },
      },
    }
    const searchRes = handleSearch(state, { type: 'search' }, createCommandContext(state))
    assert.equal(searchRes.ok, true)
    state = searchRes.state

    const backpackItem = state.match.inventories.samson.backpack[0]
    if (backpackItem) {
      const discRes = handleDiscard(
        state,
        { type: 'discard', instanceId: backpackItem.instanceId },
        createCommandContext(state),
      )
      assert.equal(discRes.ok, true)
      state = discRes.state
    }
    assert.equal(
      checkInventoryConservation(
        state.match.equipmentDeck,
        Object.values(state.match.inventories),
        state.match.conservation.expectedEquipmentCards,
      ).valid,
      true,
    )

    // 4. Combate + Recarga via combatHandlers
    const combatState = {
      ...state,
      unloadedWeaponIds: ['hc-reload-test'],
      match: {
        ...state.match,
        inventories: {
          ...state.match.inventories,
          samson: {
            ...state.match.inventories.samson,
            hands: [
              ...state.match.inventories.samson.hands.slice(0, 1),
              { instanceId: 'hc-reload-test', definitionId: 'hand-crossbow' },
            ],
          },
        },
        enemies: [{ id: 'w-combat-1', typeId: 'walker', zoneId: buildingZone.id, health: 1 }],
      },
    }
    const reloadRes = handleReloadWeapon(
      combatState,
      { type: 'reload_weapon', weaponInstanceId: 'hc-reload-test' },
      createCommandContext(combatState),
    )
    assert.equal(reloadRes.ok, true)
    assert.equal(reloadRes.state.unloadedWeaponIds.includes('hc-reload-test'), false)

    const atkRes = handleAttack(
      reloadRes.state,
      { type: 'attack', targetEnemyId: 'w-combat-1' },
      createCommandContext(reloadRes.state),
    )
    assert.equal(atkRes.ok, true)
    assert.ok(atkRes.combat)

    // 5. Skill especial via skillHandlers (Ann usando bloodlust_melee)
    const annStateBase = createSoloMatch({
      scenarioId: 0,
      characterIds: ['ann'],
      seed: 9105,
      skipDifficultyInitialWave: true,
    })
    const annZone = annStateBase.match.characters.ann.zoneId
    const annTargetZone = getAccessibleZones(annStateBase.match.navigation.graph, annZone)[0]
    const annState = {
      ...annStateBase,
      match: {
        ...annStateBase.match,
        enemies: [{ id: 'w-ann-skill', typeId: 'walker', zoneId: annTargetZone, health: 1 }],
      },
    }
    const skillRes = handleUseSkillAction(
      annState,
      {
        type: 'use_skill_action',
        request: {
          skillId: 'bloodlust_melee',
          targetZoneId: annTargetZone,
          distance: 1,
          targetZoneZombieCount: 1,
        },
      },
      createCommandContext(annState),
    )
    assert.equal(skillRes.ok, true)
    assert.equal(skillRes.state.match.characters.ann.zoneId, annTargetZone)

    // 6. Fim de turno e Fase dos Zumbis via turnAndZombieHandlers
    const endRes = handleEndTurn(
      skillRes.state,
      { type: 'end_turn' },
      createCommandContext(skillRes.state),
    )
    assert.equal(endRes.ok, true)
    assert.ok(endRes.roundResolution)
    assert.equal(endRes.state.match.round, 2)
    assert.equal(checkPoolConservation(endRes.state.match.spawning).valid, true)
  })

  it('debug/* executa presets, empilhamento, passos isolados e mantém invariantes', () => {
    const preset = createDebugScenarioPreset('double_spawn_chain', {
      scenarioId: 4,
      seed: 9201,
    })
    assert.equal(preset.ok, true)
    assert.equal(preset.state.zombieDeck.drawPile[0], 'Z47')

    const stacked = stackZombieDeckTop(preset.state, ['Z08', 'Z09'])
    assert.equal(stacked.ok, true)
    assert.equal(stacked.state.zombieDeck.drawPile[0], 'Z08')

    const invariantsBefore = getDebugInvariants(stacked.state)
    assert.equal(invariantsBefore.poolValid, true)
    assert.equal(invariantsBefore.zombieDeckValid, true)
    assert.equal(invariantsBefore.inventoryValid, true)

    const spawnStep = debugRunSpawnStep(stacked.state)
    assert.equal(spawnStep.ok, true)
    assert.ok(spawnStep.drawnCards.length >= 1)

    const withXp = debugSetSurvivorXp(spawnStep.state, 'clovis', 7)
    assert.equal(withXp.ok, true)
    assert.equal(withXp.state.match.characters.clovis.dangerLevel, 'yellow')

    const startZone = withXp.state.match.characters.clovis.zoneId
    const withThreat = debugSpawnEnemy(
      debugSetSurvivorHealth(withXp.state, 'clovis', 2).state,
      { typeId: 'walker', zoneId: startZone, count: 1 },
    )
    const activation = debugRunZombieActivationStep(withThreat.state)
    assert.equal(activation.ok, true)
    assert.ok(activation.enemyAttacks.length >= 1)

    const endPhase = debugRunEndPhase(activation.state)
    assert.equal(endPhase.ok, true)
    assert.equal(endPhase.state.match.round, 2)

    const invariantsAfter = getDebugInvariants(endPhase.state)
    assert.equal(invariantsAfter.poolValid, true)
    assert.equal(invariantsAfter.zombieDeckValid, true)
    assert.equal(invariantsAfter.inventoryValid, true)
    assert.equal(
      checkZombieDeckConservation(
        endPhase.state.zombieDeck,
        Object.keys(endPhase.state.zombieDeck.cardsById).length,
      ).valid,
      true,
    )

    assert.equal(getEnemyTypeLabelPt('abomination'), 'Abominação')
    const sampleCard = endPhase.state.zombieDeck.cardsById.Z08
    assert.ok(formatZombieCardEffect(sampleCard, 'blue').length > 0)

    // Garante que dispatchSoloCommand continua funcionando normalmente após operações de debug
    const moveZones = getAccessibleZones(
      endPhase.state.match.navigation.graph,
      endPhase.state.match.characters[
        endPhase.state.match.participants.find(
          p => p.playerId === endPhase.state.match.activePlayerId,
        )!.characterId
      ].zoneId,
    )
    if (moveZones.length > 0) {
      const cmdRes = dispatchSoloCommand(endPhase.state, {
        type: 'move',
        targetZoneId: moveZones[0],
      })
      assert.equal(cmdRes.ok, true)
    }
  })
})
