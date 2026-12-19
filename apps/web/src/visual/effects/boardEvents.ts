import type { PlayableMatchState } from '../../../../../packages/engine/scenarios'
import type {
  SoloCombatSummary,
  SoloDoorAttemptSummary,
  SoloSpawnedEnemySummary,
} from '../../../../../packages/engine/singleplayer'

type Resolution = {
  ok: boolean
  combat?: Pick<SoloCombatSummary, 'enemyDefeated' | 'targetEnemyId' | 'xpGained'> & {
    readonly totalDamage?: number
    readonly hits?: number
    readonly targetZoneId?: string
  }
  doorAttempt?: Pick<SoloDoorAttemptSummary, 'doorId' | 'opened'> & {
    readonly spawnedEnemies?: readonly Pick<SoloSpawnedEnemySummary, 'zoneId'>[]
  }
  roundResolution?: { spawnedEnemies: readonly Pick<SoloSpawnedEnemySummary, 'zoneId'>[] }
}

export type BoardEvent =
  | { kind: 'xp'; enemy: string; amount: number }
  | { kind: 'hit'; enemy: string; damage: number }
  | { kind: 'door'; doorId: string }
  | { kind: 'wave'; zones: string[] }

export type CombatVfxKind = 'kill' | 'hit' | 'wave' | 'door'

export interface CombatVfxLayerSpec {
  readonly count: number
  readonly colorStart: readonly [number, number, number]
  readonly colorEnd: readonly [number, number, number]
  readonly alphaStart: number
  readonly speedMin: number
  readonly speedMax: number
  readonly sizeMin: number
  readonly sizeMax: number
  readonly lifeMin: number
  readonly lifeMax: number
  readonly gravityY: number
  readonly emitterRadius: number
  readonly emitterShape: 'sphere' | 'cone'
  readonly coneAngle?: number
  readonly orbitSpeed?: number
  readonly additive: boolean
}

export interface CombatVfxPreset {
  readonly kind: CombatVfxKind
  readonly durationSec: number
  readonly elevationY: number
  readonly lightColor: string
  readonly lightIntensity: number
  readonly lightDistance: number
  readonly shake: {
    readonly intensity: number
    readonly durationMs: number
  }
  readonly sparks: CombatVfxLayerSpec
  readonly cloud: CombatVfxLayerSpec
}

const COMBAT_VFX_PRESETS: Readonly<Record<CombatVfxKind, CombatVfxPreset>> = {
  kill: {
    kind: 'kill',
    durationSec: 0.95,
    elevationY: 0.52,
    lightColor: '#ff9a38',
    lightIntensity: 4.5,
    lightDistance: 3.6,
    shake: { intensity: 0.08, durationMs: 180 },
    sparks: {
      count: 28,
      // HDR golden-crimson embers (> 1.0 RGB) to trigger selective Bloom
      colorStart: [2.6, 1.35, 0.35],
      colorEnd: [2.1, 0.16, 0.07],
      alphaStart: 1.0,
      speedMin: 2.3,
      speedMax: 5.0,
      sizeMin: 0.07,
      sizeMax: 0.16,
      lifeMin: 0.28,
      lifeMax: 0.65,
      gravityY: -9.5,
      emitterRadius: 0.14,
      emitterShape: 'sphere',
      additive: true,
    },
    cloud: {
      count: 14,
      // Dark blood mist & gothic ash dissipating in ~0.9s
      colorStart: [0.16, 0.03, 0.03],
      colorEnd: [0.05, 0.04, 0.045],
      alphaStart: 0.72,
      speedMin: 0.5,
      speedMax: 1.5,
      sizeMin: 0.22,
      sizeMax: 0.46,
      lifeMin: 0.45,
      lifeMax: 0.9,
      gravityY: -1.1,
      emitterRadius: 0.2,
      emitterShape: 'sphere',
      additive: false,
    },
  },
  hit: {
    kind: 'hit',
    durationSec: 0.75,
    elevationY: 0.48,
    lightColor: '#ff6a2b',
    lightIntensity: 3.2,
    lightDistance: 2.9,
    shake: { intensity: 0.06, durationMs: 140 },
    sparks: {
      count: 18,
      colorStart: [2.35, 0.92, 0.24],
      colorEnd: [1.85, 0.14, 0.06],
      alphaStart: 0.95,
      speedMin: 1.8,
      speedMax: 4.0,
      sizeMin: 0.05,
      sizeMax: 0.12,
      lifeMin: 0.22,
      lifeMax: 0.5,
      gravityY: -9.0,
      emitterRadius: 0.12,
      emitterShape: 'sphere',
      additive: true,
    },
    cloud: {
      count: 9,
      colorStart: [0.18, 0.025, 0.025],
      colorEnd: [0.06, 0.045, 0.05],
      alphaStart: 0.62,
      speedMin: 0.4,
      speedMax: 1.15,
      sizeMin: 0.16,
      sizeMax: 0.34,
      lifeMin: 0.35,
      lifeMax: 0.7,
      gravityY: -1.0,
      emitterRadius: 0.16,
      emitterShape: 'sphere',
      additive: false,
    },
  },
  wave: {
    kind: 'wave',
    durationSec: 1.25,
    elevationY: 0.22,
    lightColor: '#ff3418',
    lightIntensity: 8.0,
    lightDistance: 4.4,
    shake: { intensity: 0.14, durationMs: 260 },
    sparks: {
      count: 34,
      // HDR abyssal ruby sparks spiraling out of spawn portal
      colorStart: [2.9, 0.3, 0.12],
      colorEnd: [1.55, 0.08, 0.22],
      alphaStart: 1.0,
      speedMin: 1.4,
      speedMax: 3.5,
      sizeMin: 0.08,
      sizeMax: 0.18,
      lifeMin: 0.45,
      lifeMax: 1.05,
      gravityY: 1.6,
      emitterRadius: 0.32,
      emitterShape: 'cone',
      coneAngle: 0.65,
      orbitSpeed: 3.4,
      additive: true,
    },
    cloud: {
      count: 20,
      // Dark cursed portal smoke
      colorStart: [0.1, 0.03, 0.06],
      colorEnd: [0.03, 0.02, 0.03],
      alphaStart: 0.78,
      speedMin: 0.45,
      speedMax: 1.35,
      sizeMin: 0.32,
      sizeMax: 0.64,
      lifeMin: 0.6,
      lifeMax: 1.2,
      gravityY: 0.85,
      emitterRadius: 0.36,
      emitterShape: 'cone',
      coneAngle: 0.75,
      orbitSpeed: 1.7,
      additive: false,
    },
  },
  door: {
    kind: 'door',
    durationSec: 0.9,
    elevationY: 0.38,
    lightColor: '#c9a679',
    lightIntensity: 2.1,
    lightDistance: 2.8,
    shake: { intensity: 0.08, durationMs: 180 },
    sparks: {
      count: 10,
      // Warm stone grit & torchlit dust flecks
      colorStart: [1.15, 0.92, 0.68],
      colorEnd: [0.55, 0.45, 0.36],
      alphaStart: 0.82,
      speedMin: 0.75,
      speedMax: 1.9,
      sizeMin: 0.04,
      sizeMax: 0.09,
      lifeMin: 0.3,
      lifeMax: 0.6,
      gravityY: -5.2,
      emitterRadius: 0.22,
      emitterShape: 'sphere',
      additive: false,
    },
    cloud: {
      count: 18,
      // Stone dust cloud puff when forcing open a heavy dungeon door
      colorStart: [0.42, 0.38, 0.33],
      colorEnd: [0.18, 0.16, 0.14],
      alphaStart: 0.68,
      speedMin: 0.45,
      speedMax: 1.4,
      sizeMin: 0.24,
      sizeMax: 0.52,
      lifeMin: 0.45,
      lifeMax: 0.88,
      gravityY: -0.35,
      emitterRadius: 0.28,
      emitterShape: 'cone',
      coneAngle: 1.05,
      additive: false,
    },
  },
}

