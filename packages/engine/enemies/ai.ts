/* oxlint-disable max-lines, max-lines-per-function -- IA de horda legada e Black Plague (LoS, ruído e fuga de Necromante) */
import { compareIds, findShortestPath, hasLineOfSight } from "../navigation/index.ts";
import { sortCopy } from "./internal/pathfinding.ts";
import type { ZoneId } from "../navigation/types.ts";
import type {
  EnemyAction,
  EnemyDecision,
  EnemyState,
  HordeActivationResult,
  HordeState,
  SurvivorTarget,
} from "./types.ts";

interface CandidatePath {
  readonly goalZoneId: ZoneId;
  readonly nextZoneId: ZoneId;
  readonly distance: number;
  readonly noise: number;
}

function computeZoneNoise(state: HordeState, zoneId: ZoneId): number {
  const tokenNoise = state.noiseByZone?.[zoneId] ?? 0;
  let survivorNoise = 0;
  for (const s of Object.values(state.survivors)) {
    if (s.health > 0 && s.zoneId === zoneId) {
      survivorNoise += 1;
    }
  }
  return tokenNoise + survivorNoise;
}

function findNextStepToGoal(
  state: HordeState,
  fromZoneId: ZoneId,
  goalZoneId: ZoneId,
): { readonly nextZoneId: ZoneId; readonly distance: number } | null {
  // 1. Caminho aberto mais curto (portas abertas / ruas)
  const openPath = findShortestPath(state.graph, fromZoneId, goalZoneId, {
    allowClosedDoors: false,
    allowLockedDoors: false,
  });
  if (openPath.reachable && openPath.path.length >= 2) {
    return {
      nextZoneId: openPath.path[1],
      distance: openPath.distance,
    };
  }

  // 2. Fallback oficial Black Plague: se não houver rota totalmente aberta até o alvo,
  // calcula o menor caminho atravessando portas fechadas e avança 1 zona se a conexão imediata estiver aberta.
  const throughDoorPath = findShortestPath(state.graph, fromZoneId, goalZoneId, {
    allowClosedDoors: true,
    allowLockedDoors: false,
  });
  if (throughDoorPath.reachable && throughDoorPath.path.length >= 2) {
    const firstStep = throughDoorPath.path[1];
    const immediateOpen = findShortestPath(state.graph, fromZoneId, firstStep, {
      allowClosedDoors: false,
      allowLockedDoors: false,
    });
    if (immediateOpen.reachable && immediateOpen.path.length === 2) {
      return {
        nextZoneId: firstStep,
        distance: throughDoorPath.distance,
      };
    }
  }

  return null;
}

function pickBestCandidate(candidates: readonly CandidatePath[]): CandidatePath | null {
  let best: CandidatePath | null = null;
  for (const candidate of candidates) {
    if (
      best === null ||
      candidate.noise > best.noise ||
      (candidate.noise === best.noise && candidate.distance < best.distance) ||
      (candidate.noise === best.noise &&
        candidate.distance === best.distance &&
        compareIds(candidate.goalZoneId, best.goalZoneId) < 0) ||
      (candidate.noise === best.noise &&
        candidate.distance === best.distance &&
        candidate.goalZoneId === best.goalZoneId &&
        compareIds(candidate.nextZoneId, best.nextZoneId) < 0)
    ) {
      best = candidate;
    }
  }
  return best;
}

function selectGoalPathLegacy(state: HordeState, fromZoneId: ZoneId): CandidatePath | null {
  const goalZoneSet = new Set<ZoneId>();
  for (const z of state.litZones) {
    if (z !== fromZoneId) goalZoneSet.add(z);
  }
  for (const survivor of Object.values(state.survivors)) {
    if (survivor.health > 0 && survivor.zoneId !== fromZoneId) {
      goalZoneSet.add(survivor.zoneId);
    }
  }

  const candidateZones = sortCopy([...goalZoneSet], compareIds);
  let best: CandidatePath | null = null;

  for (const goalZoneId of candidateZones) {
    const pathResult = findShortestPath(state.graph, fromZoneId, goalZoneId, {
      allowClosedDoors: false,
      allowLockedDoors: false,
    });
    if (!pathResult.reachable || pathResult.path.length < 2) {
      continue;
    }
    const candidate: CandidatePath = {
      goalZoneId,
      nextZoneId: pathResult.path[1],
      distance: pathResult.distance,
      noise: 0,
    };
    if (
      best === null ||
      candidate.distance < best.distance ||
      (candidate.distance === best.distance &&
        compareIds(candidate.goalZoneId, best.goalZoneId) < 0) ||
      (candidate.distance === best.distance &&
        candidate.goalZoneId === best.goalZoneId &&
        compareIds(candidate.nextZoneId, best.nextZoneId) < 0)
    ) {
      best = candidate;
    }
  }

  return best;
}

