import {
  canUseTypedFreeAction,
  getSurvivorFreeActions,
} from '../characters/index.ts'
import { findShortestPath, type ZoneId } from '../navigation/index.ts'
import {
  dispatchSoloCommand,
  getEquippedWeaponProfiles,
  getMovementCostForZone,
  getValidAttackTargetIds,
} from './solo.ts'
import type {
  SoloCommand,
  SoloCommandResult,
  SoloMatchState,
} from './types.ts'

export interface MultiStepMovePlan {
  readonly ok: boolean
  readonly commands: readonly SoloCommand[]
  readonly path: readonly ZoneId[]
  readonly stepsRequired: number
  readonly totalApCost: number
  readonly usesFreeMoveCount: number
  readonly finalZoneId: ZoneId | null
  readonly previewState?: SoloMatchState
  readonly reasonCode?: string
  readonly message: string
}

export interface MeleeChargeAndAttackPlan {
  readonly ok: boolean
  readonly commands: readonly SoloCommand[]
  readonly path: readonly ZoneId[]
  readonly moveSteps: number
  readonly moveApCost: number
  readonly attackApCost: number
  readonly totalApCost: number
  readonly targetZoneId: ZoneId | null
  readonly targetEnemyId: string
  readonly reasonCode?: string
  readonly message: string
}

export interface SoloCommandSequenceStep {
  readonly command: SoloCommand
  readonly prevState: SoloMatchState
  readonly result: SoloCommandResult
}

export interface SoloCommandSequenceExecution {
  readonly ok: boolean
  readonly steps: readonly SoloCommandSequenceStep[]
  readonly finalState: SoloMatchState
  readonly failedStep?: SoloCommandSequenceStep
}

function resolveCharacterId(state: SoloMatchState, characterId?: string): string {
  if (characterId) return characterId
  const activeParticipant =
    state.match.participants.find(p => p.playerId === state.match.activePlayerId) ??
    state.match.participants[0]
  return activeParticipant.characterId
}

/**
 * Retorna `true` somente quando o sobrevivente possui ao menos uma arma equipada
 * nas mãos (ou slot especial Body / Three Hands) e TODAS as armas/modos equipados
 * são estritamente corpo a corpo (alcance máximo 0).
 */
export function hasOnlyMeleeWeaponsEquipped(
  state: SoloMatchState,
  characterId?: string,
): boolean {
  const charId = resolveCharacterId(state, characterId)
  const inventory = state.match.inventories[charId]
  const charDef = state.match.characterDefinitions[charId]
  const profiles = getEquippedWeaponProfiles(
    inventory,
    state.match.equipmentDeck.definitions,
    charDef?.bodySlotEquipmentId,
  )

  if (profiles.length === 0) return false

  return profiles.every(profile => {
    if (profile.kind !== 'melee' || profile.maxRange > 0) {
      return false
    }
    if (profile.profiles) {
      for (const [mode, modeProfile] of Object.entries(profile.profiles)) {
        if (!modeProfile) continue
        if (mode !== 'melee' || modeProfile.maxRange > 0) {
          return false
        }
      }
    }
    return true
  })
}

/**
 * Planeja o movimento passo a passo até qualquer zona alcançável pelo menor caminho
 * aberto, respeitando exatamente todas as regras de movimento do motor:
 * - portas fechadas/paredes bloqueiam o caminho;
 * - penalidade de saída por zumbis na zona atual ou em zonas intermediárias (ou Slippery);
 * - ações gratuitas de movimento (ex.: Nelly, Speed, Hit & Run) consumidas na ordem real;
 * - parada automática caso um passo conclua a missão.
 */
