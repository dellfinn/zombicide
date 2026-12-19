import {
  compareIds,
  findShortestPath,
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
} from '../navigation/index.ts'
import type { NavigationGraph, ZoneId } from '../navigation/types.ts'
import {
  canZombieTypeSplit,
  doesZombieIgnoreArmor,
  getBlackPlagueZombieDamage,
} from './blackPlagueDefinitions.ts'
import type {
  EnemyDecision,
  EnemyState,
  EscapedNecromancerRecord,
  HordeState,
  NecromancerEscapeReason,
  PhaseSpawnToken,
  SurvivorTarget,
  ZombieAttackRecord,
  ZombieMoveRecord,
  ZombieSplitRecord,
  ZombiesPhaseEvent,
  ZombiesPhaseInput,
  ZombiesPhaseResult,
} from './types.ts'

interface NextStepOption {
  readonly nextZoneId: ZoneId
  readonly goalZoneId: ZoneId
  readonly distance: number
}

function getSpawnTokenLimit(survivorCount: number | undefined): number {
  const count = survivorCount ?? 6
  if (count <= 6) return 6
  return 6 + Math.ceil((count - 6) / 2)
}

function getVisibleLivingSurvivorsInZone(
  survivors: Readonly<Record<string, SurvivorTarget>>,
  zoneId: ZoneId,
): readonly SurvivorTarget[] {
  return Object.values(survivors)
    .filter(s => s.health > 0 && s.invisible !== true && s.zoneId === zoneId)
    .sort((a, b) => compareIds(a.id, b.id))
}

function computeZoneNoise(
  survivors: Readonly<Record<string, SurvivorTarget>>,
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  zoneId: ZoneId,
): number {
  const tokenNoise = noiseByZone?.[zoneId] ?? 0
  let survivorNoise = 0
  for (const s of Object.values(survivors)) {
    if (s.health > 0 && s.invisible !== true && s.zoneId === zoneId) {
      survivorNoise += 1
    }
  }
  return tokenNoise + survivorNoise
}

function findAllShortestNextSteps(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  goalZoneId: ZoneId,
): { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] } | null {
  if (fromZoneId === goalZoneId) return null

  const openNeighbors = [
    ...getAccessibleZones(graph, fromZoneId, {
      includeClosedDoors: false,
    }),
  ].sort(compareIds)

  if (openNeighbors.length === 0) return null

  // 1. Caminho aberto mais curto (portas abertas / ruas)
  const openPath = findShortestPath(graph, fromZoneId, goalZoneId, {
    allowClosedDoors: false,
    allowLockedDoors: false,
  })
  if (openPath.reachable && openPath.distance >= 1) {
    const targetDist = openPath.distance
    const nextZoneIds: ZoneId[] = []
    for (const neighborId of openNeighbors) {
      if (neighborId === goalZoneId && targetDist === 1) {
        nextZoneIds.push(neighborId)
        continue
      }
      const sub = findShortestPath(graph, neighborId, goalZoneId, {
        allowClosedDoors: false,
        allowLockedDoors: false,
      })
      if (sub.reachable && sub.distance + 1 === targetDist) {
        nextZoneIds.push(neighborId)
      }
    }
    if (nextZoneIds.length > 0) {
      return { distance: targetDist, nextZoneIds: [...new Set(nextZoneIds)].sort(compareIds) }
    }
  }

  // 2. Fallback oficial Black Plague (p. 24): sem caminho aberto, considera portas fechadas
  // como abertas (portas trancadas continuam bloqueando), avançando 1 zona se a conexão imediata estiver aberta.
  const throughDoorPath = findShortestPath(graph, fromZoneId, goalZoneId, {
    allowClosedDoors: true,
    allowLockedDoors: false,
  })
  if (throughDoorPath.reachable && throughDoorPath.distance >= 1) {
    const targetDist = throughDoorPath.distance
    const nextZoneIds: ZoneId[] = []
    for (const neighborId of openNeighbors) {
      if (neighborId === goalZoneId && targetDist === 1) {
        nextZoneIds.push(neighborId)
        continue
      }
      const sub = findShortestPath(graph, neighborId, goalZoneId, {
        allowClosedDoors: true,
        allowLockedDoors: false,
      })
      if (sub.reachable && sub.distance + 1 === targetDist) {
        nextZoneIds.push(neighborId)
      }
    }
    if (nextZoneIds.length > 0) {
      return { distance: targetDist, nextZoneIds: [...new Set(nextZoneIds)].sort(compareIds) }
    }
  }

  return null
}

