import { COMBAT_ERROR_CODES } from "./errors.ts";
/* oxlint-disable max-lines-per-function -- rotina de recarga com múltiplos modos e ações livres */
import type {
  AttackKind,
  EndPhaseReloadResult,
  ReloadWeaponsResult,
  ReloadableWeaponState,
  WeaponProfile,
} from "./types.ts";

function normalizeKey(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function isDaggerWeapon(weapon: Pick<WeaponProfile, "id" | "cardId" | "name">): boolean {
  const cardId = normalizeKey(weapon.cardId);
  const id = normalizeKey(weapon.id);
  const name = normalizeKey(weapon.name);
  return (
    cardId === "dagger" ||
    id === "dagger" ||
    id.startsWith("dagger-") ||
    name === "dagger" ||
    name === "adaga"
  );
}

export function isDualWeaponPair(
  primary: Pick<WeaponProfile, "id" | "cardId" | "name" | "dual">,
  secondary: Pick<WeaponProfile, "id" | "cardId" | "name" | "dual">,
): boolean {
  const primaryDual = primary.dual ?? isDaggerWeapon(primary);
  const secondaryDual = secondary.dual ?? isDaggerWeapon(secondary);
  if (!primaryDual || !secondaryDual) {
    return false;
  }

  if (isDaggerWeapon(primary) && isDaggerWeapon(secondary)) {
    return true;
  }

  const primaryCard = normalizeKey(primary.cardId);
  const secondaryCard = normalizeKey(secondary.cardId);
  if (primaryCard && secondaryCard) {
    return primaryCard === secondaryCard;
  }

  const primaryName = normalizeKey(primary.name);
  const secondaryName = normalizeKey(secondary.name);
  if (primaryName && secondaryName) {
    return primaryName === secondaryName;
  }

  return normalizeKey(primary.id) === normalizeKey(secondary.id);
}

/**
 * Verifica se uma arma pode disparar no estado atual de recarga.
 * Em modo Melee (ex.: Orcish Crossbow), a recarga não bloqueia o ataque.
 */
export function canFireWeapon(
  weaponState: Pick<ReloadableWeaponState, "reloadRequired" | "unloaded">,
  attackMode?: AttackKind,
): boolean {
  if (attackMode === "melee") {
    return true;
  }
  return !(weaponState.reloadRequired && weaponState.unloaded);
}

/**
 * Marca armas com `reloadRequired: true` como descarregadas (`unloaded: true`) após disparo.
 */
export function markWeaponsUnloaded(
  weapons: readonly ReloadableWeaponState[],
  firedWeaponIds: readonly string[],
): readonly ReloadableWeaponState[] {
  const firedSet = new Set(firedWeaponIds);
  return weapons.map((weapon) => {
    if (!firedSet.has(weapon.instanceId) || !weapon.reloadRequired) {
      return weapon;
    }
    return {
      ...weapon,
      unloaded: true,
    };
  });
}

/**
 * Recarrega 1 arma recarregável ou um par Dual idêntico (ex.: 2x Hand Crossbow)
 * em uma única ação (1 AP).
 */
export function reloadWeapons(
  weapons: readonly ReloadableWeaponState[],
  targetWeaponIds: readonly string[],
): ReloadWeaponsResult {
  const uniqueIds = Array.from(new Set(targetWeaponIds));
  if (uniqueIds.length === 0) {
    return {
      ok: false,
      weapons,
      reloadedWeaponIds: [],
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.WEAPON_NOT_EQUIPPED,
      errorMessage: "Nenhuma arma informada para recarga.",
    };
  }

  if (uniqueIds.length > 2) {
    return {
      ok: false,
      weapons,
      reloadedWeaponIds: [],
      actionCost: 0,
      errorCode: COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
      errorMessage: "Uma ação de recarga só pode recarregar 1 arma ou 1 par Dual.",
    };
  }

  const targets: ReloadableWeaponState[] = [];
  for (const id of uniqueIds) {
    const found = weapons.find((weapon) => weapon.instanceId === id);
    if (!found) {
      return {
        ok: false,
        weapons,
        reloadedWeaponIds: [],
        actionCost: 0,
        errorCode: COMBAT_ERROR_CODES.WEAPON_NOT_EQUIPPED,
        errorMessage: `Arma "${id}" não encontrada para recarga.`,
      };
    }
    if (!found.reloadRequired) {
      return {
        ok: false,
        weapons,
        reloadedWeaponIds: [],
        actionCost: 0,
        errorCode: COMBAT_ERROR_CODES.WEAPON_NOT_RELOADABLE,
        errorMessage: `Arma "${id}" não exige recarga.`,
      };
    }
    targets.push(found);
  }

  if (targets.length === 2) {
    const [first, second] = targets;
    const sameCard = normalizeKey(first.cardId) === normalizeKey(second.cardId);
    const bothDual = Boolean(first.dual) && Boolean(second.dual);
    const sameOwner =
      first.ownerSurvivorId === undefined ||
      second.ownerSurvivorId === undefined ||
      first.ownerSurvivorId === second.ownerSurvivorId;

    if (!sameCard || !bothDual || !sameOwner) {
      return {
        ok: false,
        weapons,
        reloadedWeaponIds: [],
        actionCost: 0,
        errorCode: COMBAT_ERROR_CODES.INVALID_DUAL_PAIR,
        errorMessage:
          "Recarga dupla em 1 ação exige duas armas idênticas com atributo Dual do mesmo sobrevivente.",
      };
    }
  }

  const targetSet = new Set(uniqueIds);
  const reloadedWeaponIds: string[] = [];
  const nextWeapons = weapons.map((weapon) => {
    if (!targetSet.has(weapon.instanceId)) {
      return weapon;
    }
    reloadedWeaponIds.push(weapon.instanceId);
    return {
      ...weapon,
      unloaded: false,
    };
  });

  return {
    ok: true,
    weapons: nextWeapons,
    reloadedWeaponIds,
    actionCost: 1,
  };
}

/**
 * Recarga gratuita na End Phase: recarrega todas as armas descarregadas.
 */
export function reloadAllWeaponsEndPhase(
  weapons: readonly ReloadableWeaponState[],
): EndPhaseReloadResult {
  const reloadedWeaponIds: string[] = [];
  const nextWeapons = weapons.map((weapon) => {
    if (!weapon.reloadRequired || !weapon.unloaded) {
      return weapon;
    }
    reloadedWeaponIds.push(weapon.instanceId);
    return {
      ...weapon,
      unloaded: false,
    };
  });

  return {
    weapons: nextWeapons,
    reloadedWeaponIds,
  };
}
