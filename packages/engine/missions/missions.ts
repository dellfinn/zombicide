import { getConnection, getZone } from '../navigation/index.ts'
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionEvent,
  MissionState,
  MissionSurvivor,
  ObjectiveTokenState,
  QuestGoalRequirement,
  VaultState,
} from './types.ts'
import { validateMissionDefinition } from './validation.ts'

const DEFAULT_RED_DANGER_XP = 43
const DEFAULT_NECROMANCER_SPAWN_LIMIT = 6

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
      xp: 0,
      escaped: false,
      vaultArtifactsTaken: [],
    }
  }

  const objectiveTokens: Record<string, ObjectiveTokenState> = {}
  for (const token of definition.objectiveTokens ?? []) {
    objectiveTokens[token.id] = {
      id: token.id,
      zoneId: token.zoneId,
      color: token.color,
      revealed: !token.hiddenColor,
      taken: false,
    }
  }

  const unlockedDoorIds = (definition.coloredDoors ?? [])
    .filter(d => d.unlockCondition.kind === 'always_openable')
    .map(d => d.doorId)

  const vaults: Record<string, VaultState> = {}
  for (const vault of definition.vaults ?? []) {
    vaults[vault.id] = {
      id: vault.id,
      color: vault.color,
      zoneId: vault.zoneId,
      remainingArtifacts: [...vault.initialArtifacts],
      takenArtifacts: [],
    }
  }

  const activeSpawnZones = definition.activeSpawnZones ? [...definition.activeSpawnZones] : []
  const initiallyActiveColors = (definition.coloredSpawnZones ?? [])
    .filter(s => s.initiallyActive)
    .map(s => s.color)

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
    objectiveTokens,
    unlockedDoorIds,
    openedDoorIds: [],
    vaults,
    activeSpawnZones,
    activatedSpawnColors: initiallyActiveColors,
    activeSpawnTokenCount: activeSpawnZones.length,
    necromancerEscapeSpawnLimit:
      definition.necromancerEscapeSpawnLimit ?? DEFAULT_NECROMANCER_SPAWN_LIMIT,
    necromancerEscaped: false,
    killedEnemiesByType: {},
    teamFoodCards: {},
    zombieCountByZone: {},
    dragonFireZones: [],
    orderedStageCompleted: 0,
    startingSurvivorCount: survivorIds.length,
  }
}

export function resetMissionState(
  definition: MissionDefinition,
  survivorIds: readonly string[],
): MissionState {
  return createMissionState(definition, survivorIds)
}

function getAllVaultArtifactsTakenCount(state: MissionState): number {
  const fromVaults = Object.values(state.vaults ?? {}).reduce(
    (sum, vault) => sum + vault.takenArtifacts.length,
    0,
  )
  return fromVaults
}

function isRequirementSatisfied(
  req: QuestGoalRequirement,
  state: MissionState,
  isEndOfRound: boolean,
): boolean {
  const livingSurvivors = Object.values(state.survivors).filter(s => s.alive)
  if (livingSurvivors.length === 0) return false

  switch (req.kind) {
    case 'take_all_objectives': {
      const tokens = Object.values(state.objectiveTokens ?? {})
      return tokens.length > 0 && tokens.every(t => t.taken)
    }
    case 'take_specific_objective': {
      const token = state.objectiveTokens?.[req.objectiveId]
      return Boolean(token?.taken)
    }
    case 'take_vault_artifacts': {
      return getAllVaultArtifactsTakenCount(state) >= req.count
    }
    case 'kill_enemy_type': {
      return (state.killedEnemiesByType?.[req.enemyType] ?? 0) >= req.count
    }
    case 'reach_danger_level': {
      const minXp = req.minXp ?? DEFAULT_RED_DANGER_XP
      return livingSurvivors.some(s => (s.xp ?? 0) >= minXp)
    }
    case 'gather_food_cards': {
      const teamFood = state.teamFoodCards ?? {}
      return Object.entries(req.requiredCards).every(
        ([cardId, needed]) => (teamFood[cardId] ?? 0) >= needed,
      )
    }
    case 'all_survivors_in_zone_end_phase': {
      if (!isEndOfRound) return false
      if (
        req.requireAllStartingAlive &&
        state.startingSurvivorCount !== undefined &&
        livingSurvivors.length < state.startingSurvivorCount
      ) {
        return false
      }
      const zombiesInZone = state.zombieCountByZone?.[req.zoneId] ?? 0
      if (req.requireNoZombies && zombiesInZone > 0) return false
      return livingSurvivors.every(s => s.zoneId === req.zoneId)
    }
    case 'all_survivors_escape': {
      const zombiesAtExit = state.zombieCountByZone?.[req.exitZoneId] ?? 0
      const allEscapedIndividually = livingSurvivors.every(s => s.escaped === true)
      if (allEscapedIndividually) return true
      if (req.requireNoZombies && zombiesAtExit > 0) return false
      return livingSurvivors.every(s => s.escaped === true || s.zoneId === req.exitZoneId)
    }
    case 'consolidate_all_spawns_in_zone': {
      const spawns = state.activeSpawnZones ?? []
      return spawns.length > 0 && spawns.every(z => z === req.targetZoneId)
    }
    case 'trigger_dragon_fire_in_zone': {
      return (state.dragonFireZones ?? []).includes(req.targetZoneId)
    }
  }
}