function deduplicateNextSteps(options: readonly NextStepOption[]): readonly NextStepOption[] {
  const byNext = new Map<ZoneId, NextStepOption>()
  for (const opt of options) {
    const existing = byNext.get(opt.nextZoneId)
    if (
      !existing ||
      opt.distance < existing.distance ||
      (opt.distance === existing.distance && compareIds(opt.goalZoneId, existing.goalZoneId) < 0)
    ) {
      byNext.set(opt.nextZoneId, opt)
    }
  }
  return [...byNext.values()].sort((a, b) => compareIds(a.nextZoneId, b.nextZoneId))
}

function selectTiedNextStepsForZombie(
  graph: NavigationGraph,
  survivors: Readonly<Record<string, SurvivorTarget>>,
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  litZones: readonly ZoneId[],
  fromZoneId: ZoneId,
): { readonly hasAnyGoal: boolean; readonly options: readonly NextStepOption[] } {
  // 1. PRIORIDADE MÁXIMA: Sobreviventes visíveis (ignorando invisible: true)
  const visibleZoneIds = new Set<ZoneId>()
  for (const survivor of Object.values(survivors)) {
    if (survivor.health <= 0 || survivor.invisible === true || survivor.zoneId === fromZoneId) {
      continue
    }
    if (hasLineOfSight(graph, fromZoneId, survivor.zoneId)) {
      visibleZoneIds.add(survivor.zoneId)
    }
  }

  if (visibleZoneIds.size > 0) {
    let maxNoise = -1
    const scored: Array<{
      readonly goalZoneId: ZoneId
      readonly noise: number
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] }
    }> = []

    for (const goalZoneId of [...visibleZoneIds].sort(compareIds)) {
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId)
      if (!steps) continue
      const noise = computeZoneNoise(survivors, noiseByZone, goalZoneId)
      scored.push({ goalZoneId, noise, steps })
      if (noise > maxNoise) maxNoise = noise
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = []
      for (const item of scored) {
        if (item.noise !== maxNoise) continue
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance })
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) }
    }
  }

  // 2. SEGUNDA PRIORIDADE: Zona(s) mais barulhenta(s) do tabuleiro
  const noisyZoneSet = new Set<ZoneId>()
  for (const [z, tokens] of Object.entries(noiseByZone ?? {})) {
    if (tokens > 0 && z !== fromZoneId) noisyZoneSet.add(z)
  }
  for (const survivor of Object.values(survivors)) {
    if (survivor.health > 0 && survivor.invisible !== true && survivor.zoneId !== fromZoneId) {
      noisyZoneSet.add(survivor.zoneId)
    }
  }

  if (noisyZoneSet.size > 0) {
    let maxNoise = -1
    const scored: Array<{
      readonly goalZoneId: ZoneId
      readonly noise: number
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] }
    }> = []

    for (const goalZoneId of [...noisyZoneSet].sort(compareIds)) {
      const noise = computeZoneNoise(survivors, noiseByZone, goalZoneId)
      if (noise <= 0) continue
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId)
      if (!steps) continue
      scored.push({ goalZoneId, noise, steps })
      if (noise > maxNoise) maxNoise = noise
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = []
      for (const item of scored) {
        if (item.noise !== maxNoise) continue
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance })
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) }
    }
    return { hasAnyGoal: true, options: [] }
  }

  // 3. Fallback legado Vigília: zonas iluminadas mais próximas
  const litTargets = litZones.filter(z => z !== fromZoneId)
  if (litTargets.length > 0) {
    let minDist = Number.POSITIVE_INFINITY
    const scored: Array<{
      readonly goalZoneId: ZoneId
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] }
    }> = []

    for (const goalZoneId of [...new Set(litTargets)].sort(compareIds)) {
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId)
      if (!steps) continue
      scored.push({ goalZoneId, steps })
      if (steps.distance < minDist) minDist = steps.distance
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = []
      for (const item of scored) {
        if (item.steps.distance !== minDist) continue
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance })
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) }
    }
    return { hasAnyGoal: true, options: [] }
  }

  return { hasAnyGoal: false, options: [] }
}