/**
 * Resolves the deterministic Path-of-Exile-inspired VFX preset for a given combat/board cue kind.
 */
export function resolveCombatVfxPreset(kind: CombatVfxKind): CombatVfxPreset {
  return COMBAT_VFX_PRESETS[kind]
}

// Only the current command, never the persisted lastCombat or lastRoundResolution.
export function boardEvents({ ok, combat, doorAttempt, roundResolution }: Resolution): BoardEvent[] {
  if (!ok) return []
  const events: BoardEvent[] = []
  if (combat?.enemyDefeated && combat.xpGained > 0) {
    events.push({ kind: 'xp', enemy: combat.targetEnemyId, amount: combat.xpGained })
  } else if (combat && (combat.totalDamage ?? 0) > 0) {
    events.push({ kind: 'hit', enemy: combat.targetEnemyId, damage: combat.totalDamage! })
  }
  if (doorAttempt?.opened) {
    events.push({ kind: 'door', doorId: doorAttempt.doorId })
  }
  const spawnedZones = [
    ...(roundResolution?.spawnedEnemies.map(enemy => enemy.zoneId) ?? []),
    ...(doorAttempt?.spawnedEnemies?.map(enemy => enemy.zoneId) ?? []),
  ]
  const zones = [...new Set(spawnedZones)]
  if (zones.length) events.push({ kind: 'wave', zones })
  return events
}

/**
 * Detects confirmed board events from a state transition between two consecutive
 * `PlayableMatchState` snapshots (opened doors, enemy kills/hits, and newly spawned waves).
 */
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
    return []
  }

  const events: BoardEvent[] = []

  // 1. Doors transitioned from closed/locked -> open
  const prevDoors = previous.navigation.graph.doors
  const currDoors = current.navigation.graph.doors
  for (const [doorId, currDoor] of Object.entries(currDoors)) {
    const prevDoor = prevDoors[doorId]
    if (prevDoor && prevDoor.state !== 'open' && currDoor.state === 'open') {
      events.push({ kind: 'door', doorId })
    }
  }

  // 2. Enemies eliminated or damaged
  const currEnemyById = new Map(current.enemies.map(enemy => [enemy.id, enemy]))
  const prevEnemyIds = new Set<string>()
  for (const prevEnemy of previous.enemies) {
    prevEnemyIds.add(prevEnemy.id)
    if (prevEnemy.health <= 0) continue
    const after = currEnemyById.get(prevEnemy.id)
    if (!after || after.health <= 0) {
      const rewardXp = previous.enemyDefinitions[prevEnemy.typeId]?.rewardXp ?? 1
      events.push({ kind: 'xp', enemy: prevEnemy.id, amount: rewardXp })
    } else if (after.health < prevEnemy.health) {
      events.push({ kind: 'hit', enemy: prevEnemy.id, damage: prevEnemy.health - after.health })
    }
  }

  // 3. Newly spawned enemy waves
  const spawnedZones: string[] = []
  for (const currEnemy of current.enemies) {
    if (currEnemy.health > 0 && !prevEnemyIds.has(currEnemy.id)) {
      if (!spawnedZones.includes(currEnemy.zoneId)) {
        spawnedZones.push(currEnemy.zoneId)
      }
    }
  }
  if (spawnedZones.length > 0) {
    events.push({ kind: 'wave', zones: spawnedZones })
  }

  return events
}
