import { recordLightLost, type CharacterState } from '../../characters/index.ts'
import { resolveArmorSave } from '../../combat/index.ts'
import { resolveZombiesPhase } from '../../enemies/index.ts'
import type { InventoryState } from '../../inventory/index.ts'
import { applyMissionCommand, evaluateMissionOutcome } from '../../missions/index.ts'
import type { ZoneId } from '../../navigation/index.ts'
import { createTrackedSeededRandom } from '../../persistence/index.ts'
import {
  handleSurvivorDeaths,
  mergePhaseSpawnTokensBack,
  syncMissionSurvivors,
  syncNavigationEntities,
  syncSpawnStateFromPhase,
  toPhaseSpawnTokens,
} from '../solo/stateSync.ts'
import { getArmorAndShieldInfo } from '../solo/weapons.ts'
import type { SoloEnemyAttackRecord, SoloMatchState } from '../types.ts'
import {
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugEnemyMoveRecord,
  type DebugSimulationEvent,
  type DebugStepSummary,
} from './types.ts'

/**
 * Executa isoladamente o Passo 1 da Fase dos Zumbis (Ataques -> Movimentos com Splitting -> 2ª Ação de Corredor -> Cabals),
 * retornando telemetria detalhada de cada ataque, rolagem de armadura, morte e movimento.
 */
