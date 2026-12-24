import type { PlayableMatchState } from "../../../../../packages/engine/scenarios";
import type {
  SoloCombatSummary,
  SoloCommand,
  SoloCommandResult,
  SoloDoorAttemptSummary,
  SoloSpawnedEnemySummary,
} from "../../../../../packages/engine/singleplayer";
import {
  resolveCombatVfxPreset,
  type CombatVfxKind,
  type CombatVfxLayerSpec,
  type CombatVfxPreset,
} from "./combatVfxPresets.ts";
import {
  normalizeZombieClass,
  resolveDamageTypeForWeapon,
  resolveDeathVfxId,
  resolveEnchantmentVfxId,
  resolveWeaponVfxId,
  type VfxEffectId,
  type VfxZombieClass,
} from "./vfxCatalog.ts";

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

export type RichVfxBadgeTone = "xp" | "crit" | "block" | "miss" | "levelup";

export interface RichBoardVfxEvent {
  readonly kind: CombatVfxKind;
  readonly vfxId: VfxEffectId;
  readonly deathVfxId?: VfxEffectId;
  readonly attackerId?: string;
  readonly targetEnemyId?: string;
  readonly targetSurvivorId?: string;
  readonly targetZoneId?: string;
  readonly originZoneId?: string;
  readonly doorId?: string;
  readonly waveZones?: readonly string[];
  readonly zombieClass?: VfxZombieClass;
  readonly xp?: number;
  readonly isCritical?: boolean;
  readonly badgeText?: string;
  readonly badgeTone?: RichVfxBadgeTone;
  readonly scale?: number;
}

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

function detectCriticalAttack(combat: SoloCombatSummary): boolean {
  if (combat.armorBlocked === true || combat.hits <= 0) return false;
  const sixCount = combat.rolls.filter((r) => r >= 6).length;
  const multiKill = (combat.eliminatedEnemies?.length ?? 0) >= 2;
  return sixCount >= 2 || multiKill || combat.totalDamage >= 3 || (sixCount >= 1 && combat.enemyDefeated);
}

const DANGER_LABEL_PT: Readonly<Record<string, string>> = {
  blue: "AZUL",
  yellow: "AMARELO",
  orange: "LARANJA",
  red: "VERMELHO",
};

function appendLevelUpEvents(
  before: PlayableMatchState,
  after: PlayableMatchState,
  events: RichBoardVfxEvent[],
): void {
  for (const [charId, afterChar] of Object.entries(after.characters)) {
    const beforeChar = before.characters[charId];
    if (beforeChar === undefined) continue;
    if (beforeChar.dangerLevel !== afterChar.dangerLevel) {
      const levelLabel = DANGER_LABEL_PT[afterChar.dangerLevel] ?? afterChar.dangerLevel.toUpperCase();
      events.push({
        kind: "kill",
        vfxId: "level_up_burst",
        targetSurvivorId: charId,
        badgeText: `NÍVEL ${levelLabel}!`,
        badgeTone: "levelup",
      });
    }
  }
}

/**
 * Extracts weapon-, spell-, enchantment-, dragon-fire-, defense-, and zombie-class-specific VFX
 * events from a confirmed engine SoloCommandResult.
 */