function selectTiedNextStepsForNecromancer(
  graph: NavigationGraph,
  activeSpawnZoneIds: readonly ZoneId[],
  fromZoneId: ZoneId,
  entrySpawnZoneId: ZoneId | undefined,
): { readonly hasAnyGoal: boolean; readonly options: readonly NextStepOption[] } {
  const escapeTargets = [...new Set(activeSpawnZoneIds)]
    .filter(z => z !== fromZoneId && z !== entrySpawnZoneId)
    .sort(compareIds)

  if (escapeTargets.length === 0) {
    return { hasAnyGoal: false, options: [] }
  }

  let minDist = Number.POSITIVE_INFINITY
  const scored: Array<{
    readonly goalZoneId: ZoneId
    readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] }
  }> = []

  for (const goalZoneId of escapeTargets) {
    const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId)
    if (!steps) continue
    scored.push({ goalZoneId, steps })
    if (steps.distance < minDist) minDist = steps.distance
  }

  if (scored.length === 0) {
    return { hasAnyGoal: true, options: [] }
  }

  const options: NextStepOption[] = []
  for (const item of scored) {
    if (item.steps.distance !== minDist) continue
    for (const nextZoneId of item.steps.nextZoneIds) {
      options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance })
    }
  }

  return { hasAnyGoal: true, options: deduplicateNextSteps(options) }
}

function pickWoundTarget(
  zoneId: ZoneId,
  attackIndexInZone: number,
  initialVisibleSurvivorsInZone: readonly SurvivorTarget[],
  currentSurvivors: Readonly<Record<string, SurvivorTarget>>,
  woundAllocation: Readonly<Record<ZoneId, readonly string[]>> | undefined,
): SurvivorTarget | null {
  if (initialVisibleSurvivorsInZone.length === 0) return null
  const validIdSet = new Set(initialVisibleSurvivorsInZone.map(s => s.id))

  const playerOrder = woundAllocation?.[zoneId]
  if (playerOrder && playerOrder.length > 0) {
    const requestedId = playerOrder[Math.min(attackIndexInZone, playerOrder.length - 1)]
    if (requestedId && validIdSet.has(requestedId) && currentSurvivors[requestedId]) {
      return currentSurvivors[requestedId]
    }
    for (const candidateId of playerOrder) {
      if (validIdSet.has(candidateId) && currentSurvivors[candidateId]) {
        return currentSurvivors[candidateId]
      }
    }
  }

  // Fallback determinístico: menor ID ainda vivo na zona; se todos já caíram neste ataque (Feeding Frenzy), menor ID inicial
  const stillAlive = initialVisibleSurvivorsInZone
    .map(s => currentSurvivors[s.id])
    .filter((s): s is SurvivorTarget => Boolean(s && s.health > 0))
  if (stillAlive.length > 0) {
    return stillAlive[0]
  }
  return currentSurvivors[initialVisibleSurvivorsInZone[0].id] ?? initialVisibleSurvivorsInZone[0]
}

/**
 * Resolve a Fase dos Zumbis completa de Zombicide: Black Plague em ordem estrita global:
 * 1. Step 1 — Ataques Globais (com alocação de ferimentos escolhida pelo jogador; Abominação = 1 dano ignorando armadura).
 * 2. Step 2 — Movimentos Globais (com Zombie Splitting em empates de caminho/ruído, consumo de reserva, fuga de Necromantes).
 * 3. Step 3 — 2ª Ação Global dos Corredores (Runners presentes no início da fase: atacam primeiro, depois movem com Splitting).
 * 4. Step 4 — Necromancer Cabals Dark Ritual (Necromantes a alcance 0–1 no fim da Fase dos Zumbis fogem e convertem tokens).
 */
