import type { CharacterState } from "../../../characters/index.ts";
import type { AttackKind, CombatZoneEnemy, CombatZoneSurvivor } from "../../../combat/index.ts";
import type { EnemyState } from "../../../enemies/index.ts";
import { compareIds, getDistance, hasLineOfSight, type ZoneId } from "../../../navigation/index.ts";
import { sortImmutable } from "../../sortHelper.ts";
import type { SoloCommand, SoloMatchState } from "../../types.ts";
import { isSurvivorEscaped } from "../stateSync.ts";
import {
  findReachableAttackMode,
  getArmorAndShieldInfo,
  type EquippedWeaponEntry,
} from "../weapons.ts";
import { toZombieCategory } from "./combatDragonHandlers.ts";

export interface SelectedAttackSetup {
  readonly primaryEntry: EquippedWeaponEntry;
  readonly resolvedMode?: AttackKind;
  readonly targetEnemy?: EnemyState;
  readonly targetZoneId?: ZoneId;
}

function selectByExplicitWeapon(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  activeChar: CharacterState,
  attackerZone: ZoneId,
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
  targetEnemy: EnemyState | undefined,
  targetZoneId: ZoneId | undefined,
): SelectedAttackSetup | { readonly errorCode: string; readonly message: string } {
  const primaryEntry = equippedWeaponPairs.find(
    (w) => w.profile.id === command.weaponId || w.instance.instanceId === command.weaponId,
  );
  if (primaryEntry === undefined) {
    return {
      errorCode: "NO_WEAPON_EQUIPPED",
      message: `Arma "${command.weaponId}" não está equipada nas mãos.`,
    };
  }
  let resolvedMode: AttackKind | undefined = command.attackMode;
  if (targetZoneId !== undefined && resolvedMode === undefined) {
    const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId);
    if (d !== null && Number.isFinite(d)) {
      resolvedMode =
        findReachableAttackMode(state, activeChar, primaryEntry, attackerZone, targetZoneId, d) ??
        undefined;
    }
  }
  return { primaryEntry, resolvedMode, targetEnemy, targetZoneId };
}

function selectAutoWeaponForZone(
  state: SoloMatchState,
  activeChar: CharacterState,
  attackerZone: ZoneId,
  targetZoneId: ZoneId,
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
  attackMode: AttackKind | undefined,
): { readonly primaryEntry: EquippedWeaponEntry; readonly resolvedMode?: AttackKind } {
  const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId);
  if (d !== null && Number.isFinite(d)) {
    for (const entry of equippedWeaponPairs) {
      const mode = findReachableAttackMode(
        state,
        activeChar,
        entry,
        attackerZone,
        targetZoneId,
        d,
        attackMode,
      );
      if (mode !== null) return { primaryEntry: entry, resolvedMode: mode };
    }
  }
  return { primaryEntry: equippedWeaponPairs[0], resolvedMode: attackMode };
}

function selectFirstReachableEnemy(
  state: SoloMatchState,
  activeChar: CharacterState,
  attackerZone: ZoneId,
  livingEnemies: readonly EnemyState[],
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
  attackMode: AttackKind | undefined,
): SelectedAttackSetup | null {
  for (const entry of equippedWeaponPairs) {
    for (const enemy of livingEnemies) {
      const d = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId);
      if (d === null || !Number.isFinite(d)) continue;
      const mode = findReachableAttackMode(
        state,
        activeChar,
        entry,
        attackerZone,
        enemy.zoneId,
        d,
        attackMode,
      );
      if (mode !== null) {
        return {
          primaryEntry: entry,
          resolvedMode: mode,
          targetEnemy: enemy,
          targetZoneId: enemy.zoneId,
        };
      }
    }
  }
  return null;
}

function selectAutoWeaponAndTarget(
  state: SoloMatchState,
  activeChar: CharacterState,
  attackerZone: ZoneId,
  livingEnemies: readonly EnemyState[],
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
  attackMode: AttackKind | undefined,
  targetEnemy: EnemyState | undefined,
  targetZoneId: ZoneId | undefined,
): SelectedAttackSetup {
  if (targetZoneId !== undefined) {
    const picked = selectAutoWeaponForZone(
      state,
      activeChar,
      attackerZone,
      targetZoneId,
      equippedWeaponPairs,
      attackMode,
    );
    return { ...picked, targetEnemy, targetZoneId };
  }
  return (
    selectFirstReachableEnemy(
      state,
      activeChar,
      attackerZone,
      livingEnemies,
      equippedWeaponPairs,
      attackMode,
    ) ?? {
      primaryEntry: equippedWeaponPairs[0],
      resolvedMode: attackMode,
      targetEnemy,
      targetZoneId,
    }
  );
}

