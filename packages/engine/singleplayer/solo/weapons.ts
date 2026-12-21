import { getSurvivorDefenseModifiers, type CharacterState } from "../../characters/index.ts";
import { BLACK_PLAGUE_WEAPON_PROFILES, type WeaponProfile } from "../../combat/index.ts";
import type { ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import type { BodySlotContext, InventoryState } from "../../inventory/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../scenarios/index.ts";
import type { SoloMatchState } from "../types.ts";
import {
  buildFallbackWeaponProfile,
  buildReloadableWeaponsList,
  findReachableAttackMode,
  resolveItemDef,
} from "./weaponsHelpers.ts";

export { buildReloadableWeaponsList, findReachableAttackMode, resolveItemDef };

export interface DoorOpenerCapability {
  readonly itemId: string;
  readonly itemName: string;
  readonly mode: "auto" | "roll";
  readonly dice: number;
  readonly accuracy: number | null;
  readonly noisy: boolean;
}

export interface ExtendedWeaponProfile extends WeaponProfile {
  readonly noisy: boolean;
  readonly dual: boolean;
  readonly meleeBonusDice: number;
}

export interface EquippedWeaponEntry {
  readonly instance: ItemInstance;
  readonly profile: ExtendedWeaponProfile;
}

export interface ArmorAndShieldInfo {
  readonly armorTarget: number | null;
  readonly shieldTarget: number | null;
  readonly hasShield: boolean;
  readonly ironHideBonus: number;
}

export function getBodyContextForCharacter(
  state: SoloMatchState,
  characterId: string,
): BodySlotContext {
  const def = state.match.characterDefinitions[characterId];
  return {
    definitions: state.match.equipmentDeck.definitions,
    ...(def?.bodySlotEquipmentId !== undefined && def.bodySlotEquipmentId.length > 0
      ? { characterSpecialBodyItemId: def.bodySlotEquipmentId }
      : {}),
  };
}

export function toWeaponProfile(
  itemDef: ItemDefinition,
  instanceId?: string,
): ExtendedWeaponProfile | null {
  if (itemDef.category !== "weapon" && itemDef.category !== "spell") {
    return null;
  }
  const meta: Readonly<Record<string, unknown>> = itemDef.metadata ?? {};
  if (meta.enchantment === true) {
    return null;
  }

  const canonical = BLACK_PLAGUE_WEAPON_PROFILES[itemDef.id];
  if (canonical !== undefined) {
    const meleeBonusDice =
      typeof canonical.meleePartnerDiceBonus === "number"
        ? canonical.meleePartnerDiceBonus
        : typeof meta.meleeBonusDice === "number"
          ? meta.meleeBonusDice
          : 0;
    return {
      ...canonical,
      ...(instanceId !== undefined && instanceId.length > 0 ? { instanceId } : {}),
      cardId: itemDef.id,
      noisy: Boolean(canonical.noisy ?? itemDef.noisy),
      dual: Boolean(canonical.dual ?? meta.dual),
      meleeBonusDice,
    };
  }

  return buildFallbackWeaponProfile(itemDef, meta, instanceId);
}

export function getEquippedWeaponProfiles(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
  bodySlotWeaponId?: string,
): readonly ExtendedWeaponProfile[] {
  if (inventory === undefined) return [];
  const profiles: ExtendedWeaponProfile[] = [];
  const seen = new Set<string>();

  const inspect = (item: ItemInstance) => {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    if (def === undefined) return;
    const profile = toWeaponProfile(def, item.instanceId);
    if (profile !== null && !seen.has(profile.id)) {
      seen.add(profile.id);
      profiles.push(profile);
    }
  };

  for (const handItem of inventory.hands) {
    inspect(handItem);
  }
  if (
    inventory.armor !== null &&
    bodySlotWeaponId !== undefined &&
    bodySlotWeaponId.length > 0 &&
    inventory.armor.definitionId === bodySlotWeaponId
  ) {
    inspect(inventory.armor);
  }

  return profiles;
}

function isBetterDoorOpener(
  candidate: DoorOpenerCapability,
  best: DoorOpenerCapability | null,
): boolean {
  if (best === null) return true;
  if (candidate.mode === "auto" && best.mode === "roll") return true;
  if (candidate.mode === "roll" && best.mode === "roll" && candidate.dice > best.dice) return true;
  return (
    candidate.mode === best.mode && candidate.dice === best.dice && !candidate.noisy && best.noisy
  );
}

/**
 * Avalia os equipamentos nas mãos (e slot Body Three Hands) do sobrevivente conforme Zombicide: Black Plague.
 */
export function getBestDoorOpener(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
  bodySlotWeaponId?: string,
): DoorOpenerCapability | null {
  if (inventory === undefined) return null;
  let best: DoorOpenerCapability | null = null;
  const activeItems: ItemInstance[] = [...inventory.hands];
  if (
    inventory.armor !== null &&
    bodySlotWeaponId !== undefined &&
    bodySlotWeaponId.length > 0 &&
    inventory.armor.definitionId === bodySlotWeaponId
  ) {
    activeItems.push(inventory.armor);
  }

  for (const item of activeItems) {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};
    if (def === undefined || meta.opensDoor !== true) continue;

    const mode: "auto" | "roll" = meta.doorOpenMode === "auto" ? "auto" : "roll";
    const accuracy =
      mode === "roll" ? (typeof meta.doorAccuracy === "number" ? meta.doorAccuracy : 4) : null;
    const noisy = typeof meta.doorNoisy === "boolean" ? meta.doorNoisy : true;
    const baseDice = typeof meta.dice === "number" && meta.dice > 0 ? meta.dice : 1;
    const candidate: DoorOpenerCapability = {
      itemId: def.id,
      itemName: def.name,
      mode,
      dice: mode === "auto" ? 0 : baseDice,
      accuracy,
      noisy,
    };
    if (isBetterDoorOpener(candidate, best)) {
      best = candidate;
    }
  }
  return best;
}

