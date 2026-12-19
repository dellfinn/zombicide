import type { SoloCombatSummary, SoloSpawnedEnemySummary } from '../../../../../packages/engine/singleplayer'

type Resolution = {
  ok: boolean
  combat?: Pick<SoloCombatSummary, 'enemyDefeated' | 'targetEnemyId' | 'xpGained'>
  roundResolution?: { spawnedEnemies: readonly Pick<SoloSpawnedEnemySummary, 'zoneId'>[] }
}

export type BoardEvent =
  | { kind: 'xp'; enemy: string; amount: number }
  | { kind: 'wave'; zones: string[] }

// Only the current command, never the persisted lastCombat or lastRoundResolution.
export function boardEvents({ ok, combat, roundResolution }: Resolution): BoardEvent[] {
  if (!ok) return []
  const events: BoardEvent[] = []
  if (combat?.enemyDefeated && combat.xpGained > 0) {
    events.push({ kind: 'xp', enemy: combat.targetEnemyId, amount: combat.xpGained })
  }
  const zones = [...new Set(roundResolution?.spawnedEnemies.map(enemy => enemy.zoneId))]
  if (zones.length) events.push({ kind: 'wave', zones })
  return events
}
