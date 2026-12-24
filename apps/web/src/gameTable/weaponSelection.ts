import type { AttackKind, WeaponProfile } from "../../../../packages/engine/combat/index.ts";

export interface CharacterWeaponPreference {
  readonly weaponInstanceId: string | null;
  readonly attackMode: AttackKind | null;
}

export type WeaponPreferencesByCharacter = Readonly<Record<string, CharacterWeaponPreference>>;

const EMPTY_WEAPON_PREFERENCE: CharacterWeaponPreference = {
  weaponInstanceId: null,
  attackMode: null,
};

export function getCharacterWeaponPreference(
  preferences: WeaponPreferencesByCharacter,
  characterId: string,
): CharacterWeaponPreference {
  return preferences[characterId] ?? EMPTY_WEAPON_PREFERENCE;
}

export function setCharacterWeaponPreference(
  preferences: WeaponPreferencesByCharacter,
  characterId: string,
  next: CharacterWeaponPreference,
): WeaponPreferencesByCharacter {
  return {
    ...preferences,
    [characterId]: next,
  };
}

export interface ActiveAttackWeaponResolution {
  readonly activeWeapon: WeaponProfile | null;
  readonly activeWeaponInstanceId: string | null;
  readonly activeAttackMode: AttackKind | null;
  readonly supportedModes: readonly AttackKind[];
  readonly isDualModeWeapon: boolean;
}

const MODE_ORDER: readonly AttackKind[] = ["melee", "ranged", "magic"];

export function getWeaponSupportedModes(weapon: WeaponProfile): readonly AttackKind[] {
  if (!weapon.profiles) {
    return [weapon.kind];
  }
  const modes = MODE_ORDER.filter((mode) => weapon.profiles?.[mode] !== undefined);
  return modes.length > 0 ? modes : [weapon.kind];
}

export function resolveActiveAttackWeapon(params: {
  readonly equippedWeapons: readonly WeaponProfile[];
  readonly selectedWeaponInstanceId: string | null;
  readonly selectedAttackMode: AttackKind | null;
}): ActiveAttackWeaponResolution {
  const { equippedWeapons, selectedWeaponInstanceId, selectedAttackMode } = params;
  if (equippedWeapons.length === 0) {
    return {
      activeWeapon: null,
      activeWeaponInstanceId: null,
      activeAttackMode: null,
      supportedModes: [],
      isDualModeWeapon: false,
    };
  }

  const matched =
    selectedWeaponInstanceId !== null && selectedWeaponInstanceId !== ""
      ? equippedWeapons.find(
          (weapon) =>
            weapon.instanceId === selectedWeaponInstanceId ||
            weapon.id === selectedWeaponInstanceId,
        )
      : undefined;

  const activeWeapon = matched ?? equippedWeapons[0];
  const supportedModes = getWeaponSupportedModes(activeWeapon);
  const activeAttackMode =
    selectedAttackMode !== null && supportedModes.includes(selectedAttackMode)
      ? selectedAttackMode
      : activeWeapon.kind;

  return {
    activeWeapon,
    activeWeaponInstanceId: activeWeapon.instanceId ?? activeWeapon.id,
    activeAttackMode,
    supportedModes,
    isDualModeWeapon: supportedModes.length > 1,
  };
}

export function getNextAttackMode(
  supportedModes: readonly AttackKind[],
  currentMode: AttackKind | null,
): AttackKind | null {
  if (supportedModes.length === 0) return null;
  if (supportedModes.length === 1) return supportedModes[0];
  const idx = currentMode !== null ? supportedModes.indexOf(currentMode) : -1;
  return supportedModes[(idx + 1) % supportedModes.length];
}

export function formatAttackModeBadge(mode: AttackKind): string {
  if (mode === "ranged") return "DIST.";
  if (mode === "magic") return "MAGIA";
  return "CORPO";
}
