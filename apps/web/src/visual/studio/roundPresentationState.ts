import type { PresentationEnemyState, RoundPresentationItem } from "./roundPresentationTypes.ts";

export function computePresentationEnemyState(
  queue: readonly RoundPresentationItem[],
): PresentationEnemyState {
  if (queue.length === 0) {
    return { zoneOverrides: {}, activeMoveFromZones: {}, activeWaveKey: null };
  }
  const zoneOverrides: Record<string, string> = {};
  for (let i = 1; i < queue.length; i++) {
    const item = queue[i];
    if (item.kind !== "zombie_movement") continue;
    for (const mv of item.moves) {
      if (!(mv.enemyId in zoneOverrides)) zoneOverrides[mv.enemyId] = mv.fromZoneId;
    }
  }
  const head = queue[0];
  if (head.kind === "zombie_movement") {
    const activeMoveFromZones: Record<string, string> = {};
    for (const mv of head.moves) {
      activeMoveFromZones[mv.enemyId] = mv.fromZoneId;
      zoneOverrides[mv.enemyId] = mv.toZoneId;
    }
    return { zoneOverrides, activeMoveFromZones, activeWaveKey: head.id };
  }
  return { zoneOverrides, activeMoveFromZones: {}, activeWaveKey: null };
}

export const SPAWN_REVEAL_DELAY_MS = 420;

export const AUTO_ADVANCE_MS = {
  zombieAttack: 2200,
  movementFirstWave: 1700,
  movementRunnerWave: 1450,
  movementClusterFirstWave: 1450,
  movementClusterRunnerWave: 1250,
  doubleOrigin: 1900,
  singleSpawn: 2200,
  doubleSpawn: 2800,
  necromancer: 3000,
  extraActivation: 2600,
  dangerLevelUp: 4200,
} as const;

export function resolveAutoDelayMs(current: RoundPresentationItem | undefined): number | null {
  if (!current) return null;
  if (current.kind === "zombie_attack") return AUTO_ADVANCE_MS.zombieAttack;
  if (current.kind === "zombie_movement") {
    const isMultiCluster = (current.clusterTotal ?? 1) > 1;
    if (current.wave === "runner_second_action") {
      return isMultiCluster
        ? AUTO_ADVANCE_MS.movementClusterRunnerWave
        : AUTO_ADVANCE_MS.movementRunnerWave;
    }
    return isMultiCluster
      ? AUTO_ADVANCE_MS.movementClusterFirstWave
      : AUTO_ADVANCE_MS.movementFirstWave;
  }
  if (current.kind === "spawn_card") {
    if (current.doubleSpawnStage === "origin") return AUTO_ADVANCE_MS.doubleOrigin;
    return current.multiplier > 1 ? AUTO_ADVANCE_MS.doubleSpawn : AUTO_ADVANCE_MS.singleSpawn;
  }
  if (current.kind === "necromancer") return AUTO_ADVANCE_MS.necromancer;
  if (current.kind === "extra_activation") return AUTO_ADVANCE_MS.extraActivation;
  if (current.kind === "danger_level_up") {
    return current.tableDangerChanged ? null : AUTO_ADVANCE_MS.dangerLevelUp;
  }
  // survivor_death e escalada de Perigo da Mesa aguardam clique em Continuar
  return null;
}

export function computeHiddenSpawnEnemyIds(
  queue: readonly RoundPresentationItem[],
  options?: { readonly revealHead?: boolean },
): ReadonlySet<string> {
  if (queue.length === 0) return new Set<string>();
  const revealHead = options?.revealHead ?? true;
  const revealedNow = new Set<string>();
  const hidden = new Set<string>();
  const head = queue[0];
  if (head.kind === "spawn_card" || head.kind === "necromancer") {
    for (const id of head.revealedEnemyIds) {
      if (revealHead) revealedNow.add(id);
      else hidden.add(id);
    }
  }
  for (let i = 1; i < queue.length; i++) {
    const item = queue[i];
    if (item.kind === "spawn_card" || item.kind === "necromancer") {
      for (const id of item.revealedEnemyIds) {
        if (!revealedNow.has(id)) hidden.add(id);
      }
    }
  }
  return hidden;
}