export function selectWeaponAndTarget(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  activeChar: CharacterState,
  attackerZone: ZoneId,
  livingEnemies: readonly EnemyState[],
  equippedWeaponPairs: readonly EquippedWeaponEntry[],
): SelectedAttackSetup | { readonly errorCode: string; readonly message: string } {
  const hasEnemyId = command.targetEnemyId !== undefined && command.targetEnemyId.length > 0;
  const targetEnemy = hasEnemyId
    ? livingEnemies.find((e) => e.id === command.targetEnemyId)
    : undefined;
  const targetZoneId: ZoneId | undefined = command.targetZoneId ?? targetEnemy?.zoneId;

  if (command.weaponId !== undefined && command.weaponId.length > 0) {
    return selectByExplicitWeapon(
      state,
      command,
      activeChar,
      attackerZone,
      equippedWeaponPairs,
      targetEnemy,
      targetZoneId,
    );
  }
  return selectAutoWeaponAndTarget(
    state,
    activeChar,
    attackerZone,
    livingEnemies,
    equippedWeaponPairs,
    command.attackMode,
    targetEnemy,
    targetZoneId,
  );
}

export function resolveFallbackTarget(
  state: SoloMatchState,
  attackerZone: ZoneId,
  livingEnemies: readonly EnemyState[],
  primaryEntry: EquippedWeaponEntry,
  effectiveMode: AttackKind,
): EnemyState | undefined {
  const chosenWeapon = primaryEntry.profile;
  const activeModeProfile = chosenWeapon.profiles?.[effectiveMode];
  const minR = activeModeProfile?.minRange ?? chosenWeapon.minRange;
  const maxR = activeModeProfile?.maxRange ?? chosenWeapon.maxRange;
  const reqLoS = activeModeProfile?.requiresLineOfSight ?? chosenWeapon.requiresLineOfSight;
  return (
    livingEnemies.find((e) => {
      const d = getDistance(state.match.navigation.graph, attackerZone, e.zoneId);
      if (d === null || d < minR || d > maxR) return false;
      if (reqLoS === true && d > 0) {
        return hasLineOfSight(state.match.navigation.graph, attackerZone, e.zoneId, {
          maxRange: maxR,
        });
      }
      return true;
    }) ?? livingEnemies[0]
  );
}

export function buildZoneCombatParticipants(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "attack" }>,
  activeCharId: string,
  targetZoneId: ZoneId,
  enemiesInTargetZone: readonly EnemyState[],
): {
  readonly survivorsInTargetZone: CombatZoneSurvivor[];
  readonly zoneEnemiesInput: CombatZoneEnemy[];
} {
  const eligibleAllies = state.match.participants.filter((p) => {
    if (p.characterId === activeCharId) return false;
    const ch = state.match.characters[p.characterId];
    const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId;
    return (
      ch.health > 0 && !isSurvivorEscaped(state.match.mission, p.characterId) && z === targetZoneId
    );
  });
  const survivorsInTargetZone: CombatZoneSurvivor[] = sortImmutable(eligibleAllies, (a, b) =>
    compareIds(a.characterId, b.characterId),
  ).map((p) => {
    const ch = state.match.characters[p.characterId];
    const armorInfo = getArmorAndShieldInfo(
      state.match.inventories[p.characterId],
      state.match.equipmentDeck.definitions,
      ch,
    );
    return {
      id: p.characterId,
      armorTarget: armorInfo.armorTarget,
      shieldTarget: armorInfo.shieldTarget,
      hasShield: armorInfo.hasShield,
      ironHideBonus: armorInfo.ironHideBonus,
      armorSaveMode: command.armorSaveModeBySurvivor?.[p.characterId],
    };
  });
  const zoneEnemiesInput: CombatZoneEnemy[] = enemiesInTargetZone.map((e) => {
    const def = state.match.enemyDefinitions[e.typeId];
    return {
      id: e.id,
      category: toZombieCategory(e.typeId),
      minDamageToKill: def?.minDamageToKill ?? def?.armor ?? 1,
      rewardXp: def?.rewardXp ?? (e.typeId === "abomination" ? 5 : 1),
    };
  });
  return { survivorsInTargetZone, zoneEnemiesInput };
}
