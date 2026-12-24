import {
  DEFAULT_CHARACTER_CATALOG,
  type PlayableMatchState,
} from "../../../../packages/engine/scenarios/index.ts";
import {
  createSoloMatch,
  type SoloMatchState,
} from "../../../../packages/engine/singleplayer/index.ts";
import type { ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { ZoneWorldBounds } from "../visual/board/index.ts";
import type { DiceTrayCombatSummary } from "../visual/effects/index.ts";

export type InteractionMode =
  | "inspect"
  | "move"
  | "attack"
  | "door"
  | "skill"
  | "dragon_bile"
  | "dragon_fire"
  | "repulse_source"
  | "repulse_destination"
  | "enchantment_target";

export interface ActiveDiceRoll {
  readonly id: string;
  readonly rolls: readonly number[];
  readonly threshold: number;
  readonly hits: number;
  readonly title?: string;
  readonly subtitle: string;
  readonly combatSummary?: DiceTrayCombatSummary;
}

export const DEFAULT_SOLO_CHARACTER_IDS = DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(
  (char) => char.id,
);

export const GAME_TABLE_CAMERA_CONFIG = Object.freeze({
  defaultPolarAngle: 0.83,
  defaultAzimuthAngle: -0.49,
  fitPadding: 1.29,
});

export function hordeNotice(
  round: NonNullable<SoloMatchState["lastRoundResolution"]>,
  match: PlayableMatchState,
): string {
  const damage = new Map<string, number>();
  for (const hit of round.enemyAttacks) {
    const id = hit.targetSurvivorId;
    damage.set(id, (damage.get(id) ?? 0) + hit.damageApplied);
  }
  const wounds = Array.from(
    damage,
    ([id, amount]) => `${match.characterDefinitions[id]?.name ?? id} −${amount} PV`,
  );
  return [
    `Horda · Rodada ${round.roundCompleted}`,
    ...wounds,
    `${round.enemyAttacks.length} ataque(s)`,
    `${round.spawnedEnemies.length} reforço(s)`,
  ].join(" · ");
}

export function buildCombatDiceRoll(
  combat: {
    readonly attackId: string;
    readonly attackerName: string;
    readonly weaponName: string;
    readonly targetName: string;
    readonly rolls: readonly number[];
    readonly accuracy: number;
    readonly hits: number;
    readonly totalDamage: number;
    readonly armorBlocked?: boolean;
    readonly enemyDefeated: boolean;
    readonly targetEnemyId: string;
    readonly eliminatedEnemies?: readonly { readonly id: string; readonly name: string }[];
    readonly xpGained: number;
  },
  skillName?: string,
): ActiveDiceRoll {
  const eliminated =
    combat.eliminatedEnemies ??
    (combat.enemyDefeated ? [{ id: combat.targetEnemyId, name: combat.targetName }] : []);
  return {
    id: combat.attackId,
    rolls: combat.rolls,
    threshold: combat.accuracy,
    hits: combat.hits,
    title: `${combat.attackerName} atacou ${combat.targetName} com ${combat.weaponName}`,
    subtitle:
      skillName !== undefined && skillName !== ""
        ? `${combat.attackerName} (${skillName} · ${combat.weaponName}) → ${combat.targetName}`
        : `${combat.attackerName} (${combat.weaponName}) → ${combat.targetName}`,
    combatSummary: {
      weaponName: combat.weaponName,
      totalDamage: combat.totalDamage,
      armorBlocked: combat.armorBlocked ?? false,
      eliminatedCount: eliminated.length,
      eliminatedNames: eliminated.map((e) => e.name),
      xpGained: combat.xpGained,
    },
  };
}

export function wrapInitialMatchAsSoloState(initialMatch: PlayableMatchState): SoloMatchState {
  const characterIds = initialMatch.participants.map((p) => p.characterId);
  const base = createSoloMatch({
    scenarioId: initialMatch.scenarioNumber,
    characterIds: characterIds.length > 0 ? characterIds : DEFAULT_SOLO_CHARACTER_IDS,
    difficulty: "normal",
    seed: initialMatch.seed,
    skipDifficultyInitialWave: true,
  });
  return {
    ...base,
    match: initialMatch,
  };
}

export function computeEnemyMovements(
  prevEnemies: PlayableMatchState["enemies"],
  nextEnemies: PlayableMatchState["enemies"],
): Readonly<Record<string, ZoneId>> {
  const prevZoneById = new Map<string, ZoneId>();
  for (const enemy of prevEnemies) {
    if (enemy.health > 0) {
      prevZoneById.set(enemy.id, enemy.zoneId);
    }
  }
  const moves: Record<string, ZoneId> = {};
  for (const enemy of nextEnemies) {
    if (enemy.health <= 0) continue;
    const prevZone = prevZoneById.get(enemy.id);
    if (prevZone !== undefined && prevZone !== "" && prevZone !== enemy.zoneId) {
      moves[enemy.id] = prevZone;
    }
  }
  return moves;
}

export function resolveSurvivorPathWaypoints(
  zonePath: readonly ZoneId[] | undefined,
  currentZoneId: ZoneId,
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
): readonly (readonly [number, number, number])[] | undefined {
  if (zonePath === undefined || zonePath.length < 2) return undefined;
  if (zonePath.at(-1) !== currentZoneId) return undefined;

  const waypoints: (readonly [number, number, number])[] = [];
  for (let i = 0; i < zonePath.length - 1; i += 1) {
    const zoneId = zonePath[i];
    if (!Object.hasOwn(zoneBoundsById, zoneId)) continue;
    const center = zoneBoundsById[zoneId].center;
    waypoints.push([center[0], 0, center[2]]);
  }
  return waypoints.length > 0 ? waypoints : undefined;
}

export function computeCombinedZoneBounds(
  zoneIds: readonly ZoneId[],
  zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>,
): ZoneWorldBounds | null {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  let first: ZoneWorldBounds | null = null;

  for (const zoneId of zoneIds) {
    if (!Object.hasOwn(zoneBoundsById, zoneId)) continue;
    const b = zoneBoundsById[zoneId];
    first ??= b;
    const halfW = b.width / 2;
    const halfD = b.depth / 2;
    if (b.center[0] - halfW < minX) minX = b.center[0] - halfW;
    if (b.center[0] + halfW > maxX) maxX = b.center[0] + halfW;
    if (b.center[2] - halfD < minZ) minZ = b.center[2] - halfD;
    if (b.center[2] + halfD > maxZ) maxZ = b.center[2] + halfD;
  }

  if (!first) return null;
  return {
    zoneId: zoneIds.join("+"),
    tileId: first.tileId,
    center: [(minX + maxX) / 2, first.center[1], (minZ + maxZ) / 2],
    width: Math.max(1, maxX - minX),
    depth: Math.max(1, maxZ - minZ),
  };
}

export function buildActiveTurnFocusKey(params: {
  readonly matchId: string;
  readonly round: number;
  readonly activePlayerId: string;
  readonly activeZoneId: ZoneId | null;
}): string {
  const locationSegment =
    params.activeZoneId !== null && params.activeZoneId.startsWith("vault:")
      ? params.activeZoneId
      : "board";
  return `${params.matchId}:${params.round}:${params.activePlayerId}:${locationSegment}`;
}