export function resolveCommandVfxEvents(
  command: SoloCommand,
  result: SoloCommandResult,
  beforeMatch: PlayableMatchState,
  options?: { readonly deferWave?: boolean },
): readonly RichBoardVfxEvent[] {
  if (!result.ok) return [];
  const afterMatch = result.state.match;
  const events: RichBoardVfxEvent[] = [];
  const activeParticipant = beforeMatch.participants.find(
    (p) => p.playerId === beforeMatch.activePlayerId,
  );
  const activeCharId = activeParticipant?.characterId;

  if (command.type === "attack" && result.combat) {
    const c = result.combat;
    const victimBefore = beforeMatch.enemies.find((e) => e.id === c.targetEnemyId);
    const zombieClass = normalizeZombieClass(victimBefore?.typeId ?? c.targetName);
    const isCritical = detectCriticalAttack(c);
    const damageType = resolveDamageTypeForWeapon(c.weaponId, c.attackKind);
    const vfxId = resolveWeaponVfxId({
      weaponId: c.weaponId,
      attackKind: c.attackKind,
      hits: c.hits,
      totalDamage: c.totalDamage,
      armorBlocked: c.armorBlocked,
      isCritical,
    });
    const isKill = c.enemyDefeated || (c.eliminatedEnemies?.length ?? 0) > 0;
    const deathVfxId = isKill ? resolveDeathVfxId(damageType, zombieClass) : undefined;
    const isMiss = c.hits === 0 && c.totalDamage <= 0 && c.armorBlocked !== true;

    let badgeText: string | undefined;
    let badgeTone: RichVfxBadgeTone | undefined;
    if (c.armorBlocked === true) {
      badgeText = "RESISTIU";
      badgeTone = "block";
    } else if (isMiss) {
      badgeText = "ERROU";
      badgeTone = "miss";
    } else if (isCritical && !isKill) {
      badgeText = "CRÍTICO!";
      badgeTone = "crit";
    } else if (isKill && isCritical && c.xpGained > 0) {
      badgeText = `CRÍTICO · +${c.xpGained} XP`;
      badgeTone = "crit";
    }

    events.push({
      kind: isKill ? "kill" : "hit",
      vfxId,
      deathVfxId,
      attackerId: c.attackerId,
      targetEnemyId: c.targetEnemyId,
      targetZoneId: c.targetZoneId ?? victimBefore?.zoneId,
      zombieClass,
      xp: isKill && c.xpGained > 0 ? c.xpGained : undefined,
      isCritical,
      badgeText,
      badgeTone,
      scale: isCritical ? 1.18 : 1.0,
    });

    // Multi-kill secondary death bursts for additional eliminated zombies in the same zone
    if (c.eliminatedEnemies && c.eliminatedEnemies.length > 1) {
      for (const extra of c.eliminatedEnemies) {
        if (extra.id === c.targetEnemyId) continue;
        const extraBefore = beforeMatch.enemies.find((e) => e.id === extra.id);
        const extraClass = normalizeZombieClass(extraBefore?.typeId ?? extra.name);
        events.push({
          kind: "kill",
          vfxId: resolveDeathVfxId(damageType, extraClass),
          targetEnemyId: extra.id,
          targetZoneId: extraBefore?.zoneId ?? c.targetZoneId,
          zombieClass: extraClass,
          scale: 0.95,
        });
      }
    }
  } else if (command.type === "cast_enchantment") {
    const vfxId = resolveEnchantmentVfxId(command.enchantmentId);
    events.push({
      kind: "hit",
      vfxId,
      attackerId: activeCharId,
      targetSurvivorId: command.targetSurvivorId,
      targetZoneId: command.targetZoneId,
      originZoneId:
        command.enchantmentId === "repulse" ? command.targetZoneId : undefined,
    });
  } else if (command.type === "throw_dragon_bile") {
    events.push({
      kind: "hit",
      vfxId: "dragon_bile_splash",
      attackerId: activeCharId,
      targetZoneId: command.targetZoneId,
    });
  } else if (command.type === "ignite_dragon_fire") {
    const victims = beforeMatch.enemies.filter(
      (e) => e.health > 0 && e.zoneId === command.targetZoneId,
    );
    const totalXp = victims.reduce(
      (sum, e) => sum + (beforeMatch.enemyDefinitions[e.typeId]?.rewardXp ?? 1),
      0,
    );
    const hadAbomination = victims.some((e) => normalizeZombieClass(e.typeId) === "abomination");
    events.push({
      kind: "kill",
      vfxId: "dragon_fire_inferno",
      deathVfxId: hadAbomination ? "death_abomination" : victims.length > 0 ? "death_fire" : undefined,
      attackerId: activeCharId,
      targetZoneId: command.targetZoneId,
      zombieClass: hadAbomination ? "abomination" : "walker",
      xp: totalXp > 0 ? totalXp : undefined,
      badgeText: totalXp > 0 ? `FOGO DE DRAGÃO · +${totalXp} XP` : "FOGO DE DRAGÃO!",
      badgeTone: "crit",
    });
  } else if (command.type === "open_door" && result.doorAttempt?.opened === true) {
    events.push({
      kind: "door",
      vfxId: "door_breach",
      doorId: result.doorAttempt.doorId,
    });
    if (options?.deferWave !== true) {
      const spawnZones = [...new Set(result.doorAttempt.spawnedEnemies.map((e) => e.zoneId))];
      if (spawnZones.length > 0) {
        const hasNecro = result.doorAttempt.spawnedEnemies.some(
          (e) => normalizeZombieClass(e.typeId) === "necromancer",
        );
        events.push({
          kind: "wave",
          vfxId: hasNecro ? "necromancer_summon" : "necromancer_summon",
          waveZones: spawnZones,
        });
      }
    }
  }

  // Round resolution enemy attacks (shield blocks vs survivor wounds) & waves
  if (result.roundResolution) {
    for (const atk of result.roundResolution.enemyAttacks) {
      if (atk.blockedByArmor === true) {
        events.push({
          kind: "hit",
          vfxId: "defense_shield_block",
          targetSurvivorId: atk.targetSurvivorId,
          targetZoneId: atk.zoneId,
          badgeText: "BLOQUEADO!",
          badgeTone: "block",
        });
      } else if (atk.damageApplied > 0) {
        events.push({
          kind: "hit",
          vfxId: "survivor_wound",
          targetSurvivorId: atk.targetSurvivorId,
          targetZoneId: atk.zoneId,
          badgeText: `-${atk.damageApplied} PV`,
          badgeTone: "miss",
        });
      }
    }

    if (options?.deferWave !== true) {
      const spawnZones = [...new Set(result.roundResolution.spawnedEnemies.map((e) => e.zoneId))];
      if (spawnZones.length > 0) {
        events.push({
          kind: "wave",
          vfxId: "necromancer_summon",
          waveZones: spawnZones,
        });
      }
    }
  }

  appendLevelUpEvents(beforeMatch, afterMatch, events);
  return events;
}