function selectNecromancerGoalPath(state: HordeState, fromZoneId: ZoneId): CandidatePath | null {
  const spawnZones = state.spawnZones ?? [];
  const candidates: CandidatePath[] = [];
  for (const zoneId of sortCopy(spawnZones, compareIds)) {
    if (zoneId === fromZoneId) continue;
    const step = findNextStepToGoal(state, fromZoneId, zoneId);
    if (!step) continue;
    candidates.push({
      goalZoneId: zoneId,
      nextZoneId: step.nextZoneId,
      distance: step.distance,
      noise: 0,
    });
  }
  return pickBestCandidate(candidates);
}

function selectGoalPathBlackPlague(state: HordeState, fromZoneId: ZoneId): CandidatePath | null {
  // 1. PRIORIDADE MÁXIMA: Sobreviventes em Linha de Visão (maior barulho, depois menor distância)
  const visibleSurvivorZones = new Set<ZoneId>();
  for (const survivor of Object.values(state.survivors)) {
    if (survivor.health <= 0 || survivor.zoneId === fromZoneId) continue;
    if (hasLineOfSight(state.graph, fromZoneId, survivor.zoneId)) {
      visibleSurvivorZones.add(survivor.zoneId);
    }
  }

  if (visibleSurvivorZones.size > 0) {
    const visibleCandidates: CandidatePath[] = [];
    for (const goalZoneId of sortCopy([...visibleSurvivorZones], compareIds)) {
      const step = findNextStepToGoal(state, fromZoneId, goalZoneId);
      if (!step) continue;
      visibleCandidates.push({
        goalZoneId,
        nextZoneId: step.nextZoneId,
        distance: step.distance,
        noise: computeZoneNoise(state, goalZoneId),
      });
    }
    const bestVisible = pickBestCandidate(visibleCandidates);
    if (bestVisible) return bestVisible;
  }

  // 2. SEGUNDA PRIORIDADE: Zona mais barulhenta do tabuleiro (fichas de barulho + sobreviventes)
  const noisyZoneSet = new Set<ZoneId>();
  for (const [z, tokens] of Object.entries(state.noiseByZone ?? {})) {
    if (tokens > 0 && z !== fromZoneId) noisyZoneSet.add(z);
  }
  for (const survivor of Object.values(state.survivors)) {
    if (survivor.health > 0 && survivor.zoneId !== fromZoneId) {
      noisyZoneSet.add(survivor.zoneId);
    }
  }

  if (noisyZoneSet.size > 0) {
    const noiseCandidates: CandidatePath[] = [];
    for (const goalZoneId of sortCopy([...noisyZoneSet], compareIds)) {
      const noise = computeZoneNoise(state, goalZoneId);
      if (noise <= 0) continue;
      const step = findNextStepToGoal(state, fromZoneId, goalZoneId);
      if (!step) continue;
      noiseCandidates.push({
        goalZoneId,
        nextZoneId: step.nextZoneId,
        distance: step.distance,
        noise,
      });
    }
    const bestNoise = pickBestCandidate(noiseCandidates);
    if (bestNoise) return bestNoise;
  }

  // 3. Fallback: zonas iluminadas (modo Vigília)
  return selectGoalPathLegacy(state, fromZoneId);
}

