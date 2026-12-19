import { compareIds, findShortestPath, hasLineOfSight } from '../navigation/index.ts'
import type { ZoneId } from '../navigation/types.ts'
import type {
  EnemyAction,
  EnemyDecision,
  EnemyState,
  HordeActivationResult,
  HordeState,
  SurvivorTarget,
} from './types.ts'

interface CandidatePath {
  readonly goalZoneId: ZoneId
  readonly nextZoneId: ZoneId
  readonly distance: number
}

function selectGoalPath(
  state: HordeState,
  fromZoneId: ZoneId,
): CandidatePath | null {
  const goalZoneSet = new Set<ZoneId>()
  for (const z of state.litZones) {
    if (z !== fromZoneId) goalZoneSet.add(z)
  }
  for (const survivor of Object.values(state.survivors)) {
    if (survivor.health > 0 && survivor.zoneId !== fromZoneId) {
      goalZoneSet.add(survivor.zoneId)
    }
  }

  // C09 solo: uma ficha por sobrevivente, somada às fichas geradas pelas ações.
  if (state.noiseByZone) {
    const volume = { ...state.noiseByZone }
    const visible = new Set<ZoneId>()
    for (const survivor of Object.values(state.survivors)) {
      if (survivor.health <= 0) continue
      const id = survivor.zoneId
      volume[id] = (volume[id] ?? 0) + 1
      if (hasLineOfSight(state.graph, fromZoneId, id, {
        requireStraightDirection: true,
        maxRange: state.graph.zones[fromZoneId].category === 'building' ? 1 : undefined,
      })) visible.add(id)
    }
    const targets = visible.size ? [...visible] : Object.keys(volume)
    if (targets.length) {
      const loudest = Math.max(...targets.map(id => volume[id]))
      goalZoneSet.clear()
      for (const id of targets) {
        if (volume[id] === loudest && id !== fromZoneId) goalZoneSet.add(id)
      }
    }
  }

  const candidateZones = [...goalZoneSet].sort(compareIds)
  let best: CandidatePath | null = null

  for (const goalZoneId of candidateZones) {
    const pathResult = findShortestPath(state.graph, fromZoneId, goalZoneId, {
      allowClosedDoors: false,
      allowLockedDoors: false,
    })
    if (!pathResult.reachable || pathResult.path.length < 2) {
      continue
    }
    const candidate: CandidatePath = {
      goalZoneId,
      nextZoneId: pathResult.path[1],
      distance: pathResult.distance,
    }
    if (
      best === null ||
      candidate.distance < best.distance ||
      (candidate.distance === best.distance &&
        compareIds(candidate.goalZoneId, best.goalZoneId) < 0) ||
      (candidate.distance === best.distance &&
        candidate.goalZoneId === best.goalZoneId &&
        compareIds(candidate.nextZoneId, best.nextZoneId) < 0)
    ) {
      best = candidate
    }
  }

  return best
}

function decideSingleStep(
  state: HordeState,
  enemy: EnemyState,
  damage: number,
): EnemyAction {
  // 1. Se houver sobrevivente vivo na mesma zona, ataca (menor ID em caso de empate)
  const localSurvivors = Object.values(state.survivors)
    .filter(s => s.health > 0 && s.zoneId === enemy.zoneId)
    .sort((a, b) => compareIds(a.id, b.id))

  if (localSurvivors.length > 0) {
    return {
      kind: 'attack_survivor',
      enemyId: enemy.id,
      targetSurvivorId: localSurvivors[0].id,
      zoneId: enemy.zoneId,
      damage,
    }
  }

  // 2. Se estiver em uma zona com luz acesa, ataca/apaga a luz
  if (state.litZones.includes(enemy.zoneId)) {
    return {
      kind: 'extinguish_light',
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
    }
  }

  // 3. Caso contrário, busca o caminho aberto mais curto até uma luz acesa ou sobrevivente
  const hasAnyGoal =
    state.litZones.length > 0 || Object.keys(state.noiseByZone ?? {}).length > 0 ||
    Object.values(state.survivors).some(s => s.health > 0)
  if (!hasAnyGoal) {
    return {
      kind: 'stay',
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      reason: 'NO_TARGETS',
    }
  }

  const bestPath = selectGoalPath(state, enemy.zoneId)
  if (!bestPath) {
    return {
      kind: 'stay',
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      reason: 'NO_OPEN_PATH',
    }
  }

  return {
    kind: 'move',
    enemyId: enemy.id,
    fromZoneId: enemy.zoneId,
    toZoneId: bestPath.nextZoneId,
    goalZoneId: bestPath.goalZoneId,
  }
}

/**
 * Ativa cada inimigo já presente no início da fase exatamente uma vez (em ordem determinística por ID).
 * Respeita `actionsPerActivation`, escolhe menor caminho aberto até luzes/sobreviventes com desempate pelo menor ID
 * e mantém o inimigo parado quando não existe caminho aberto.
 */
export function activateHorde(initialState: HordeState): HordeActivationResult {
  const initialEnemyIds = Object.values(initialState.enemies)
    .filter(e => e.health > 0)
    .map(e => e.id)
    .sort(compareIds)

  const enemies: Record<string, EnemyState> = structuredClone(initialState.enemies)
  const survivors: Record<string, SurvivorTarget> = structuredClone(initialState.survivors)
  let litZones: ZoneId[] = [...initialState.litZones]

  const decisions: EnemyDecision[] = []

  for (const enemyId of initialEnemyIds) {
    const current = enemies[enemyId]
    if (!current || current.health <= 0) continue

    const def = initialState.definitions[current.typeId]
    const steps = Math.max(1, def?.actionsPerActivation ?? 1)
    const damage = Math.max(1, def?.damage ?? 1)

    for (let step = 1; step <= steps; step++) {
      const workingState: HordeState = {
        ...initialState,
        enemies,
        survivors,
        litZones,
      }

      const activeEnemy = enemies[enemyId]
      const action = decideSingleStep(workingState, activeEnemy, damage)
      decisions.push({ enemyId, step, action })

      if (action.kind === 'move') {
        enemies[enemyId] = {
          ...activeEnemy,
          zoneId: action.toZoneId,
        }
      } else if (action.kind === 'attack_survivor') {
        const target = survivors[action.targetSurvivorId]
        if (target) {
          survivors[target.id] = {
            ...target,
            health: Math.max(0, target.health - action.damage),
          }
        }
      } else if (action.kind === 'extinguish_light') {
        litZones = litZones.filter(z => z !== action.zoneId)
      }
    }
  }

  return {
    state: {
      ...initialState,
      enemies,
      survivors,
      litZones,
    },
    activatedEnemyIds: initialEnemyIds,
    decisions,
  }
}
