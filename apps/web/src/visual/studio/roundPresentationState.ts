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

export function computeHiddenSpawnEnemyIds(
  queue: readonly RoundPresentationItem[],
): ReadonlySet<string> {
  if (queue.length <= 1) return new Set<string>();
  const revealedNow = new Set<string>();
  const head = queue[0];
  if (head.kind === "spawn_card" || head.kind === "necromancer") {
    for (const id of head.revealedEnemyIds) revealedNow.add(id);
  }
  const hidden = new Set<string>();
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