function decideSingleStep(state: HordeState, enemy: EnemyState, damage: number): EnemyAction {
  // 1. Se houver sobrevivente vivo na mesma zona, ataca (menor ID em caso de empate)
  const localSurvivors = sortCopy(
    Object.values(state.survivors).filter((s) => s.health > 0 && s.zoneId === enemy.zoneId),
    (a, b) => compareIds(a.id, b.id),
  );

  if (localSurvivors.length > 0) {
    return {
      kind: "attack_survivor",
      enemyId: enemy.id,
      targetSurvivorId: localSurvivors[0].id,
      zoneId: enemy.zoneId,
      damage,
    };
  }

  // 2. Comportamento especial do Necromante: foge em direção a outra zona de surgimento
  if (enemy.typeId === "necromancer" && state.spawnZones && state.spawnZones.length > 1) {
    const escapePath = selectNecromancerGoalPath(state, enemy.zoneId);
    if (escapePath) {
      return {
        kind: "move",
        enemyId: enemy.id,
        fromZoneId: enemy.zoneId,
        toZoneId: escapePath.nextZoneId,
        goalZoneId: escapePath.goalZoneId,
      };
    }
  }

  // 3. Se estiver em uma zona com luz acesa (e sem sobrevivente), apaga a luz (modo Vigília)
  if (state.litZones.includes(enemy.zoneId)) {
    return {
      kind: "extinguish_light",
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
    };
  }

  // 4. Caso contrário, move-se seguindo Linha de Visão → Zona mais barulhenta (Black Plague) ou legado C09
  const hasAnyNoise = Object.values(state.noiseByZone ?? {}).some((v) => v > 0);
  const hasAnyGoal =
    hasAnyNoise ||
    state.litZones.length > 0 ||
    Object.values(state.survivors).some((s) => s.health > 0);
  if (!hasAnyGoal) {
    return {
      kind: "stay",
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      reason: "NO_TARGETS",
    };
  }

  const bestPath =
    state.noiseByZone !== undefined
      ? selectGoalPathBlackPlague(state, enemy.zoneId)
      : selectGoalPathLegacy(state, enemy.zoneId);

  if (!bestPath) {
    return {
      kind: "stay",
      enemyId: enemy.id,
      zoneId: enemy.zoneId,
      reason: "NO_OPEN_PATH",
    };
  }

  return {
    kind: "move",
    enemyId: enemy.id,
    fromZoneId: enemy.zoneId,
    toZoneId: bestPath.nextZoneId,
    goalZoneId: bestPath.goalZoneId,
  };
}

/**
 * Ativa cada inimigo já presente no início da fase exatamente uma vez (em ordem determinística por ID).
 * Respeita `actionsPerActivation` (Corredor = 2 ações), prioridade de Linha de Visão → Barulho (Black Plague),
 * fuga do Necromante e desempate determinístico pelo menor ID.
 */
export function activateHorde(initialState: HordeState): HordeActivationResult {
  const initialEnemyIds = sortCopy(
    Object.values(initialState.enemies)
      .filter((e) => e.health > 0)
      .map((e) => e.id),
    compareIds,
  );

  const enemies: Record<string, EnemyState> = structuredClone(initialState.enemies);
  const survivors: Record<string, SurvivorTarget> = structuredClone(initialState.survivors);
  let litZones: ZoneId[] = [...initialState.litZones];

  const decisions: EnemyDecision[] = [];

  for (const enemyId of initialEnemyIds) {
    if (!Object.hasOwn(enemies, enemyId)) continue;
    const current = enemies[enemyId];
    if (current.health <= 0) continue;

    const def = initialState.definitions[current.typeId];
    const steps = Math.max(1, def?.actionsPerActivation ?? 1);
    const damage = Math.max(1, def?.damage ?? 1);

    for (let step = 1; step <= steps; step++) {
      const workingState: HordeState = {
        graph: initialState.graph,
        definitions: initialState.definitions,
        enemies,
        survivors,
        litZones,
        ...(initialState.noiseByZone !== undefined
          ? { noiseByZone: initialState.noiseByZone }
          : {}),
        ...(initialState.spawnZones !== undefined ? { spawnZones: initialState.spawnZones } : {}),
      };

      const activeEnemy = enemies[enemyId];
      const action = decideSingleStep(workingState, activeEnemy, damage);
      decisions.push({ enemyId, step, action });

      if (action.kind === "move") {
        enemies[enemyId] = {
          ...activeEnemy,
          zoneId: action.toZoneId,
        };
      } else if (action.kind === "attack_survivor") {
        if (Object.hasOwn(survivors, action.targetSurvivorId)) {
          const target = survivors[action.targetSurvivorId];
          survivors[target.id] = {
            ...target,
            health: Math.max(0, target.health - action.damage),
          };
        }
      } else if (action.kind === "extinguish_light") {
        litZones = litZones.filter((z) => z !== action.zoneId);
      }
    }
  }

  return {
    state: {
      graph: initialState.graph,
      definitions: initialState.definitions,
      enemies,
      survivors,
      litZones,
      ...(initialState.noiseByZone !== undefined ? { noiseByZone: initialState.noiseByZone } : {}),
      ...(initialState.spawnZones !== undefined ? { spawnZones: initialState.spawnZones } : {}),
    },
    activatedEnemyIds: initialEnemyIds,
    decisions,
  };
}
