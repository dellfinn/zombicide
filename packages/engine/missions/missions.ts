import { getConnection, getZone } from '../navigation/index.ts'
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionEvent,
  MissionState,
  MissionSurvivor,
} from './types.ts'
import { validateMissionDefinition } from './validation.ts'

export function createMissionState(
  definition: MissionDefinition,
  survivorIds: readonly string[],
): MissionState {
  const validation = validateMissionDefinition(definition)
  if (!validation.valid) {
    throw new Error(`Missão inválida ("${definition.id}"): ${validation.issues.join(' ')}`)
  }
  if (survivorIds.length === 0) {
    throw new Error('A missão precisa de pelo menos um sobrevivente.')
  }

  const survivors: Record<string, MissionSurvivor> = {}
  for (const id of survivorIds) {
    if (survivors[id]) {
      throw new Error(`Sobrevivente duplicado na missão: "${id}"`)
    }
    survivors[id] = {
      id,
      zoneId: definition.startZoneId,
      alive: true,
    }
  }

  return {
    missionId: definition.id,
    status: 'in_progress',
    round: 1,
    litZones: [...definition.initialLitZones],
    activeBeaconZones: [],
    beaconHoldRounds: 0,
    ...(definition.objective.kind === 'escort_cart'
      ? { cartZoneId: definition.objective.originZoneId }
      : {}),
    survivors,
    pressureLevel: 0,
  }
}

export function resetMissionState(
  definition: MissionDefinition,
  survivorIds: readonly string[],
): MissionState {
  return createMissionState(definition, survivorIds)
}

function isVictorySatisfied(
  definition: MissionDefinition,
  state: MissionState,
): string | null {
  const livingSurvivors = Object.values(state.survivors).filter(s => s.alive)
  if (livingSurvivors.length === 0) return null

  const obj = definition.objective
  if (obj.kind === 'beacon_and_exit') {
    const beaconLit = state.activeBeaconZones.includes(obj.beaconZoneId)
    const allAtExit = livingSurvivors.every(s => s.zoneId === obj.exitZoneId)
    if (beaconLit && allAtExit) {
      return 'Farol central aceso e todo o grupo alcançou a saída.'
    }
    return null
  }

  if (obj.kind === 'escort_cart') {
    const cartArrived = state.cartZoneId === obj.destinationZoneId
    const destinationLit = state.litZones.includes(obj.destinationZoneId)
    if (cartArrived && destinationLit) {
      return 'Carroça escoltada com sucesso até o ponto iluminado de destino.'
    }
    return null
  }

  if (obj.kind === 'hold_beacons') {
    const bothLit = obj.beaconZoneIds.every(id => state.activeBeaconZones.includes(id))
    if (bothLit && state.beaconHoldRounds >= obj.requiredRounds) {
      return `Dois faróis mantidos ativos por ${obj.requiredRounds} rodada(s).`
    }
    return null
  }

  return null
}

/**
 * Avalia vitória PRIMEIRO e derrota depois (C11).
 * Quando `isEndOfRound` é true, verifica se todas as luzes se apagaram ao fim da rodada.
 */