export function resolveZombiesPhase(input: ZombiesPhaseInput): ZombiesPhaseResult {
  const enemies: Record<string, EnemyState> = structuredClone(input.enemies)
  const survivors: Record<string, SurvivorTarget> = structuredClone(input.survivors)
  let litZones: ZoneId[] = [...(input.litZones ?? [])]

  const hasFiniteReserve = input.reserveByType !== undefined
  const reserveByType: Record<string, number> = { ...(input.reserveByType ?? {}) }
  const nextSequenceByType: Record<string, number> = { ...(input.nextSequenceByType ?? {}) }
  let spawnTokens: PhaseSpawnToken[] = (input.spawnTokens ?? []).map(t => ({ ...t }))

  const signalSplitExtraActivation = input.signalExtraActivationOnSplitExhaustion !== false
  const spawnTokenLimit = getSpawnTokenLimit(input.survivorCount)

  const activatedEnemyIds = Object.values(enemies)
    .filter(e => e.health > 0 && (!input.filterTypeId || e.typeId === input.filterTypeId))
    .map(e => e.id)
    .sort(compareIds)

  const attacks: ZombieAttackRecord[] = []
  const moves: ZombieMoveRecord[] = []
  const splits: ZombieSplitRecord[] = []
  const escapedNecromancers: EscapedNecromancerRecord[] = []
  const extraActivationTypes: string[] = []
  const decisions: EnemyDecision[] = []
  const events: ZombiesPhaseEvent[] = []
  let defeatTriggered = false

  const activeSpawnZoneIds = (): readonly ZoneId[] => {
    if (spawnTokens.length > 0) {
      return [...new Set(spawnTokens.filter(t => t.active !== false).map(t => t.zoneId))].sort(compareIds)
    }
    return [...new Set(input.spawnZones ?? [])].sort(compareIds)
  }

  const recordExtraActivation = (typeId: string) => {
    if (!extraActivationTypes.includes(typeId)) {
      extraActivationTypes.push(typeId)
    }
    events.push({
      type: 'EXTRA_ACTIVATION_TRIGGERED',
      typeId,
      reason: 'SPLIT_RESERVE_EXHAUSTED',
    })
  }

  const triggerNecromancerEscape = (
    necro: EnemyState,
    escapeZoneId: ZoneId,
    reason: NecromancerEscapeReason,
  ): string | undefined => {
    delete enemies[necro.id]
    if (hasFiniteReserve && typeof reserveByType['necromancer'] === 'number') {
      reserveByType['necromancer'] += 1
    }

    let convertedTokenId: string | undefined
    spawnTokens = spawnTokens.map(token => {
      const matches =
        token.kind === 'necromancer' &&
        ((necro.necromancerSpawnTokenId && token.id === necro.necromancerSpawnTokenId) ||
          token.ownerNecromancerId === necro.id)
      if (!matches) return token
      convertedTokenId = token.id
      return {
        ...token,
        kind: 'standard',
        color: 'red',
        ownerNecromancerId: undefined,
      }
    })

    escapedNecromancers.push({
      enemyId: necro.id,
      escapeZoneId,
      ...(necro.entrySpawnZoneId !== undefined ? { entrySpawnZoneId: necro.entrySpawnZoneId } : {}),
      ...(convertedTokenId !== undefined ? { convertedTokenId } : {}),
      reason,
    })

    events.push({
      type: 'NECROMANCER_ESCAPED',
      enemyId: necro.id,
      escapeZoneId,
      ...(convertedTokenId !== undefined ? { convertedTokenId } : {}),
      reason,
    })

    const totalTokens = spawnTokens.length > 0 ? spawnTokens.length : (input.spawnZones?.length ?? 0)
    if (totalTokens >= spawnTokenLimit && !defeatTriggered) {
      defeatTriggered = true
      events.push({
        type: 'DEFEAT_TRIGGERED',
        reason: 'NECROMANCER_SPAWN_LIMIT_REACHED',
        totalSpawnTokens: totalTokens,
        spawnTokenLimit,
      })
    }

    return convertedTokenId
  }

  const resolveGlobalAttackPass = (
    candidateIds: readonly string[],
    stepLabel: 'attack' | 'runner_second_action',
    stepNumber: number,
  ): Set<string> => {
    const attackedIds = new Set<string>()
    // Agrupa por zona em ordem determinística para aplicar Feeding Frenzy e woundAllocation corretamente
    const enemiesByZone = new Map<ZoneId, EnemyState[]>()
    for (const id of candidateIds) {
      const e = enemies[id]
      if (!e || e.health <= 0) continue
      const list = enemiesByZone.get(e.zoneId) ?? []
      list.push(e)
      enemiesByZone.set(e.zoneId, list)
    }

    const sortedZones = [...enemiesByZone.keys()].sort(compareIds)
    for (const zoneId of sortedZones) {
      const initialVisible = getVisibleLivingSurvivorsInZone(survivors, zoneId)
      if (initialVisible.length === 0) continue

      const zoneEnemies = (enemiesByZone.get(zoneId) ?? []).sort((a, b) => compareIds(a.id, b.id))
      for (let i = 0; i < zoneEnemies.length; i++) {
        const enemy = zoneEnemies[i]
        const target = pickWoundTarget(zoneId, i, initialVisible, survivors, input.woundAllocation)
        if (!target) continue

        const def = input.definitions[enemy.typeId]
        const damage = getBlackPlagueZombieDamage(enemy.typeId, def)
        const ignoresArmor = doesZombieIgnoreArmor(enemy.typeId, def)

        survivors[target.id] = {
          ...survivors[target.id],
          health: Math.max(0, survivors[target.id].health - damage),
        }

        attackedIds.add(enemy.id)
        attacks.push({
          enemyId: enemy.id,
          enemyTypeId: enemy.typeId,
          targetSurvivorId: target.id,
          zoneId,
          damage,
          ignoresArmor,
          step: stepLabel,
        })
        decisions.push({
          enemyId: enemy.id,
          step: stepNumber,
          action: {
            kind: 'attack_survivor',
            enemyId: enemy.id,
            targetSurvivorId: target.id,
            zoneId,
            damage,
            ignoresArmor,
          },
        })
        events.push({
          type: 'ZOMBIE_ATTACK',
          step: stepLabel,
          enemyId: enemy.id,
          enemyTypeId: enemy.typeId,
          targetSurvivorId: target.id,
          zoneId,
          damage,
          ignoresArmor,
        })
      }
    }

    return attackedIds
  }

  const resolveGlobalMovePass = (
    candidateIds: readonly string[],
    stepLabel: 'move' | 'runner_second_action',
    stepNumber: number,
  ): void => {
    // 1. Primeiro, verifica fugas imediatas de Necromantes (se já está numa Spawn Zone de fuga ou se todas as Spawn Zones estão na mesma zona)
    const remainingIds: string[] = []
    const currentSpawnZones = activeSpawnZoneIds()

    for (const id of candidateIds) {
      const enemy = enemies[id]
      if (!enemy || enemy.health <= 0) continue

      if (enemy.typeId === 'necromancer' && currentSpawnZones.length > 0) {
        const allInSameZone = currentSpawnZones.length === 1 && currentSpawnZones[0] === enemy.zoneId
        if (allInSameZone) {
          triggerNecromancerEscape(enemy, enemy.zoneId, 'all_spawns_same_zone')
          continue
        }
        const alreadyOnEscapeZone =
          enemy.entrySpawnZoneId !== undefined &&
          enemy.zoneId !== enemy.entrySpawnZoneId &&
          currentSpawnZones.includes(enemy.zoneId)
        if (alreadyOnEscapeZone) {
          triggerNecromancerEscape(enemy, enemy.zoneId, 'escape_spawn_zone')
          continue
        }
      }

      remainingIds.push(id)
    }

    // 2. Agrupa por (zoneId, typeId) para resolver Splitting de grupos homogêneos (p. 24)
    const groups = new Map<string, { readonly zoneId: ZoneId; readonly typeId: string; readonly members: EnemyState[] }>()
    for (const id of remainingIds) {
      const enemy = enemies[id]
      if (!enemy || enemy.health <= 0) continue
      const key = `${enemy.zoneId}::${enemy.typeId}`
      const group = groups.get(key) ?? { zoneId: enemy.zoneId, typeId: enemy.typeId, members: [] }
      group.members.push(enemy)
      groups.set(key, group)
    }

    const sortedGroups = [...groups.values()].sort((a, b) => {
      const zCmp = compareIds(a.zoneId, b.zoneId)
      return zCmp !== 0 ? zCmp : compareIds(a.typeId, b.typeId)
    })

    for (const group of sortedGroups) {
      const { zoneId, typeId, members } = group
      members.sort((a, b) => compareIds(a.id, b.id))

      // Modo legado Vigília: se estiver numa zona iluminada sem sobreviventes, apaga a luz
      if (typeId !== 'necromancer' && litZones.includes(zoneId)) {
        litZones = litZones.filter(z => z !== zoneId)
        for (const enemy of members) {
          decisions.push({
            enemyId: enemy.id,
            step: stepNumber,
            action: { kind: 'extinguish_light', enemyId: enemy.id, zoneId },
          })
          events.push({
            type: 'LIGHT_EXTINGUISHED',
            step: stepLabel,
            enemyId: enemy.id,
            zoneId,
          })
        }
        continue
      }

      const def = input.definitions[typeId]
      const canSplit = canZombieTypeSplit(typeId, def)

      // Necromantes têm entrySpawnZoneId individual, então resolvemos cada um individualmente (nunca dividem)
      if (typeId === 'necromancer') {
        const spawnZoneList = activeSpawnZoneIds()
        for (const necro of members) {
          const { hasAnyGoal, options } = selectTiedNextStepsForNecromancer(
            input.graph,
            spawnZoneList,
            necro.zoneId,
            necro.entrySpawnZoneId,
          )
          if (options.length === 0) {
            const reason = hasAnyGoal ? 'NO_OPEN_PATH' : 'NO_TARGETS'
            decisions.push({
              enemyId: necro.id,
              step: stepNumber,
              action: { kind: 'stay', enemyId: necro.id, zoneId: necro.zoneId, reason },
            })
            events.push({
              type: 'ZOMBIE_STAY',
              step: stepLabel,
              enemyId: necro.id,
              zoneId: necro.zoneId,
              reason,
            })
            continue
          }

          const preferredZone =
            input.tieBreakDirection?.[necro.id] ?? input.tieBreakDirection?.[necro.zoneId]
          const chosen =
            (preferredZone ? options.find(o => o.nextZoneId === preferredZone) : undefined) ??
            options[0]

          enemies[necro.id] = { ...necro, zoneId: chosen.nextZoneId }
          moves.push({
            enemyId: necro.id,
            enemyTypeId: necro.typeId,
            fromZoneId: necro.zoneId,
            toZoneId: chosen.nextZoneId,
            goalZoneId: chosen.goalZoneId,
            step: stepLabel,
          })
          decisions.push({
            enemyId: necro.id,
            step: stepNumber,
            action: {
              kind: 'move',
              enemyId: necro.id,
              fromZoneId: necro.zoneId,
              toZoneId: chosen.nextZoneId,
              goalZoneId: chosen.goalZoneId,
            },
          })
          events.push({
            type: 'ZOMBIE_MOVE',
            step: stepLabel,
            enemyId: necro.id,
            enemyTypeId: necro.typeId,
            fromZoneId: necro.zoneId,
            toZoneId: chosen.nextZoneId,
            goalZoneId: chosen.goalZoneId,
          })

          // Ao entrar em Spawn Zone diferente da sua entrada, foge imediatamente!
          if (
            spawnZoneList.includes(chosen.nextZoneId) &&
            chosen.nextZoneId !== necro.entrySpawnZoneId
          ) {
            triggerNecromancerEscape(enemies[necro.id], chosen.nextZoneId, 'escape_spawn_zone')
          }
        }
        continue
      }

      // Zumbis padrão (Walker, Fatty, Runner, Abomination)
      const { hasAnyGoal, options } = selectTiedNextStepsForZombie(
        input.graph,
        survivors,
        input.noiseByZone,
        litZones,
        zoneId,
      )

      if (options.length === 0) {
        const reason = hasAnyGoal ? 'NO_OPEN_PATH' : 'NO_TARGETS'
        for (const enemy of members) {
          decisions.push({
            enemyId: enemy.id,
            step: stepNumber,
            action: { kind: 'stay', enemyId: enemy.id, zoneId, reason },
          })
          events.push({
            type: 'ZOMBIE_STAY',
            step: stepLabel,
            enemyId: enemy.id,
            zoneId,
            reason,
          })
        }
        continue
      }

      // Caminho único OU inimigo que não divide (Abominação)
      if (options.length === 1 || !canSplit) {
        for (const enemy of members) {
          const preferredZone =
            input.tieBreakDirection?.[enemy.id] ?? input.tieBreakDirection?.[zoneId]
          const chosen =
            (preferredZone ? options.find(o => o.nextZoneId === preferredZone) : undefined) ??
            options[0]

          enemies[enemy.id] = { ...enemy, zoneId: chosen.nextZoneId }
          moves.push({
            enemyId: enemy.id,
            enemyTypeId: enemy.typeId,
            fromZoneId: zoneId,
            toZoneId: chosen.nextZoneId,
            goalZoneId: chosen.goalZoneId,
            step: stepLabel,
          })
          decisions.push({
            enemyId: enemy.id,
            step: stepNumber,
            action: {
              kind: 'move',
              enemyId: enemy.id,
              fromZoneId: zoneId,
              toZoneId: chosen.nextZoneId,
              goalZoneId: chosen.goalZoneId,
            },
          })
          events.push({
            type: 'ZOMBIE_MOVE',
            step: stepLabel,
            enemyId: enemy.id,
            enemyTypeId: enemy.typeId,
            fromZoneId: zoneId,
            toZoneId: chosen.nextZoneId,
            goalZoneId: chosen.goalZoneId,
          })
        }
        continue
      }

      // ZOMBIE SPLITTING (K >= 2 caminhos/alvos empatados, p. 24–25)
      const k = options.length
      const n = members.length
      const perPath = Math.ceil(n / k)
      const neededFromReserve = perPath * k - n

      let canAdd = neededFromReserve
      let shortage = 0
      if (hasFiniteReserve && neededFromReserve > 0) {
        const available = Math.max(0, reserveByType[typeId] ?? 0)
        canAdd = Math.min(neededFromReserve, available)
        shortage = neededFromReserve - canAdd
        reserveByType[typeId] = available - canAdd
      }

      // Ordena opções priorizando tieBreakDirection (se fornecido para splits desiguais)
      const preferredFirst = input.tieBreakDirection?.[zoneId]
      const orderedOptions = preferredFirst
        ? [
            ...options.filter(o => o.nextZoneId === preferredFirst),
            ...options.filter(o => o.nextZoneId !== preferredFirst),
          ]
        : options

      // Cria miniaturas adicionais da reserva para igualar os grupos (sem ativação extra no turno)
      const addedEnemies: EnemyState[] = []
      let seq = nextSequenceByType[typeId] ?? Object.values(enemies).filter(e => e.typeId === typeId).length + 1
      const maxHealth = def?.maxHealth ?? 1
      for (let i = 0; i < canAdd; i++) {
        let newId = `${typeId}#split-${seq}`
        while (enemies[newId]) {
          seq += 1
          newId = `${typeId}#split-${seq}`
        }
        seq += 1
        const added: EnemyState = {
          id: newId,
          typeId,
          zoneId,
          health: maxHealth,
          newlyAddedBySplit: true,
        }
        enemies[newId] = added
        addedEnemies.push(added)
      }
      nextSequenceByType[typeId] = seq

      // Distribui igualmente (round-robin) entre os K caminhos
      const allGroupMembers = [...members, ...addedEnemies]
      for (let i = 0; i < allGroupMembers.length; i++) {
        const enemy = allGroupMembers[i]
        const targetOpt = orderedOptions[i % k]
        enemies[enemy.id] = {
          ...enemy,
          zoneId: targetOpt.nextZoneId,
        }
        moves.push({
          enemyId: enemy.id,
          enemyTypeId: enemy.typeId,
          fromZoneId: zoneId,
          toZoneId: targetOpt.nextZoneId,
          goalZoneId: targetOpt.goalZoneId,
          step: stepLabel,
        })
        if (!enemy.newlyAddedBySplit) {
          decisions.push({
            enemyId: enemy.id,
            step: stepNumber,
            action: {
              kind: 'move',
              enemyId: enemy.id,
              fromZoneId: zoneId,
              toZoneId: targetOpt.nextZoneId,
              goalZoneId: targetOpt.goalZoneId,
            },
          })
        }
        events.push({
          type: 'ZOMBIE_MOVE',
          step: stepLabel,
          enemyId: enemy.id,
          enemyTypeId: enemy.typeId,
          fromZoneId: zoneId,
          toZoneId: targetOpt.nextZoneId,
          goalZoneId: targetOpt.goalZoneId,
        })
      }

      const splitExtraTriggered = shortage > 0 && signalSplitExtraActivation
      splits.push({
        fromZoneId: zoneId,
        typeId,
        originalEnemyIds: members.map(m => m.id),
        addedEnemyIds: addedEnemies.map(a => a.id),
        targetZones: orderedOptions.map(o => o.nextZoneId),
        shortage,
        extraActivationTriggered: splitExtraTriggered,
        step: stepLabel,
      })
      events.push({
        type: 'ZOMBIE_SPLIT',
        step: stepLabel,
        fromZoneId: zoneId,
        typeId,
        originalEnemyIds: members.map(m => m.id),
        addedEnemyIds: addedEnemies.map(a => a.id),
        targetZones: orderedOptions.map(o => o.nextZoneId),
        shortage,
      })

      if (splitExtraTriggered) {
        recordExtraActivation(typeId)
      }
    }
  }

  // =========================================================================
  // STEP 1 — ATAQUES GLOBAIS
  // =========================================================================
  const attackedInStep1 = resolveGlobalAttackPass(activatedEnemyIds, 'attack', 1)

  // =========================================================================
  // STEP 2 — MOVIMENTOS GLOBAIS (apenas zumbis que NÃO atacaram no Step 1)
  // =========================================================================
  const moversInStep2 = activatedEnemyIds.filter(id => !attackedInStep1.has(id))
  resolveGlobalMovePass(moversInStep2, 'move', 1)

  // =========================================================================
  // STEP 3 — 2ª AÇÃO GLOBAL DOS RUNNERS (apenas Runners presentes no início)
  // =========================================================================
  const eligibleRunners = activatedEnemyIds.filter(id => {
    const e = enemies[id]
    if (!e || e.health <= 0 || e.newlyAddedBySplit) return false
    const def = input.definitions[e.typeId]
    const actions = def?.actionsPerActivation ?? (e.typeId === 'runner' ? 2 : 1)
    return actions >= 2
  })

  if (eligibleRunners.length > 0) {
    const runnersAttackedStep3 = resolveGlobalAttackPass(eligibleRunners, 'runner_second_action', 2)
    const runnersMoveStep3 = eligibleRunners.filter(id => !runnersAttackedStep3.has(id))
    resolveGlobalMovePass(runnersMoveStep3, 'runner_second_action', 2)
  }

  // =========================================================================
  // STEP 4 — NECROMANCER CABALS DARK RITUAL (Range 0–1 no fim da Fase dos Zumbis)
  // =========================================================================
  if (!input.skipCabals) {
    const livingNecros = Object.values(enemies)
      .filter(e => e.health > 0 && e.typeId === 'necromancer')
      .sort((a, b) => compareIds(a.id, b.id))

    if (livingNecros.length >= 2) {
      const cabalParticipants = new Set<string>()
      for (let i = 0; i < livingNecros.length; i++) {
        for (let j = i + 1; j < livingNecros.length; j++) {
          const a = livingNecros[i]
          const b = livingNecros[j]
          const dist =
            a.zoneId === b.zoneId
              ? 0
              : getDistance(input.graph, a.zoneId, b.zoneId)
          if (dist !== null && dist <= 1) {
            cabalParticipants.add(a.id)
            cabalParticipants.add(b.id)
          }
        }
      }

      if (cabalParticipants.size >= 2) {
        const participantIds = [...cabalParticipants].sort(compareIds)
        const convertedTokenIds: string[] = []
        for (const necroId of participantIds) {
          const necro = enemies[necroId]
          if (!necro) continue
          const converted = triggerNecromancerEscape(necro, necro.zoneId, 'cabal_dark_ritual')
          if (converted) convertedTokenIds.push(converted)
        }
        events.push({
          type: 'CABAL_DARK_RITUAL',
          necromancerIds: participantIds,
          convertedTokenIds,
        })
      }
    }
  }

  const nextState: HordeState = {
    graph: input.graph,
    definitions: input.definitions,
    enemies,
    survivors,
    litZones,
    ...(input.noiseByZone !== undefined ? { noiseByZone: input.noiseByZone } : {}),
    ...(input.spawnZones !== undefined ? { spawnZones: input.spawnZones } : {}),
  }

  return {
    state: nextState,
    reserveByType,
    nextSequenceByType,
    spawnTokens,
    activatedEnemyIds,
    attacks,
    moves,
    splits,
    escapedNecromancers,
    extraActivationTypes,
    defeatTriggered,
    decisions,
    events,
  }
}
