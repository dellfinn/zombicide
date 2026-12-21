import { rollSingleDie } from "../random/index.ts";
import { resolveArmorSave } from "./armor.ts";
import { COMBAT_ERROR_CODES, type CombatErrorCode } from "./errors.ts";
import { canFireWeapon, isDaggerWeapon, isDualWeaponPair } from "./reload.ts";
import { selectHitTargetIndex } from "./targeting.ts";
import type {
  AttackKind,
  CombatZoneEnemy,
  CombatZoneSurvivor,
  FriendlyFireAllocation,
  HitAllocation,
  ResolveCombatAttackInput,
  ResolveCombatAttackResult,
  WeaponModeProfile,
} from "./types.ts";
import {
  DEFAULT_MIN_DAMAGE_BY_CATEGORY,
  DEFAULT_XP_BY_CATEGORY,
  resolveActiveWeaponMode,
} from "./weaponProfiles.ts";

export interface ValidatedZoneAttack {
  readonly ok: true;
  readonly activeMode: WeaponModeProfile;
  readonly isDualAttack: boolean;
  readonly secondaryMode: WeaponModeProfile | null;
}

export interface RejectedZoneAttack {
  readonly ok: false;
  readonly result: ResolveCombatAttackResult;
}

export function rejectZoneAttack(
  input: ResolveCombatAttackInput,
  attackKind: AttackKind,
  errorCode: CombatErrorCode,
  errorMessage: string,
): ResolveCombatAttackResult {
  return {
    ok: false,
    targetZoneId: input.targetZoneId,
    attackKind,
    isDualAttack: false,
    diceRolled: 0,
    initialRolls: [],
    ammoRerollUsed: false,
    ammoRerollRolls: [],
    totalHits: 0,
    totalMisses: 0,
    hitsApplied: [],
    killedEnemyIds: [],
    survivingEnemyIds: input.enemiesInZone.map((enemy) => enemy.id),
    xpGained: 0,
    friendlyFire: [],
    unloaded: Boolean(input.weaponUnloaded),
    unloadedWeaponIds: [],
    noiseGenerated: false,
    errorCode,
    errorMessage,
  };
}

export function validateZoneAttack(
  input: ResolveCombatAttackInput,
): ValidatedZoneAttack | RejectedZoneAttack {
  const activeMode = resolveActiveWeaponMode(input.weapon, input.attackMode);
  if (!activeMode) {
    return {
      ok: false,
      result: rejectZoneAttack(
        input,
        input.attackMode ?? input.weapon.kind,
        COMBAT_ERROR_CODES.INVALID_ATTACK_MODE,
        `Arma "${input.weapon.name}" não suporta o modo "${input.attackMode}".`,
      ),
    };
  }

  let isDualAttack = false;
  let secondaryMode: WeaponModeProfile | null = null;

  if (input.secondaryWeapon) {
    if (isDualWeaponPair(input.weapon, input.secondaryWeapon)) {
      secondaryMode = resolveActiveWeaponMode(input.secondaryWeapon, input.attackMode);
      if (!secondaryMode || secondaryMode.kind !== activeMode.kind) {
        return {
          ok: false,
          result: rejectZoneAttack(
            input,
            activeMode.kind,
            COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
            `A arma secundária "${input.secondaryWeapon.name}" não suporta o mesmo modo de ataque.`,
          ),
        };
      }
      isDualAttack = true;
    } else if (!(activeMode.kind === "melee" && isDaggerWeapon(input.secondaryWeapon))) {
      return {
        ok: false,
        result: rejectZoneAttack(
          input,
          activeMode.kind,
          COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
          `Armas "${input.weapon.name}" e "${input.secondaryWeapon.name}" não formam um par Dual válido.`,
        ),
      };
    }
  }

  if (
    !canFireWeapon(
      {
        reloadRequired: Boolean(activeMode.reloadRequired),
        unloaded: Boolean(input.weaponUnloaded),
      },
      activeMode.kind,
    )
  ) {
    return {
      ok: false,
      result: rejectZoneAttack(
        input,
        activeMode.kind,
        COMBAT_ERROR_CODES.WEAPON_UNLOADED,
        `Arma "${input.weapon.name}" está descarregada e precisa ser recarregada antes de disparar.`,
      ),
    };
  }

  if (
    isDualAttack &&
    secondaryMode &&
    !canFireWeapon(
      {
        reloadRequired: Boolean(secondaryMode.reloadRequired),
        unloaded: Boolean(input.secondaryWeaponUnloaded),
      },
      secondaryMode.kind,
    )
  ) {
    return {
      ok: false,
      result: rejectZoneAttack(
        input,
        activeMode.kind,
        COMBAT_ERROR_CODES.WEAPON_UNLOADED,
        `Arma secundária "${input.secondaryWeapon!.name}" está descarregada e precisa ser recarregada.`,
      ),
    };
  }

  if (
    input.distance !== undefined &&
    (!Number.isFinite(input.distance) ||
      input.distance < activeMode.minRange ||
      input.distance > activeMode.maxRange)
  ) {
    return {
      ok: false,
      result: rejectZoneAttack(
        input,
        activeMode.kind,
        COMBAT_ERROR_CODES.OUT_OF_RANGE,
        `Zona alvo "${input.targetZoneId}" está fora do alcance da arma "${input.weapon.name}" (${activeMode.minRange}–${activeMode.maxRange}).`,
      ),
    };
  }

  const requiresLoS = activeMode.requiresLineOfSight ?? activeMode.kind !== "melee";
  if (requiresLoS && input.hasLineOfSight === false) {
    return {
      ok: false,
      result: rejectZoneAttack(
        input,
        activeMode.kind,
        COMBAT_ERROR_CODES.NO_LINE_OF_SIGHT,
        `Sem linha de visão para a zona "${input.targetZoneId}".`,
      ),
    };
  }

  return { ok: true, activeMode, isDualAttack, secondaryMode };
}