export function getArmorAndShieldInfo(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>>,
  survivor: CharacterState,
): ArmorAndShieldInfo {
  let armorTarget: number | null = null;
  let shieldTarget: number | null = null;
  let hasShield = false;

  if (inventory?.armor !== undefined && inventory.armor !== null) {
    const def =
      definitions[inventory.armor.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[inventory.armor.definitionId];
    const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};
    if (typeof meta.armorRoll === "number") {
      if (meta.shieldReroll === true) {
        hasShield = true;
        shieldTarget = meta.armorRoll;
      } else {
        armorTarget = meta.armorRoll;
      }
    }
  }

  for (const item of inventory?.hands ?? []) {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};
    if (meta.shieldReroll === true) {
      hasShield = true;
      shieldTarget = typeof meta.armorRoll === "number" ? meta.armorRoll : 4;
    }
  }

  const defMods = getSurvivorDefenseModifiers(survivor, {
    hasEquippedArmor: armorTarget !== null,
    equippedArmorTarget: armorTarget,
  });

  return {
    armorTarget: armorTarget ?? defMods.baseArmorTarget,
    shieldTarget,
    hasShield,
    ironHideBonus: armorTarget !== null ? defMods.armorRollBonus : 0,
  };
}

export function getEquippedWeaponEntries(
  state: SoloMatchState,
  characterId: string,
): readonly EquippedWeaponEntry[] {
  const inv = state.match.inventories[characterId];
  if (inv === undefined) return [];
  const def = state.match.characterDefinitions[characterId];
  const activeItems: ItemInstance[] = [...inv.hands];
  if (
    inv.armor !== null &&
    def?.bodySlotEquipmentId !== undefined &&
    def.bodySlotEquipmentId.length > 0 &&
    inv.armor.definitionId === def.bodySlotEquipmentId
  ) {
    activeItems.push(inv.armor);
  }

  const entries: EquippedWeaponEntry[] = [];
  for (const item of activeItems) {
    const itemDef = resolveItemDef(state, item.definitionId);
    if (itemDef === undefined) continue;
    const profile = toWeaponProfile(itemDef, item.instanceId);
    if (profile !== null) {
      entries.push({ instance: item, profile });
    }
  }
  return entries;
}
