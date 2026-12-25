import type {
  SoloEnemyAttackRecord,
  SoloEnemyMoveRecord,
} from "../../../../../packages/engine/singleplayer/index.ts";
import {
  clusterMovementRecords,
  type MovementClusterOptions,
} from "./roundPresentationClusters.ts";
import type { RoundPresentationItem, ZombieMovementWave } from "./roundPresentationTypes.ts";

interface UnarmoredAttackGroup {
  zoneId: string;
  survivorName: string;
  attackCount: number;
  totalDamage: number;
  remainingHealth: number;
  armorIgnored: boolean;
}

function recordUnarmoredAttack(
  map: Map<string, UnarmoredAttackGroup>,
  atk: SoloEnemyAttackRecord,
  survivorName: string,
): void {
  const key = `${atk.zoneId}::${atk.targetSurvivorId}`;
  const prev = map.get(key);
  if (prev) {
    prev.attackCount += 1;
    prev.totalDamage += atk.damageApplied;
    prev.remainingHealth = Math.min(prev.remainingHealth, atk.remainingHealth);
    prev.armorIgnored = prev.armorIgnored || atk.armorIgnored === true;
    return;
  }
  map.set(key, {
    zoneId: atk.zoneId,
    survivorName,
    attackCount: 1,
    totalDamage: atk.damageApplied,
    remainingHealth: atk.remainingHealth,
    armorIgnored: atk.armorIgnored === true,
  });
}

export function appendAttackItems(
  items: RoundPresentationItem[],
  enemyAttacks: readonly SoloEnemyAttackRecord[],
  survivorNamesById: Readonly<Record<string, string>> | undefined,
  nextId: (prefix: string) => string,
): void {
  const unarmoredByKey = new Map<string, UnarmoredAttackGroup>();
  for (const atk of enemyAttacks) {
    const survivorName = survivorNamesById?.[atk.targetSurvivorId] ?? atk.targetSurvivorId;
    const hasArmorRoll =
      atk.armorIgnored !== true &&
      atk.armorThreshold !== null &&
      atk.armorThreshold !== undefined &&
      atk.armorRolls !== undefined &&
      atk.armorRolls.length > 0;
    if (hasArmorRoll) {
      items.push({
        id: nextId("armor"),
        kind: "armor_roll",
        zoneId: atk.zoneId,
        survivorName,
        armorTarget: atk.armorThreshold,
        rolls: atk.armorRolls,
        currentHealth: atk.remainingHealth + atk.damageApplied,
      });
    } else {
      recordUnarmoredAttack(unarmoredByKey, atk, survivorName);
    }
  }
  for (const group of unarmoredByKey.values()) {
    items.push({
      id: nextId("attack"),
      kind: "zombie_attack",
      ...group,
      killed: group.remainingHealth <= 0,
    });
  }
}

export function appendMovementItems(
  items: RoundPresentationItem[],
  enemyMoves: readonly SoloEnemyMoveRecord[],
  nextId: (prefix: string) => string,
  clusterOptions?: MovementClusterOptions,
): void {
  const allMoves = enemyMoves.filter((mv) => mv.fromZoneId !== mv.toZoneId);
  const firstActionMoves = allMoves.filter((mv) => mv.step !== "runner_second_action");
  const runnerSecondMoves = allMoves.filter((mv) => mv.step === "runner_second_action");
  const waveEntries: { wave: ZombieMovementWave; moves: readonly SoloEnemyMoveRecord[] }[] = [];
  if (firstActionMoves.length > 0)
    waveEntries.push({ wave: "first_action", moves: firstActionMoves });
  if (runnerSecondMoves.length > 0)
    waveEntries.push({ wave: "runner_second_action", moves: runnerSecondMoves });

  waveEntries.forEach((entry, waveIdx) => {
    const clusters = clusterMovementRecords(entry.moves, clusterOptions);
    clusters.forEach((cluster, clusterIdx) => {
      items.push({
        id: nextId(entry.wave === "runner_second_action" ? "move-runner" : "move-horde"),
        kind: "zombie_movement",
        wave: entry.wave,
        waveIndex: waveIdx + 1,
        waveTotal: waveEntries.length,
        clusterIndex: clusterIdx + 1,
        clusterTotal: clusters.length,
        zoneId: cluster.moves[0].toZoneId,
        involvedZoneIds: cluster.involvedZoneIds,
        moves: cluster.moves,
      });
    });
  });
}