export interface AttackRollResolution {
  readonly initialRolls: number[];
  readonly ammoRerollUsed: boolean;
  readonly ammoRerollRolls: number[];
  readonly totalHits: number;
  readonly totalMisses: number;
}

export function rollAttackDiceAndAmmoReroll(
  diceCount: number,
  activeMode: WeaponModeProfile,
  input: ResolveCombatAttackInput,
): AttackRollResolution {
  const accuracy = activeMode.accuracy;
  const accuracyModifier = input.accuracyModifier ?? 0;

  const initialRolls: number[] = [];
  let initialHits = 0;
  let initialMisses = 0;

  for (let i = 0; i < diceCount; i++) {
    let raw = rollSingleDie(6, input.rng);
    if (activeMode.rerollOnes === true && raw === 1) {
      raw = rollSingleDie(6, input.rng);
    }
    initialRolls.push(raw);
    if (raw + accuracyModifier >= accuracy) {
      initialHits++;
    } else {
      initialMisses++;
    }
  }

  const ammoRerollRolls: number[] = [];
  let ammoRerollUsed = false;
  let rerollHits = 0;

  if (input.ammoRerollAvailable === true && initialMisses > 0) {
    ammoRerollUsed = true;
    for (let i = 0; i < initialMisses; i++) {
      const raw = rollSingleDie(6, input.rng);
      ammoRerollRolls.push(raw);
      if (raw + accuracyModifier >= accuracy) {
        rerollHits++;
      }
    }
  }

  const totalHits = initialHits + rerollHits;
  const totalMisses = diceCount - totalHits;
  return { initialRolls, ammoRerollUsed, ammoRerollRolls, totalHits, totalMisses };
}

export interface HitAllocationSummary {
  readonly hitsApplied: HitAllocation[];
  readonly killedEnemyIds: string[];
  readonly survivingEnemyIds: string[];
  readonly xpGained: number;
}

