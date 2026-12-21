import { getSurvivorCombatModifiers, type CharacterState } from "../../characters/index.ts";
import type { AttackKind } from "../../combat/index.ts";
import type { ItemInstance } from "../../equipment/index.ts";
import {
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
  type ZoneId,
} from "../../navigation/index.ts";
import { DEFAULT_ITEM_DEFINITIONS, type PlayableMatchState } from "../../scenarios/index.ts";
import { toWeaponProfile, type EquippedWeaponEntry } from "./weapons.ts";

function collectActiveWeaponEntries(
  match: PlayableMatchState,
  characterId: string,
): EquippedWeaponEntry[] {
  const inv = match.inventories[characterId];
  if (inv === undefined) return [];
  const def = match.characterDefinitions[characterId];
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
    const itemDef =
      match.equipmentDeck.definitions[item.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    if (itemDef === undefined) continue;
    const profile = toWeaponProfile(itemDef, item.instanceId);
    if (profile !== null) entries.push({ instance: item, profile });
  }
  return entries;
}

function canWeaponEntryReachZone(params: {
  readonly match: PlayableMatchState;
  readonly survivor: CharacterState;
  readonly entry: EquippedWeaponEntry;
  readonly originZone: ZoneId;
  readonly enemyZone: ZoneId;
  readonly dist: number;
  readonly allowedModes: readonly AttackKind[];
  readonly isUnloaded: boolean;
}): boolean {
  const { match, survivor, entry, originZone, enemyZone, dist, allowedModes, isUnloaded } = params;
  const { profile } = entry;
  for (const mode of allowedModes) {
    const modeProfile = profile.profiles?.[mode];
    if (profile.profiles !== undefined) {
      if (modeProfile === undefined && mode !== profile.kind) continue;
    } else if (profile.kind !== mode) {
      continue;
    }
    const modeReloadRequired =
      mode === "melee" && profile.profiles?.melee !== undefined
        ? false
        : Boolean(profile.reloadRequired);
    if (isUnloaded && modeReloadRequired) continue;

    const baseMinRange = modeProfile?.minRange ?? profile.minRange;
    const baseMaxRange = modeProfile?.maxRange ?? profile.maxRange;
    const requiresLoS = modeProfile?.requiresLineOfSight ?? profile.requiresLineOfSight;
    const combatMods = getSurvivorCombatModifiers(survivor, {
      actionType: mode,
      range: dist,
      baseMinRange,
      baseMaxRange,
    });
    const effectiveMinRange = combatMods.allowRangeZeroOverride ? 0 : baseMinRange;
    const effectiveMaxRange = baseMaxRange + combatMods.maxRangeBonus;
    if (dist < effectiveMinRange || dist > effectiveMaxRange) continue;
    if (
      requiresLoS === true &&
      dist > 0 &&
      !hasLineOfSight(match.navigation.graph, originZone, enemyZone, {
        maxRange: effectiveMaxRange,
      })
    ) {
      continue;
    }
    return true;
  }
  return false;
}

export function hasReachableAttackForModes(
  match: PlayableMatchState,
  survivor: CharacterState,
  characterId: string,
  originZone: ZoneId,
  allowedModes: readonly AttackKind[],
  unloadedWeaponIds: readonly string[],
): boolean {
  const weaponEntries = collectActiveWeaponEntries(match, characterId);
  const livingEnemies = match.enemies.filter((enemy) => enemy.health > 0);
  if (weaponEntries.length === 0 || livingEnemies.length === 0) return false;
  const unloadedSet = new Set(unloadedWeaponIds);

  for (const enemy of livingEnemies) {
    const dist = getDistance(match.navigation.graph, originZone, enemy.zoneId);
    if (dist === null || !Number.isFinite(dist)) continue;
    for (const entry of weaponEntries) {
      if (
        canWeaponEntryReachZone({
          match,
          survivor,
          entry,
          originZone,
          enemyZone: enemy.zoneId,
          dist,
          allowedModes,
          isUnloaded: unloadedSet.has(entry.instance.instanceId),
        })
      ) {
        return true;
      }
    }
  }
  return false;
}

function hasHealingTargetInRange(match: PlayableMatchState, originZone: ZoneId): boolean {
  return match.participants.some((p) => {
    const ch = match.characters[p.characterId];
    if (ch === undefined || ch.health <= 0 || ch.health >= ch.maxHealth) return false;
    const targetZone = match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId;
    if (targetZone.length === 0) return false;
    const dist = getDistance(match.navigation.graph, originZone, targetZone);
    if (dist === null || dist > 1) return false;
    return (
      targetZone === originZone ||
      hasLineOfSight(match.navigation.graph, originZone, targetZone, { maxRange: 1 })
    );
  });
}

function hasRepulseTargetInRange(match: PlayableMatchState, originZone: ZoneId): boolean {
  const zombieZones = new Set(match.enemies.filter((e) => e.health > 0).map((e) => e.zoneId));
  for (const targetZone of zombieZones) {
    const dist = getDistance(match.navigation.graph, originZone, targetZone);
    if (dist === null || dist > 1) continue;
    if (
      targetZone !== originZone &&
      !hasLineOfSight(match.navigation.graph, originZone, targetZone, { maxRange: 1 })
    ) {
      continue;
    }
    if (getAccessibleZones(match.navigation.graph, targetZone).length > 0) return true;
  }
  return false;
}

export function hasCastableEnchantmentInHands(
  match: PlayableMatchState,
  characterId: string,
  originZone: ZoneId,
  castCopyIdsThisTurn: readonly string[],
): boolean {
  const inv = match.inventories[characterId];
  if (inv === undefined || inv.hands.length === 0) return false;
  const castSet = new Set(castCopyIdsThisTurn);
  for (const item of inv.hands) {
    if (castSet.has(item.instanceId)) continue;
    const itemDef =
      match.equipmentDeck.definitions[item.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[item.definitionId];
    if (itemDef?.category !== "spell") continue;
    const meta: Readonly<Record<string, unknown>> = itemDef.metadata ?? {};
    if (meta.enchantment !== true) continue;
    if (itemDef.id === "healing") {
      if (hasHealingTargetInRange(match, originZone)) return true;
      continue;
    }
    if (itemDef.id === "repulse") {
      if (hasRepulseTargetInRange(match, originZone)) return true;
      continue;
    }
    return true;
  }
  return false;
}
