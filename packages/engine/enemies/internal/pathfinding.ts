/* oxlint-disable max-lines, max-lines-per-function -- Algoritmos de pathfinding e seleção de empates de movimento de zumbis */
import {
  compareIds,
  findShortestPath,
  getAccessibleZones,
  hasLineOfSight,
} from "../../navigation/index.ts";
import type { NavigationGraph, ZoneId } from "../../navigation/types.ts";
import type { SurvivorTarget } from "../types.ts";

export interface NextStepOption {
  readonly nextZoneId: ZoneId;
  readonly goalZoneId: ZoneId;
  readonly distance: number;
}

export function sortCopy<T>(items: readonly T[], compareFn: (a: T, b: T) => number): T[] {
  const copy = [...items];
  Array.prototype.sort.call(copy, compareFn);
  return copy;
}

export function getSpawnTokenLimit(survivorCount?: number): number {
  const count = survivorCount ?? 6;
  if (count <= 6) return 6;
  return 6 + Math.ceil((count - 6) / 2);
}

export function getVisibleLivingSurvivorsInZone(
  survivors: Readonly<Record<string, SurvivorTarget>>,
  zoneId: ZoneId,
): readonly SurvivorTarget[] {
  return sortCopy(
    Object.values(survivors).filter(
      (s) => s.health > 0 && s.invisible !== true && s.zoneId === zoneId,
    ),
    (a, b) => compareIds(a.id, b.id),
  );
}

export function computeZoneNoise(
  survivors: Readonly<Record<string, SurvivorTarget>>,
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  zoneId: ZoneId,
): number {
  const tokenNoise = noiseByZone?.[zoneId] ?? 0;
  let survivorNoise = 0;
  for (const s of Object.values(survivors)) {
    if (s.health > 0 && s.invisible !== true && s.zoneId === zoneId) {
      survivorNoise += 1;
    }
  }
  return tokenNoise + survivorNoise;
}

export function findAllShortestNextSteps(
  graph: NavigationGraph,
  fromZoneId: ZoneId,
  goalZoneId: ZoneId,
): { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] } | null {
  if (fromZoneId === goalZoneId) return null;

  const openNeighbors = sortCopy(
    getAccessibleZones(graph, fromZoneId, {
      includeClosedDoors: false,
    }),
    compareIds,
  );

  if (openNeighbors.length === 0) return null;

  // 1. Caminho aberto mais curto (portas abertas / ruas)
  const openPath = findShortestPath(graph, fromZoneId, goalZoneId, {
    allowClosedDoors: false,
    allowLockedDoors: false,
  });
  if (openPath.reachable && openPath.distance >= 1) {
    const targetDist = openPath.distance;
    const nextZoneIds: ZoneId[] = [];
    for (const neighborId of openNeighbors) {
      if (neighborId === goalZoneId && targetDist === 1) {
        nextZoneIds.push(neighborId);
        continue;
      }
      const sub = findShortestPath(graph, neighborId, goalZoneId, {
        allowClosedDoors: false,
        allowLockedDoors: false,
      });
      if (sub.reachable && sub.distance + 1 === targetDist) {
        nextZoneIds.push(neighborId);
      }
    }
    if (nextZoneIds.length > 0) {
      return { distance: targetDist, nextZoneIds: sortCopy([...new Set(nextZoneIds)], compareIds) };
    }
  }

  // 2. Fallback oficial Black Plague (p. 24): sem caminho aberto, considera portas fechadas
  // como abertas (portas trancadas continuam bloqueando), avançando 1 zona se a conexão imediata estiver aberta.
  const throughDoorPath = findShortestPath(graph, fromZoneId, goalZoneId, {
    allowClosedDoors: true,
    allowLockedDoors: false,
  });
  if (throughDoorPath.reachable && throughDoorPath.distance >= 1) {
    const targetDist = throughDoorPath.distance;
    const nextZoneIds: ZoneId[] = [];
    for (const neighborId of openNeighbors) {
      if (neighborId === goalZoneId && targetDist === 1) {
        nextZoneIds.push(neighborId);
        continue;
      }
      const sub = findShortestPath(graph, neighborId, goalZoneId, {
        allowClosedDoors: true,
        allowLockedDoors: false,
      });
      if (sub.reachable && sub.distance + 1 === targetDist) {
        nextZoneIds.push(neighborId);
      }
    }
    if (nextZoneIds.length > 0) {
      return { distance: targetDist, nextZoneIds: sortCopy([...new Set(nextZoneIds)], compareIds) };
    }
  }

  return null;
}

export function deduplicateNextSteps(
  options: readonly NextStepOption[],
): readonly NextStepOption[] {
  const byNext = new Map<ZoneId, NextStepOption>();
  for (const opt of options) {
    const existing = byNext.get(opt.nextZoneId);
    if (
      !existing ||
      opt.distance < existing.distance ||
      (opt.distance === existing.distance && compareIds(opt.goalZoneId, existing.goalZoneId) < 0)
    ) {
      byNext.set(opt.nextZoneId, opt);
    }
  }
  return sortCopy([...byNext.values()], (a, b) => compareIds(a.nextZoneId, b.nextZoneId));
}