export function debugRunZombieActivationStep(state: SoloMatchState): DebugStepSummary {
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  const workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  let workingInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
  let workingDeck = state.match.equipmentDeck
  let workingSpawning = state.match.spawning
  let workingSpawnTokens = state.spawnTokens
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const newlyDeadSurvivorIds: string[] = []
  const events: DebugSimulationEvent[] = []
  const extinguishedLights: ZoneId[] = []

  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const activeSpawnZoneIds = workingSpawnTokens.filter(t => t.active).map(t => t.zoneId)

  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingEnemyRecord,
    survivors: Object.fromEntries(
      state.match.participants.map(p => {
        const ch = workingCharacters[p.characterId]
        return [
          p.characterId,
          {
            id: p.characterId,
            zoneId:
              state.match.navigation.entities[p.characterId]?.zoneId ??
              ch.zoneId ??
              state.match.missionDefinition.startZoneId,
            health: ch.health,
            invisible:
              state.invisibleSurvivorIds.includes(p.characterId) || Boolean(ch.rottenActive),
          },
        ]
      }),
    ),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: activeSpawnZoneIds,
    spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
    reserveByType: Object.fromEntries(
      Object.entries(workingSpawning.pools).map(([k, v]) => [k, v.available]),
    ),
    nextSequenceByType: workingSpawning.nextSequenceByType,
    survivorCount: state.match.participants.length,
  })

  for (const atk of phaseRes.attacks) {
    const targetChar = workingCharacters[atk.targetSurvivorId]
    if (!targetChar || targetChar.health <= 0) continue

    const armorInfo = getArmorAndShieldInfo(
      workingInventories[atk.targetSurvivorId],
      workingDeck.definitions,
      targetChar,
    )
    const saveRes = resolveArmorSave({
      wounds: atk.damage,
      armorTarget: armorInfo.armorTarget,
      shieldTarget: armorInfo.shieldTarget,
      hasShield: armorInfo.hasShield,
      ignoresArmor: atk.ignoresArmor,
      ironHideBonus: armorInfo.ironHideBonus,
      rng: rng.next,
    })

    const prevSnapshot = { ...workingCharacters }
    const remainingHealth = Math.max(0, targetChar.health - saveRes.woundsTaken)
    workingCharacters[atk.targetSurvivorId] = {
      ...targetChar,
      health: remainingHealth,
    }

    const survivorName =
      state.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId
    const enemyType = livingEnemyRecord[atk.enemyId]?.typeId ?? 'walker'
    const rolls = [...saveRes.initialRolls, ...saveRes.rerollRolls]
    const armorNote = saveRes.armorIgnored
      ? 'ignora armadura'
      : saveRes.targetUsed !== null
        ? `armadura ${saveRes.targetUsed}+ [${rolls.join(', ')}]${saveRes.woundsPrevented > 0 ? ' BLOQUEOU!' : ''}`
        : 'sem armadura'

    events.push({
      id: nextEventId('atk'),
      category: 'attack',
      title: `${getEnemyTypeLabelPt(enemyType)} atacou ${survivorName}`,
      detail: `Zona ${atk.zoneId} · Dano: ${saveRes.woundsTaken} (${armorNote}) · HP restante: ${remainingHealth}/${targetChar.maxHealth}`,
      zoneId: atk.zoneId,
      enemyId: atk.enemyId,
      survivorId: atk.targetSurvivorId,
    })

    if (remainingHealth <= 0) {
      const deaths = handleSurvivorDeaths({
        prevCharacters: prevSnapshot,
        nextCharacters: workingCharacters,
        inventories: workingInventories,
        equipmentDeck: workingDeck,
      })
      workingInventories = deaths.inventories
      workingDeck = deaths.equipmentDeck
      for (const deadId of deaths.newlyDeadIds) {
        newlyDeadSurvivorIds.push(deadId)
        events.push({
          id: nextEventId('death'),
          category: 'death',
          title: `${survivorName} morreu!`,
          detail: `Eliminado por ${getEnemyTypeLabelPt(enemyType)} (${atk.enemyId}) na zona ${atk.zoneId}. Inventário descartado.`,
          zoneId: atk.zoneId,
          survivorId: deadId,
          enemyId: atk.enemyId,
        })
      }
    }

    enemyAttacks.push({
      enemyId: atk.enemyId,
      targetSurvivorId: atk.targetSurvivorId,
      zoneId: atk.zoneId,
      damageApplied: saveRes.woundsTaken,
      remainingHealth,
      armorRolls: rolls,
      armorThreshold: saveRes.targetUsed,
      blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
      armorIgnored: saveRes.armorIgnored,
      armorSave: saveRes,
    })
  }

  const enemyMoves: DebugEnemyMoveRecord[] = phaseRes.moves.map(mv => {
    const typeId =
      phaseRes.state.enemies[mv.enemyId]?.typeId ??
      livingEnemyRecord[mv.enemyId]?.typeId ??
      'walker'
    const mappedStep: DebugEnemyMoveRecord['step'] =
      mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action'
    events.push({
      id: nextEventId('zmove'),
      category: 'move',
      title: `${getEnemyTypeLabelPt(typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
      detail: `${mv.enemyId} · ${mappedStep === 'runner_second_action' ? '2ª ação de Corredor' : 'Movimento normal'}`,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      zoneId: mv.toZoneId,
      enemyId: mv.enemyId,
    })
    return {
      enemyId: mv.enemyId,
      typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mappedStep,
    }
  })

  for (const sp of phaseRes.splits) {
    events.push({
      id: nextEventId('split'),
      category: 'spawn',
      title: `Splitting na zona ${sp.fromZoneId}`,
      detail: `${getEnemyTypeLabelPt(sp.typeId)} dividiu-se em ${sp.targetZones.join(', ')} (+${sp.addedEnemyIds.length} miniatura(s))`,
      zoneId: sp.fromZoneId,
    })
  }

  for (const ev of phaseRes.events) {
    if (ev.type === 'LIGHT_EXTINGUISHED' && !extinguishedLights.includes(ev.zoneId)) {
      extinguishedLights.push(ev.zoneId)
    }
  }

  workingSpawnTokens = mergePhaseSpawnTokensBack(workingSpawnTokens, phaseRes.spawnTokens)
  workingSpawning = syncSpawnStateFromPhase(
    workingSpawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  )
  const currentEnemies = Object.values(phaseRes.state.enemies)

  let nextMission = syncMissionSurvivors(
    state.match.mission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: currentEnemies,
    },
    workingSpawnTokens,
  )
  let nextPressure = state.match.pressure

  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'EXTINGUISH_LIGHT',
      zoneId,
    })
    if (extRes.ok) {
      nextMission = extRes.state
      const pressureRes = recordLightLost(nextPressure, workingCharacters, 1)
      nextPressure = pressureRes.pressure
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        workingCharacters[cid] = cstate
      }
    }
  }

  if (phaseRes.escapedNecromancers.length > 0 || phaseRes.defeatTriggered) {
    for (const esc of phaseRes.escapedNecromancers) {
      events.push({
        id: nextEventId('necro-esc'),
        category: 'phase',
        title: `Necromante fugiu (${esc.enemyId})`,
        detail: `Escapou pela zona ${esc.escapeZoneId}.`,
        zoneId: esc.escapeZoneId,
        enemyId: esc.enemyId,
      })
    }
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escRes.ok) nextMission = escRes.state
  }

  const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    spawnTokens: workingSpawnTokens,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        workingCharacters,
        state.match.activePlayerId,
      ),
      mission: outcome.state,
      pressure: nextPressure,
      characters: workingCharacters,
      inventories: workingInventories,
      equipmentDeck: workingDeck,
      spawning: workingSpawning,
      enemies: currentEnemies,
    },
  }

  const msg = `Passo 1 (Ativação dos Zumbis): ${phaseRes.activatedEnemyIds.length} ativado(s), ${enemyAttacks.length} ataque(s), ${enemyMoves.length} movimento(s)${newlyDeadSurvivorIds.length > 0 ? `, ${newlyDeadSurvivorIds.length} morte(s)!` : '.'}`

  return {
    ok: true,
    state: nextState,
    message: msg,
    events:
      events.length > 0
        ? events
        : [
            {
              id: nextEventId('phase1'),
              category: 'phase',
              title: 'Ativação dos Zumbis concluída',
              detail: 'Nenhum zumbi atacou ou se moveu.',
            },
          ],
    drawnCards: [],
    enemyMoves,
    enemyAttacks,
    spawnedEnemies: [],
    newlyDeadSurvivorIds,
    extraActivations: phaseRes.extraActivationTypes,
  }
}