export function planMultiStepMove(
  state: SoloMatchState,
  targetZoneId: ZoneId,
  characterId?: string,
): MultiStepMovePlan {
  const charId = resolveCharacterId(state, characterId)
  const survivor = state.match.characters[charId]
  const actorName = state.match.characterDefinitions[charId]?.name ?? charId

  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      commands: [],
      path: [],
      stepsRequired: 0,
      totalApCost: 0,
      usesFreeMoveCount: 0,
      finalZoneId: null,
      reasonCode: 'MATCH_ALREADY_ENDED',
      message: 'A partida já foi encerrada.',
    }
  }

  if (!survivor || survivor.health <= 0) {
    return {
      ok: false,
      commands: [],
      path: [],
      stepsRequired: 0,
      totalApCost: 0,
      usesFreeMoveCount: 0,
      finalZoneId: null,
      reasonCode: 'INVALID_ACTOR',
      message: `${actorName} não pode se mover.`,
    }
  }

  const originZone = state.match.navigation.entities[charId]?.zoneId ?? survivor.zoneId
  if (!originZone || originZone === targetZoneId) {
    return {
      ok: false,
      commands: [],
      path: originZone ? [originZone] : [],
      stepsRequired: 0,
      totalApCost: 0,
      usesFreeMoveCount: 0,
      finalZoneId: originZone ?? null,
      reasonCode: 'SAME_ZONE',
      message: `${actorName} já está nesta zona.`,
    }
  }

  const shortest = findShortestPath(state.match.navigation.graph, originZone, targetZoneId)
  if (!shortest.reachable || shortest.path.length < 2) {
    return {
      ok: false,
      commands: [],
      path: [],
      stepsRequired: 0,
      totalApCost: 0,
      usesFreeMoveCount: 0,
      finalZoneId: null,
      reasonCode: 'UNREACHABLE',
      message: `Não há caminho aberto até ${targetZoneId} (verifique portas fechadas ou obstáculos).`,
    }
  }

  const stepZones = shortest.path.slice(1)
  const commands: SoloCommand[] = []
  let workingState = state
  let totalApCost = 0
  let usesFreeMoveCount = 0

  for (let i = 0; i < stepZones.length; i += 1) {
    const nextZone = stepZones[i]
    const stepCost = getMovementCostForZone(workingState, charId, nextZone)
    const moveCommand: SoloCommand = { type: 'move', targetZoneId: nextZone }
    const stepRes = dispatchSoloCommand(workingState, moveCommand)

    if (!stepRes.ok) {
      // Estima o custo total real restante para exibição precisa no preview
      let estimatedTotal = totalApCost + stepCost.apCost
      for (let j = i + 1; j < stepZones.length; j += 1) {
        const fromZone = stepZones[j - 1]
        const zombiesInFrom = workingState.match.enemies.filter(
          e => e.health > 0 && e.zoneId === fromZone,
        ).length
        estimatedTotal += 1 + zombiesInFrom
      }

      const availableAp = survivor.actionsRemaining
      const message =
        stepRes.errorCode === 'INSUFFICIENT_ACTIONS'
          ? `${actorName} precisa de ${estimatedTotal} PA para chegar até ${targetZoneId}, mas possui apenas ${availableAp} PA.`
          : stepRes.message

      return {
        ok: false,
        commands: [],
        path: shortest.path,
        stepsRequired: stepZones.length,
        totalApCost: estimatedTotal,
        usesFreeMoveCount,
        finalZoneId: null,
        reasonCode: stepRes.errorCode ?? 'INVALID_MOVE',
        message,
      }
    }

    totalApCost += stepCost.apCost
    if (stepCost.usesFreeMove) {
      usesFreeMoveCount += 1
    }
    commands.push(moveCommand)
    workingState = stepRes.state

    if (workingState.match.mission.status !== 'in_progress') {
      break
    }
  }

  const finalZoneId =
    workingState.match.navigation.entities[charId]?.zoneId ??
    workingState.match.characters[charId]?.zoneId ??
    targetZoneId

  return {
    ok: true,
    commands,
    path: shortest.path,
    stepsRequired: commands.length,
    totalApCost,
    usesFreeMoveCount,
    finalZoneId,
    previewState: workingState,
    message: `${actorName} pode avançar ${commands.length} zona(s) até ${finalZoneId} (${totalApCost} PA).`,
  }
}

/**
 * Quando o sobrevivente ativo tem APENAS armas corpo a corpo equipadas, planeja
 * andar até a zona do zumbi clicado e desferir um ataque corpo a corpo em 1 clique.
 */