export function selectTiedNextStepsForZombie(
  graph: NavigationGraph,
  survivors: Readonly<Record<string, SurvivorTarget>>,
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  litZones: readonly ZoneId[],
  fromZoneId: ZoneId,
): { readonly hasAnyGoal: boolean; readonly options: readonly NextStepOption[] } {
  // 1. PRIORIDADE MÁXIMA: Sobreviventes visíveis (ignorando invisible: true)
  const visibleZoneIds = new Set<ZoneId>();
  for (const survivor of Object.values(survivors)) {
    if (survivor.health <= 0 || survivor.invisible === true || survivor.zoneId === fromZoneId) {
      continue;
    }
    if (hasLineOfSight(graph, fromZoneId, survivor.zoneId)) {
      visibleZoneIds.add(survivor.zoneId);
    }
  }

  if (visibleZoneIds.size > 0) {
    let maxNoise = -1;
    const scored: Array<{
      readonly goalZoneId: ZoneId;
      readonly noise: number;
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] };
    }> = [];

    for (const goalZoneId of sortCopy([...visibleZoneIds], compareIds)) {
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId);
      if (!steps) continue;
      const noise = computeZoneNoise(survivors, noiseByZone, goalZoneId);
      scored.push({ goalZoneId, noise, steps });
      if (noise > maxNoise) maxNoise = noise;
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = [];
      for (const item of scored) {
        if (item.noise !== maxNoise) continue;
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance });
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) };
    }
  }

  // 2. SEGUNDA PRIORIDADE: Zona(s) mais barulhenta(s) do tabuleiro
  const noisyZoneSet = new Set<ZoneId>();
  for (const [z, tokens] of Object.entries(noiseByZone ?? {})) {
    if (tokens > 0 && z !== fromZoneId) noisyZoneSet.add(z);
  }
  for (const survivor of Object.values(survivors)) {
    if (survivor.health > 0 && survivor.invisible !== true && survivor.zoneId !== fromZoneId) {
      noisyZoneSet.add(survivor.zoneId);
    }
  }

  if (noisyZoneSet.size > 0) {
    let maxNoise = -1;
    const scored: Array<{
      readonly goalZoneId: ZoneId;
      readonly noise: number;
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] };
    }> = [];

    for (const goalZoneId of sortCopy([...noisyZoneSet], compareIds)) {
      const noise = computeZoneNoise(survivors, noiseByZone, goalZoneId);
      if (noise <= 0) continue;
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId);
      if (!steps) continue;
      scored.push({ goalZoneId, noise, steps });
      if (noise > maxNoise) maxNoise = noise;
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = [];
      for (const item of scored) {
        if (item.noise !== maxNoise) continue;
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance });
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) };
    }
    return { hasAnyGoal: true, options: [] };
  }

  // 3. Fallback legado Vigília: zonas iluminadas mais próximas
  const litTargets = litZones.filter((z) => z !== fromZoneId);
  if (litTargets.length > 0) {
    let minDist = Number.POSITIVE_INFINITY;
    const scored: Array<{
      readonly goalZoneId: ZoneId;
      readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] };
    }> = [];

    for (const goalZoneId of sortCopy([...new Set(litTargets)], compareIds)) {
      const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId);
      if (!steps) continue;
      scored.push({ goalZoneId, steps });
      if (steps.distance < minDist) minDist = steps.distance;
    }

    if (scored.length > 0) {
      const options: NextStepOption[] = [];
      for (const item of scored) {
        if (item.steps.distance !== minDist) continue;
        for (const nextZoneId of item.steps.nextZoneIds) {
          options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance });
        }
      }
      return { hasAnyGoal: true, options: deduplicateNextSteps(options) };
    }
    return { hasAnyGoal: true, options: [] };
  }

  return { hasAnyGoal: false, options: [] };
}

export function selectTiedNextStepsForNecromancer(
  graph: NavigationGraph,
  activeSpawnZoneIds: readonly ZoneId[],
  fromZoneId: ZoneId,
  entrySpawnZoneId: ZoneId | undefined,
): { readonly hasAnyGoal: boolean; readonly options: readonly NextStepOption[] } {
  const escapeTargets = sortCopy(
    [...new Set(activeSpawnZoneIds)].filter((z) => z !== fromZoneId && z !== entrySpawnZoneId),
    compareIds,
  );

  if (escapeTargets.length === 0) {
    return { hasAnyGoal: false, options: [] };
  }

  let minDist = Number.POSITIVE_INFINITY;
  const scored: Array<{
    readonly goalZoneId: ZoneId;
    readonly steps: { readonly distance: number; readonly nextZoneIds: readonly ZoneId[] };
  }> = [];

  for (const goalZoneId of escapeTargets) {
    const steps = findAllShortestNextSteps(graph, fromZoneId, goalZoneId);
    if (!steps) continue;
    scored.push({ goalZoneId, steps });
    if (steps.distance < minDist) minDist = steps.distance;
  }

  if (scored.length === 0) {
    return { hasAnyGoal: true, options: [] };
  }

  const options: NextStepOption[] = [];
  for (const item of scored) {
    if (item.steps.distance !== minDist) continue;
    for (const nextZoneId of item.steps.nextZoneIds) {
      options.push({ nextZoneId, goalZoneId: item.goalZoneId, distance: item.steps.distance });
    }
  }

  return { hasAnyGoal: true, options: deduplicateNextSteps(options) };
}
