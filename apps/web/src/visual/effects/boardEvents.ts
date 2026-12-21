import type { PlayableMatchState } from "../../../../../packages/engine/scenarios";
import type {
  SoloCombatSummary,
  SoloDoorAttemptSummary,
  SoloSpawnedEnemySummary,
} from "../../../../../packages/engine/singleplayer";
import {
  resolveCombatVfxPreset,
  type CombatVfxKind,
  type CombatVfxLayerSpec,
  type CombatVfxPreset,
} from "./combatVfxPresets.ts";

export {
  resolveCombatVfxPreset,
  type CombatVfxKind,
  type CombatVfxLayerSpec,
  type CombatVfxPreset,
};

type Resolution = {
  ok: boolean;
  combat?: Pick<SoloCombatSummary, "enemyDefeated" | "targetEnemyId" | "xpGained"> & {
    readonly totalDamage?: number;
    readonly hits?: number;
    readonly targetZoneId?: string;
  };
  doorAttempt?: Pick<SoloDoorAttemptSummary, "doorId" | "opened"> & {
    readonly spawnedEnemies?: readonly Pick<SoloSpawnedEnemySummary, "zoneId">[];
  };
  roundResolution?: { spawnedEnemies: readonly Pick<SoloSpawnedEnemySummary, "zoneId">[] };
};

export type BoardEvent =
  | { kind: "xp"; enemy: string; amount: number }
  | { kind: "hit"; enemy: string; damage: number }
  | { kind: "door"; doorId: string }
  | { kind: "wave"; zones: string[] };

export function boardEvents({
  ok,
  combat,
  doorAttempt,
  roundResolution,
}: Resolution): BoardEvent[] {
  if (!ok) return [];
  const events: BoardEvent[] = [];
  if (combat?.enemyDefeated === true && combat.xpGained > 0) {
    events.push({ kind: "xp", enemy: combat.targetEnemyId, amount: combat.xpGained });
  } else if (combat !== undefined && (combat.totalDamage ?? 0) > 0) {
    events.push({ kind: "hit", enemy: combat.targetEnemyId, damage: combat.totalDamage ?? 0 });
  }
  if (doorAttempt?.opened === true) {
    events.push({ kind: "door", doorId: doorAttempt.doorId });
  }
  const spawnedZones = [
    ...(roundResolution?.spawnedEnemies.map((enemy) => enemy.zoneId) ?? []),
    ...(doorAttempt?.spawnedEnemies?.map((enemy) => enemy.zoneId) ?? []),
  ];
  const zones = [...new Set(spawnedZones)];
  if (zones.length > 0) events.push({ kind: "wave", zones });
  return events;
}

function appendOpenedDoorEvents(
  previous: PlayableMatchState,
  current: PlayableMatchState,
  events: BoardEvent[],
): void {
  const prevDoors = previous.navigation.graph.doors;
  const currDoors = current.navigation.graph.doors;
  for (const [doorId, currDoor] of Object.entries(currDoors)) {
    if (!Object.hasOwn(prevDoors, doorId)) continue;
    if (prevDoors[doorId].state !== "open" && currDoor.state === "open") {
      events.push({ kind: "door", doorId });
    }
  }
}

function appendEnemyTransitionEvents(
  previous: PlayableMatchState,
  current: PlayableMatchState,
  events: BoardEvent[],
): void {
  const currEnemyById = new Map(current.enemies.map((enemy) => [enemy.id, enemy]));
  const prevEnemyIds = new Set<string>();
  for (const prevEnemy of previous.enemies) {
    prevEnemyIds.add(prevEnemy.id);
    if (prevEnemy.health <= 0) continue;
    const after = currEnemyById.get(prevEnemy.id);
    if (!after || after.health <= 0) {
      const rewardXp = previous.enemyDefinitions[prevEnemy.typeId]?.rewardXp ?? 1;
      events.push({ kind: "xp", enemy: prevEnemy.id, amount: rewardXp });
    } else if (after.health < prevEnemy.health) {
      events.push({ kind: "hit", enemy: prevEnemy.id, damage: prevEnemy.health - after.health });
    }
  }
  const spawnedZones: string[] = [];
  for (const currEnemy of current.enemies) {
    if (
      currEnemy.health > 0 &&
      !prevEnemyIds.has(currEnemy.id) &&
      !spawnedZones.includes(currEnemy.zoneId)
    ) {
      spawnedZones.push(currEnemy.zoneId);
    }
  }
  if (spawnedZones.length > 0) events.push({ kind: "wave", zones: spawnedZones });
}

export function diffMatchBoardEvents(
  previous: PlayableMatchState | null,
  current: PlayableMatchState,
): BoardEvent[] {
  if (
    !previous ||
    previous === current ||
    previous.matchId !== current.matchId ||
    previous.scenarioId !== current.scenarioId
  ) {
    return [];
  }
  const events: BoardEvent[] = [];
  appendOpenedDoorEvents(previous, current, events);
  appendEnemyTransitionEvents(previous, current, events);
  return events;
}
