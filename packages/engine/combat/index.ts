export { COMBAT_ERROR_CODES } from "./errors.ts";
export type { CombatErrorCode } from "./errors.ts";

export type {
  AmmoCategory,
  ArmorSaveChoiceMode,
  AttackCommand,
  AttackKind,
  AttackResult,
  CastEnchantmentInput,
  CastEnchantmentResult,
  CombatAttacker,
  CombatEnemy,
  CombatEvent,
  CombatState,
  CombatZoneEnemy,
  CombatZoneSurvivor,
  DragonBileToken,
  EffectiveArmorSaveMode,
  EnchantmentEffect,
  EnchantmentId,
  EndPhaseReloadResult,
  FriendlyFireAllocation,
  HitAllocation,
  PlaceDragonBileOptions,
  PlaceDragonBileResult,
  ReloadWeaponsResult,
  ReloadableWeaponState,
  ResolveArmorSaveInput,
  ResolveArmorSaveResult,
  ResolveCombatAttackInput,
  ResolveCombatAttackResult,
  ResolveDragonFireInput,
  ResolveDragonFireResult,
  WeaponModeProfile,
  WeaponProfile,
  ZombieCategory,
} from "./types.ts";

export { resolveAttack, validateAttack } from "./combat.ts";

export {
  BLACK_PLAGUE_WEAPON_PROFILES,
  calculateAttackDice,
  getZombieTargetingPriority,
  resolveCombatAttack,
  sortEnemiesByTargetingPriority,
} from "./zone-combat.ts";

export { buildWeaponItemMetadata } from "./weaponProfiles.ts";

export {
  canFireWeapon,
  isDaggerWeapon,
  isDualWeaponPair,
  markWeaponsUnloaded,
  reloadAllWeaponsEndPhase,
  reloadWeapons,
} from "./reload.ts";

export { resolveArmorSave } from "./armor.ts";

export { placeDragonBileToken, resolveDragonFireIgnition } from "./dragon-fire.ts";

export { castEnchantment } from "./enchantments.ts";