function advanceOrderedStage(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound: boolean,
): MissionState {
  const official = definition.officialQuest
  if (!official || !official.ordered) {
    return state
  }
  let stage = state.orderedStageCompleted ?? 0
  const reqs = official.requirements
  while (stage < reqs.length && isRequirementSatisfied(reqs[stage], state, isEndOfRound)) {
    stage++
  }
  if (stage === (state.orderedStageCompleted ?? 0)) {
    return state
  }
  return {
    ...state,
    orderedStageCompleted: stage,
  }
}

function isVictorySatisfied(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound: boolean,
): string | null {
  const livingSurvivors = Object.values(state.survivors).filter(s => s.alive)
  if (livingSurvivors.length === 0) return null

  const official = definition.officialQuest
  if (official) {
    if (official.ordered) {
      const completedStage = state.orderedStageCompleted ?? 0
      if (completedStage >= official.requirements.length) {
        if (
          !official.finalRequirement ||
          isRequirementSatisfied(official.finalRequirement, state, isEndOfRound)
        ) {
          return `Quest ${official.questNumber} (${official.officialTitle}) concluída com sucesso.`
        }
      }
      return null
    }

    const baseSatisfied = official.requirements.every(req =>
      isRequirementSatisfied(req, state, isEndOfRound),
    )
    if (!baseSatisfied) return null

    if (official.finalRequirement) {
      if (!isRequirementSatisfied(official.finalRequirement, state, isEndOfRound)) {
        return null
      }
    }

    return `Quest ${official.questNumber} (${official.officialTitle}) concluída com sucesso.`
  }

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

function getExitZoneForMission(definition: MissionDefinition): string | null {
  const official = definition.officialQuest
  if (official) {
    if (official.finalRequirement?.kind === 'all_survivors_escape') {
      return official.finalRequirement.exitZoneId
    }
    for (const req of official.requirements) {
      if (req.kind === 'all_survivors_escape') return req.exitZoneId
    }
    return null
  }
  const obj = definition.objective
  if (obj.kind === 'beacon_and_exit') return obj.exitZoneId
  return null
}

/**
 * Avalia vitória PRIMEIRO e derrota depois (C11).
 * Quando `isEndOfRound` é true, verifica condições de End Phase (luzes em cenários legados,
 * ou fase final de Quests oficiais como Famine).
 * Também avalia derrota imediata por fuga de Necromante com >= 6 (ou limite escalado) Spawn Tokens.
 */
export function evaluateMissionOutcome(
  definition: MissionDefinition,
  state: MissionState,
  isEndOfRound = false,
): { readonly state: MissionState; readonly events: readonly MissionEvent[] } {
  if (state.status !== 'in_progress') {
    return { state, events: [] }
  }

  const progressedState = advanceOrderedStage(definition, state, isEndOfRound)

  // 1. Resolver a vitória primeiro (regra explícita de C11)
  const victoryReason = isVictorySatisfied(definition, progressedState, isEndOfRound)
  if (victoryReason !== null) {
    return {
      state: {
        ...progressedState,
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
  const livingSurvivors = Object.values(progressedState.survivors).filter(s => s.alive)
  if (livingSurvivors.length === 0) {
    const reason = 'Todos os sobreviventes foram derrotados.'
    return {
      state: { ...progressedState, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  const official = definition.officialQuest
  if (
    official?.failOnAnySurvivorDeath &&
    progressedState.startingSurvivorCount !== undefined &&
    livingSurvivors.length < progressedState.startingSurvivorCount
  ) {
    const reason = `Um sobrevivente inicial foi eliminado na Quest ${official.questNumber} (${official.officialTitle}).`
    return {
      state: { ...progressedState, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  const spawnLimit =
    progressedState.necromancerEscapeSpawnLimit ??
    definition.necromancerEscapeSpawnLimit ??
    DEFAULT_NECROMANCER_SPAWN_LIMIT
  if (
    progressedState.necromancerEscaped &&
    (progressedState.activeSpawnTokenCount ?? 0) >= spawnLimit
  ) {
    const reason = `Um Necromante escapou com ${progressedState.activeSpawnTokenCount} Spawn Tokens no tabuleiro (limite: ${spawnLimit}).`
    return {
      state: { ...progressedState, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  if (
    !official &&
    isEndOfRound &&
    progressedState.litZones.length === 0
  ) {
    const reason = 'Todas as luzes se apagaram ao fim da rodada.'
    return {
      state: { ...progressedState, status: 'defeat', outcomeReason: reason },
      events: [{ type: 'GAME_OVER', missionId: definition.id, reason }],
    }
  }

  return { state: progressedState, events: [] }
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
      const isOpenedDoor =
        conn?.doorId !== undefined && (state.openedDoorIds ?? []).includes(conn.doorId)
      if (!conn || (conn.passage !== 'open' && !isOpenedDoor)) {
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

    case 'TAKE_OBJECTIVE': {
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
      const tokenDef = (definition.objectiveTokens ?? []).find(t => t.id === command.objectiveId)
      const tokenState = state.objectiveTokens?.[command.objectiveId]
      if (!tokenDef || !tokenState) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_OBJECTIVE',
          errorMessage: `Token de objetivo "${command.objectiveId}" não existe nesta missão.`,
          events: [],
        }
      }
      if (tokenState.taken) {
        return {
          ok: false,
          state,
          errorCode: 'OBJECTIVE_ALREADY_TAKEN',
          errorMessage: `Token de objetivo "${command.objectiveId}" já foi coletado.`,
          events: [],
        }
      }
      if (survivor.zoneId !== tokenState.zoneId) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente "${survivor.id}" precisa estar em "${tokenState.zoneId}" para coletar o objetivo.`,
          events: [],
        }
      }

      const xpAwarded = tokenDef.xpReward ?? 5
      const nextTokens: Record<string, ObjectiveTokenState> = {
        ...(state.objectiveTokens ?? {}),
        [tokenState.id]: {
          ...tokenState,
          revealed: true,
          taken: true,
          takenBySurvivorId: survivor.id,
        },
      }

      const allObjectivesNowTaken = Object.values(nextTokens).every(t => t.taken)
      const unlockedDoors = new Set(state.unlockedDoorIds ?? [])
      const activeSpawns = [...(state.activeSpawnZones ?? [])]
      const activeSpawnColors = new Set(state.activatedSpawnColors ?? [])

      events.push({
        type: 'OBJECTIVE_TAKEN',
        objectiveId: tokenState.id,
        zoneId: tokenState.zoneId,
        survivorId: survivor.id,
        color: tokenState.color,
        xpAwarded,
      })

      // Desbloqueio de portas coloridas (blue/green ou all_objectives)
      for (const door of definition.coloredDoors ?? []) {
        if (unlockedDoors.has(door.doorId)) continue
        const matchesColor =
          door.unlockCondition.kind === 'objective_color' &&
          door.unlockCondition.color === tokenState.color
        const matchesAll =
          door.unlockCondition.kind === 'all_objectives' && allObjectivesNowTaken
        if (matchesColor || matchesAll) {
          unlockedDoors.add(door.doorId)
          events.push({
            type: 'DOOR_UNLOCKED',
            doorId: door.doorId,
            color: door.color,
            unlockedByObjectiveId: tokenState.id,
          })
        }
      }

      // Ativação de Spawn Zones coloridas (blue/green)
      if (tokenState.color === 'blue' || tokenState.color === 'green') {
        for (const coloredSpawn of definition.coloredSpawnZones ?? []) {
          if (coloredSpawn.color === tokenState.color && !activeSpawnColors.has(coloredSpawn.color)) {
            activeSpawnColors.add(coloredSpawn.color)
            if (!activeSpawns.includes(coloredSpawn.zoneId)) {
              activeSpawns.push(coloredSpawn.zoneId)
            }
            events.push({
              type: 'SPAWN_ZONE_ACTIVATED',
              zoneId: coloredSpawn.zoneId,
              color: coloredSpawn.color,
            })
          }
        }
      }

      // Triggers especiais da Quest definidos no token
      for (const trigger of tokenDef.triggers ?? []) {
        events.push({
          type: 'QUEST_RULE_TRIGGERED',
          triggerKind: trigger.kind,
          zoneId: tokenState.zoneId,
          survivorId: survivor.id,
          objectiveId: tokenState.id,
        })
      }

      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            xp: (survivor.xp ?? 0) + xpAwarded,
          },
        },
        objectiveTokens: nextTokens,
        unlockedDoorIds: [...unlockedDoors],
        activeSpawnZones: activeSpawns,
        activatedSpawnColors: [...activeSpawnColors],
        activeSpawnTokenCount: Math.max(state.activeSpawnTokenCount ?? 0, activeSpawns.length),
      }
      break
    }

    case 'OPEN_COLORED_DOOR': {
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
      const doorDef = (definition.coloredDoors ?? []).find(d => d.doorId === command.doorId)
      if (!doorDef) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_DOOR',
          errorMessage: `Porta colorida "${command.doorId}" não existe nesta missão.`,
          events: [],
        }
      }
      if (!doorDef.zones.includes(survivor.zoneId)) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente "${survivor.id}" precisa estar adjacente à porta "${doorDef.doorId}".`,
          events: [],
        }
      }
      const isUnlocked =
        doorDef.unlockCondition.kind === 'always_openable' ||
        (state.unlockedDoorIds ?? []).includes(doorDef.doorId)
      if (!isUnlocked) {
        return {
          ok: false,
          state,
          errorCode: 'DOOR_LOCKED',
          errorMessage: `A porta ${doorDef.color} ("${doorDef.doorId}") está trancada até cumprir a condição da Quest.`,
          events: [],
        }
      }

      const opened = new Set(state.openedDoorIds ?? [])
      opened.add(doorDef.doorId)
      nextState = {
        ...state,
        openedDoorIds: [...opened],
      }
      events.push({
        type: 'COLORED_DOOR_OPENED',
        doorId: doorDef.doorId,
        color: doorDef.color,
        survivorId: survivor.id,
      })
      break
    }

    case 'TAKE_VAULT_ARTIFACT': {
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
      const vaultState = state.vaults?.[command.vaultId]
      if (!vaultState) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_VAULT',
          errorMessage: `Vault "${command.vaultId}" não existe nesta missão.`,
          events: [],
        }
      }
      if (survivor.zoneId !== vaultState.zoneId) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente "${survivor.id}" precisa estar dentro do Vault "${vaultState.zoneId}" para coletar artefatos.`,
          events: [],
        }
      }
      if (vaultState.remainingArtifacts.length === 0) {
        return {
          ok: false,
          state,
          errorCode: 'NO_VAULT_ARTIFACTS',
          errorMessage: `Vault "${vaultState.id}" não possui mais artefatos disponíveis.`,
          events: [],
        }
      }

      const artifactIndex =
        command.artifactId !== undefined
          ? vaultState.remainingArtifacts.indexOf(command.artifactId)
          : 0
      if (artifactIndex === -1) {
        return {
          ok: false,
          state,
          errorCode: 'NO_VAULT_ARTIFACTS',
          errorMessage: `Artefato "${command.artifactId}" não está disponível no Vault "${vaultState.id}".`,
          events: [],
        }
      }

      const artifactId = vaultState.remainingArtifacts[artifactIndex]
      const nextRemaining = [
        ...vaultState.remainingArtifacts.slice(0, artifactIndex),
        ...vaultState.remainingArtifacts.slice(artifactIndex + 1),
      ]

      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            vaultArtifactsTaken: [...(survivor.vaultArtifactsTaken ?? []), artifactId],
          },
        },
        vaults: {
          ...(state.vaults ?? {}),
          [vaultState.id]: {
            ...vaultState,
            remainingArtifacts: nextRemaining,
            takenArtifacts: [...vaultState.takenArtifacts, artifactId],
          },
        },
      }
      events.push({
        type: 'VAULT_ARTIFACT_TAKEN',
        vaultId: vaultState.id,
        zoneId: vaultState.zoneId,
        survivorId: survivor.id,
        artifactId,
        actionCost: 1,
        countsAsSearch: false,
      })
      break
    }

    case 'RECORD_ENEMY_KILL': {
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
      const xpGained = command.xpGained ?? (command.enemyType === 'abomination' ? 5 : 1)
      const prevKills = state.killedEnemiesByType ?? {}
      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            xp: (survivor.xp ?? 0) + xpGained,
          },
        },
        killedEnemiesByType: {
          ...prevKills,
          [command.enemyType]: (prevKills[command.enemyType] ?? 0) + 1,
        },
      }
      break
    }

    case 'RECORD_SURVIVOR_XP': {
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
      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            xp: Math.max(0, (survivor.xp ?? 0) + command.xpDelta),
          },
        },
      }
      break
    }

    case 'UPDATE_TEAM_FOOD': {
      nextState = {
        ...state,
        teamFoodCards: { ...command.foodCounts },
      }
      break
    }

    case 'SET_ZONE_ZOMBIE_COUNT': {
      if (!getZone(definition.graph, command.zoneId)) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_ZONE',
          errorMessage: `Zona "${command.zoneId}" não existe.`,
          events: [],
        }
      }
      nextState = {
        ...state,
        zombieCountByZone: {
          ...(state.zombieCountByZone ?? {}),
          [command.zoneId]: Math.max(0, command.count),
        },
      }
      break
    }

    case 'ESCAPE_SURVIVOR': {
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
      if (survivor.escaped) {
        return {
          ok: false,
          state,
          errorCode: 'ALREADY_ESCAPED',
          errorMessage: `Sobrevivente "${survivor.id}" já escapou pela Exit Zone.`,
          events: [],
        }
      }
      const exitZoneId = getExitZoneForMission(definition)
      if (!exitZoneId) {
        return {
          ok: false,
          state,
          errorCode: 'EXIT_NOT_CONFIGURED',
          errorMessage: 'Esta missão não possui zona de saída para fuga.',
          events: [],
        }
      }
      if (survivor.zoneId !== exitZoneId) {
        return {
          ok: false,
          state,
          errorCode: 'NOT_AT_TARGET_ZONE',
          errorMessage: `Sobrevivente "${survivor.id}" precisa estar na Exit Zone ("${exitZoneId}") para escapar.`,
          events: [],
        }
      }
      const zombiesAtExit = state.zombieCountByZone?.[exitZoneId] ?? 0
      if (zombiesAtExit > 0) {
        return {
          ok: false,
          state,
          errorCode: 'ZOMBIES_IN_EXIT_ZONE',
          errorMessage: `Não é possível escapar pela Exit Zone "${exitZoneId}" enquanto houver Zumbis nela.`,
          events: [],
        }
      }

      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            escaped: true,
          },
        },
      }
      events.push({
        type: 'SURVIVOR_ESCAPED',
        survivorId: survivor.id,
        exitZoneId,
      })
      break
    }

    case 'CONSOLIDATE_SPAWN_ZONES': {
      for (const z of command.spawnZones) {
        if (!getZone(definition.graph, z)) {
          return {
            ok: false,
            state,
            errorCode: 'INVALID_ZONE',
            errorMessage: `Zona de spawn "${z}" não existe no grafo.`,
            events: [],
          }
        }
      }
      nextState = {
        ...state,
        activeSpawnZones: [...command.spawnZones],
        activeSpawnTokenCount: command.spawnZones.length,
      }
      break
    }

    case 'TRIGGER_DRAGON_FIRE': {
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
      if (!getZone(definition.graph, command.zoneId)) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_ZONE',
          errorMessage: `Zona "${command.zoneId}" não existe.`,
          events: [],
        }
      }
      const existing = state.dragonFireZones ?? []
      nextState = {
        ...state,
        dragonFireZones: existing.includes(command.zoneId)
          ? existing
          : [...existing, command.zoneId],
      }
      events.push({
        type: 'DRAGON_FIRE_TRIGGERED',
        survivorId: survivor.id,
        zoneId: command.zoneId,
      })
      break
    }

    case 'RECORD_NECROMANCER_ESCAPE': {
      const totalSpawnTokens =
        command.totalSpawnTokensOnBoard ?? state.activeSpawnTokenCount ?? 0
      const spawnLimit =
        state.necromancerEscapeSpawnLimit ??
        definition.necromancerEscapeSpawnLimit ??
        DEFAULT_NECROMANCER_SPAWN_LIMIT
      nextState = {
        ...state,
        activeSpawnTokenCount: totalSpawnTokens,
        necromancerEscaped: true,
      }
      events.push({
        type: 'NECROMANCER_ESCAPED',
        totalSpawnTokensOnBoard: totalSpawnTokens,
        spawnTokenLimit: spawnLimit,
      })
      break
    }

    case 'MARK_SURVIVOR_DEAD': {
      const survivor = state.survivors[command.survivorId]
      if (!survivor) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_SURVIVOR',
          errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
          events: [],
        }
      }
      nextState = {
        ...state,
        survivors: {
          ...state.survivors,
          [survivor.id]: {
            ...survivor,
            alive: false,
          },
        },
      }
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