export function evaluateMissionOutcome(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound = false,
): { readonly state: MissionState; readonly events: readonly MissionEvent[] } {
  if (state.status !== 'in_progress') {
    return { state, events: [] }
  }

  // 1. Resolver a vitória primeiro (regra explícita de C11)
  const victoryReason = isVictorySatisfied(definition, state)
  if (victoryReason !== null) {
    return {
      state: {
        ...state,
        status: 'victory',
        outcomeReason: victoryReason,
      },
      events: [
        {
          type: 'MISSION_COMPLETED',
          missionId: definition.id,
          reason: victoryReason,
        },
      ],
    }
  }

  // 2. Depois avaliar condições de derrota
  const livingSurvivors = Object.values(state.survivors).filter(s => s.alive)
  if (livingSurvivors.length === 0) {
    const reason = 'Todos os sobreviventes foram derrotados.'
    return {
      state: { ...state, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  if (isEndOfRound && state.litZones.length === 0) {
    const reason = 'Todas as luzes se apagaram ao fim da rodada.'
    return {
      state: { ...state, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  return { state, events: [] }
}

export function applyMissionCommand(
  definition: MissionDefinition,
  state: MissionState,
  command: MissionCommand,
): MissionCommandResult {
  if (state.status !== 'in_progress') {
    return {
      ok: false,
      state,
      errorCode: 'MISSION_ALREADY_ENDED',
      errorMessage: `Missão "${definition.id}" já encerrada (${state.status}).`,
      events: [],
    }
  }

  const events: MissionEvent[] = []
  let nextState: MissionState = state

  switch (command.type) {
    case 'LIGHT_BEACON': {
      const survivor = state.survivors[command.survivorId]
      if (!survivor || !survivor.alive) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_SURVIVOR',
          errorMessage: `Sobrevivente "${command.survivorId}" inválido ou derrotado.`,
          events: [],
        }
      }
      if (!getZone(definition.graph, command.zoneId)) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_ZONE',
          errorMessage: `Zona "${command.zoneId}" não existe.`,
          events: [],
        }
      }
      if (survivor.zoneId !== command.zoneId) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente "${survivor.id}" precisa estar em "${command.zoneId}" para acender o farol.`,
          events: [],
        }
      }
      const nextBeacons = state.activeBeaconZones.includes(command.zoneId)
        ? state.activeBeaconZones
        : [...state.activeBeaconZones, command.zoneId]
      const nextLit = state.litZones.includes(command.zoneId)
        ? state.litZones
        : [...state.litZones, command.zoneId]

      nextState = {
        ...state,
        activeBeaconZones: nextBeacons,
        litZones: nextLit,
      }
      events.push({
        type: 'BEACON_LIT',
        zoneId: command.zoneId,
        survivorId: survivor.id,
      })
      break
    }

    case 'EXTINGUISH_LIGHT': {
      if (!getZone(definition.graph, command.zoneId)) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_ZONE',
          errorMessage: `Zona "${command.zoneId}" não existe.`,
          events: [],
        }
      }
      const hadLight = state.litZones.includes(command.zoneId)
      const nextPressure = hadLight ? state.pressureLevel + 1 : state.pressureLevel
      nextState = {
        ...state,
        litZones: state.litZones.filter(z => z !== command.zoneId),
        activeBeaconZones: state.activeBeaconZones.filter(z => z !== command.zoneId),
        beaconHoldRounds: state.activeBeaconZones.includes(command.zoneId)
          ? 0
          : state.beaconHoldRounds,
        pressureLevel: nextPressure,
      }
      if (hadLight) {
        events.push({
          type: 'LIGHT_EXTINGUISHED',
          zoneId: command.zoneId,
          pressureLevel: nextPressure,
        })
      }
      break
    }

    case 'MOVE_SURVIVOR': {
      const survivor = state.survivors[command.survivorId]
      if (!survivor || !survivor.alive) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_SURVIVOR',
          errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
          events: [],
        }
      }
      const conn = getConnection(definition.graph, survivor.zoneId, command.toZoneId)
      if (!conn || conn.passage !== 'open') {
        return {
          ok: false,
          state,
          errorCode: 'NO_OPEN_PATH',
          errorMessage: `Sem passagem aberta de "${survivor.zoneId}" para "${command.toZoneId}".`,
          events: [],
        }
      }
      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            zoneId: command.toZoneId,
          },
        },
      }
      break
    }

    case 'MOVE_CART': {
      if (definition.objective.kind !== 'escort_cart' || !state.cartZoneId) {
        return {
          ok: false,
          state,
          errorCode: 'CART_NOT_CONFIGURED',
          errorMessage: 'Esta missão não possui carroça para escolta.',
          events: [],
        }
      }
      const survivor = state.survivors[command.survivorId]
      if (!survivor || !survivor.alive) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_SURVIVOR',
          errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
          events: [],
        }
      }
      if (survivor.zoneId !== state.cartZoneId) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente precisa estar na zona da carroça ("${state.cartZoneId}").`,
          events: [],
        }
      }
      const conn = getConnection(definition.graph, state.cartZoneId, command.toZoneId)
      if (!conn || conn.passage !== 'open') {
        return {
          ok: false,
          state,
          errorCode: 'NO_OPEN_PATH',
          errorMessage: `Sem passagem aberta para a carroça de "${state.cartZoneId}" até "${command.toZoneId}".`,
          events: [],
        }
      }
      const fromZoneId = state.cartZoneId
      nextState = {
        ...state,
        cartZoneId: command.toZoneId,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            zoneId: command.toZoneId,
          },
        },
      }
      events.push({
        type: 'CART_MOVED',
        fromZoneId,
        toZoneId: command.toZoneId,
        survivorId: survivor.id,
      })
      break
    }

    case 'END_ROUND': {
      let nextHold = state.beaconHoldRounds
      if (definition.objective.kind === 'hold_beacons') {
        const bothLit = definition.objective.beaconZoneIds.every(id =>
          state.activeBeaconZones.includes(id),
        )
        nextHold = bothLit ? state.beaconHoldRounds + 1 : 0
      }

      nextState = {
        ...state,
        round: state.round + 1,
        beaconHoldRounds: nextHold,
      }
      events.push({
        type: 'ROUND_FINISHED',
        round: state.round,
        beaconHoldRounds: nextHold,
      })

      const endEval = evaluateMissionOutcome(definition, nextState, true)
      return {
        ok: true,
        state: endEval.state,
        events: [...events, ...endEval.events],
      }
    }
  }

  const outcome = evaluateMissionOutcome(definition, nextState, false)
  return {
    ok: true,
    state: outcome.state,
    events: [...events, ...outcome.events],
  }
}