export function planMeleeChargeAndAttack(
  state: SoloMatchState,
  targetEnemyId: string,
  characterId?: string,
): MeleeChargeAndAttackPlan {
  const charId = resolveCharacterId(state, characterId)
  const survivor = state.match.characters[charId]
  const actorName = state.match.characterDefinitions[charId]?.name ?? charId

  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      commands: [],
      path: [],
      moveSteps: 0,
      moveApCost: 0,
      attackApCost: 0,
      totalApCost: 0,
      targetZoneId: null,
      targetEnemyId,
      reasonCode: 'MATCH_ALREADY_ENDED',
      message: 'A partida já foi encerrada.',
    }
  }

  if (!hasOnlyMeleeWeaponsEquipped(state, charId)) {
    return {
      ok: false,
      commands: [],
      path: [],
      moveSteps: 0,
      moveApCost: 0,
      attackApCost: 0,
      totalApCost: 0,
      targetZoneId: null,
      targetEnemyId,
      reasonCode: 'NOT_MELEE_ONLY',
      message: 'Este zumbi está fora do alcance ou sem linha de visão da arma equipada.',
    }
  }

  const enemy = state.match.enemies.find(e => e.id === targetEnemyId && e.health > 0)
  if (!enemy) {
    return {
      ok: false,
      commands: [],
      path: [],
      moveSteps: 0,
      moveApCost: 0,
      attackApCost: 0,
      totalApCost: 0,
      targetZoneId: null,
      targetEnemyId,
      reasonCode: 'TARGET_NOT_FOUND',
      message: 'Alvo selecionado não encontrado.',
    }
  }

  const originZone = state.match.navigation.entities[charId]?.zoneId ?? survivor?.zoneId
  if (!originZone || !survivor || survivor.health <= 0) {
    return {
      ok: false,
      commands: [],
      path: [],
      moveSteps: 0,
      moveApCost: 0,
      attackApCost: 0,
      totalApCost: 0,
      targetZoneId: enemy.zoneId,
      targetEnemyId,
      reasonCode: 'INVALID_ACTOR',
      message: `${actorName} não pode atacar agora.`,
    }
  }

  let stateAfterMove = state
  let moveCommands: readonly SoloCommand[] = []
  let movePath: readonly ZoneId[] = [originZone]
  let moveSteps = 0
  let moveApCost = 0

  if (originZone !== enemy.zoneId) {
    const movePlan = planMultiStepMove(state, enemy.zoneId, charId)
    if (!movePlan.ok || !movePlan.previewState) {
      return {
        ok: false,
        commands: [],
        path: movePlan.path,
        moveSteps: movePlan.stepsRequired,
        moveApCost: movePlan.totalApCost,
        attackApCost: 1,
        totalApCost: movePlan.totalApCost + 1,
        targetZoneId: enemy.zoneId,
        targetEnemyId,
        reasonCode: movePlan.reasonCode ?? 'UNREACHABLE',
        message: movePlan.message,
      }
    }
    stateAfterMove = movePlan.previewState
    moveCommands = movePlan.commands
    movePath = movePlan.path
    moveSteps = movePlan.stepsRequired
    moveApCost = movePlan.totalApCost
  }

  const survivorAfterMove = stateAfterMove.match.characters[charId]
  const hasFreeMelee =
    survivorAfterMove !== undefined &&
    canUseTypedFreeAction(getSurvivorFreeActions(survivorAfterMove), 'melee')
  const attackApCost = hasFreeMelee ? 0 : 1

  if (!survivorAfterMove || (!hasFreeMelee && survivorAfterMove.actionsRemaining < 1)) {
    return {
      ok: false,
      commands: [],
      path: movePath,
      moveSteps,
      moveApCost,
      attackApCost: 1,
      totalApCost: moveApCost + 1,
      targetZoneId: enemy.zoneId,
      targetEnemyId,
      reasonCode: 'INSUFFICIENT_ACTIONS_FOR_ATTACK',
      message: `${actorName} precisa de ${moveApCost + 1} PA para avançar até ${enemy.zoneId} e atacar (possui ${survivor.actionsRemaining} PA).`,
    }
  }

  const validTargetsAfterMove = getValidAttackTargetIds(stateAfterMove, charId)
  if (!validTargetsAfterMove.includes(targetEnemyId)) {
    return {
      ok: false,
      commands: [],
      path: movePath,
      moveSteps,
      moveApCost,
      attackApCost,
      totalApCost: moveApCost + attackApCost,
      targetZoneId: enemy.zoneId,
      targetEnemyId,
      reasonCode: 'TARGET_OUT_OF_RANGE',
      message: `${actorName} não consegue atingir este alvo em combate corpo a corpo.`,
    }
  }

  const attackCommand: SoloCommand = {
    type: 'attack',
    targetEnemyId,
    attackMode: 'melee',
  }

  return {
    ok: true,
    commands: [...moveCommands, attackCommand],
    path: movePath,
    moveSteps,
    moveApCost,
    attackApCost,
    totalApCost: moveApCost + attackApCost,
    targetZoneId: enemy.zoneId,
    targetEnemyId,
    message: `${actorName} avança ${moveSteps} zona(s) até ${enemy.zoneId} e ataca (${moveApCost + attackApCost} PA).`,
  }
}

/**
 * Executa uma sequência de comandos solo de forma pura e determinística, parando
 * imediatamente se algum comando falhar ou se a partida encerrar.
 */
export function executeSoloCommandSequence(
  initialState: SoloMatchState,
  commands: readonly SoloCommand[],
): SoloCommandSequenceExecution {
  const steps: SoloCommandSequenceStep[] = []
  let currentState = initialState

  for (const command of commands) {
    const prevState = currentState
    const result = dispatchSoloCommand(prevState, command)
    const step: SoloCommandSequenceStep = { command, prevState, result }
    steps.push(step)

    if (!result.ok) {
      return {
        ok: false,
        steps,
        finalState: prevState,
        failedStep: step,
      }
    }

    currentState = result.state
    if (currentState.match.mission.status !== 'in_progress') {
      break
    }
  }

  return {
    ok: true,
    steps,
    finalState: currentState,
  }
}