export function allocateHitsToEnemies(
  orderedEnemies: CombatZoneEnemy[],
  totalHits: number,
  attackKind: AttackKind,
  effectiveDamage: number,
): HitAllocationSummary {
  const remainingEnemies = [...orderedEnemies];
  const hitsApplied: HitAllocation[] = [];
  const killedEnemyIds: string[] = [];
  let xpGained = 0;

  for (let hitIndex = 0; hitIndex < totalHits; hitIndex++) {
    if (remainingEnemies.length === 0) {
      break;
    }

    const targetIndex = selectHitTargetIndex(remainingEnemies, attackKind, effectiveDamage);
    const target = remainingEnemies[targetIndex];
    const minDamage = target.minDamageToKill ?? DEFAULT_MIN_DAMAGE_BY_CATEGORY[target.category];
    const rewardXp = target.rewardXp ?? DEFAULT_XP_BY_CATEGORY[target.category];

    if (effectiveDamage >= minDamage) {
      hitsApplied.push({
        enemyId: target.id,
        category: target.category,
        damageDealt: effectiveDamage,
        killed: true,
        wasted: false,
        rewardXp,
      });
      killedEnemyIds.push(target.id);
      xpGained += rewardXp;
      remainingEnemies.splice(targetIndex, 1);
    } else {
      hitsApplied.push({
        enemyId: target.id,
        category: target.category,
        damageDealt: 0,
        killed: false,
        wasted: true,
        rewardXp: 0,
      });
    }
  }

  return {
    hitsApplied,
    killedEnemyIds,
    survivingEnemyIds: remainingEnemies.map((enemy) => enemy.id),
    xpGained,
  };
}

export function resolveFriendlyFireAllocations(
  input: ResolveCombatAttackInput,
  attackKind: AttackKind,
  totalMisses: number,
  effectiveDamage: number,
): FriendlyFireAllocation[] {
  if (attackKind === "melee" || totalMisses <= 0) {
    return [];
  }

  const eligibleSurvivors = (input.survivorsInZone ?? []).filter(
    (survivor) => survivor.id !== input.attackerId,
  );
  if (eligibleSurvivors.length === 0) {
    return [];
  }

  const survivorMap = new Map<string, CombatZoneSurvivor>(
    eligibleSurvivors.map((survivor) => [survivor.id, survivor]),
  );

  const requestedOrder = (input.friendlyFireTargetOrder ?? []).filter((id) => survivorMap.has(id));
  const allocationOrder =
    requestedOrder.length > 0 ? requestedOrder : eligibleSurvivors.map((survivor) => survivor.id);

  const hitCountBySurvivor = new Map<string, number>();
  const orderedSurvivorIds: string[] = [];

  for (let i = 0; i < totalMisses; i++) {
    const targetSurvivorId = allocationOrder[i % allocationOrder.length];
    if (!hitCountBySurvivor.has(targetSurvivorId)) {
      orderedSurvivorIds.push(targetSurvivorId);
    }
    hitCountBySurvivor.set(targetSurvivorId, (hitCountBySurvivor.get(targetSurvivorId) ?? 0) + 1);
  }

  const friendlyFire: FriendlyFireAllocation[] = [];
  for (const survivorId of orderedSurvivorIds) {
    const hits = hitCountBySurvivor.get(survivorId) ?? 0;
    const survivor = survivorMap.get(survivorId)!;
    const armorSave =
      input.resolveFriendlyFireArmorSaves === true
        ? resolveArmorSave({
            wounds: hits,
            armorTarget: survivor.armorTarget,
            shieldTarget: survivor.shieldTarget,
            hasShield: survivor.hasShield,
            mode: survivor.armorSaveMode,
            ironHideBonus: survivor.ironHideBonus,
            rng: input.rng,
          })
        : undefined;

    friendlyFire.push({
      survivorId,
      hits,
      wounds: hits,
      weaponDamagePerHit: effectiveDamage,
      ...(armorSave ? { armorSave } : {}),
    });
  }

  return friendlyFire;
}

export function collectUnloadedWeaponIds(
  input: ResolveCombatAttackInput,
  activeMode: WeaponModeProfile,
  isDualAttack: boolean,
  secondaryMode: WeaponModeProfile | null,
): string[] {
  const unloadedWeaponIds: string[] = [];
  if (activeMode.reloadRequired === true) {
    unloadedWeaponIds.push(input.weapon.instanceId ?? input.weapon.id);
  }
  if (isDualAttack && secondaryMode?.reloadRequired === true && input.secondaryWeapon) {
    unloadedWeaponIds.push(input.secondaryWeapon.instanceId ?? input.secondaryWeapon.id);
  }
  return unloadedWeaponIds;
}
