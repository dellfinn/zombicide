import type { CharacterState } from "../../characters/index.ts";
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  type AttackKind,
  type ReloadableWeaponState,
} from "../../combat/index.ts";
import type { ItemDefinition, ItemInstance } from "../../equipment/index.ts";
import { hasLineOfSight, type ZoneId } from "../../navigation/index.ts";
import { DEFAULT_ITEM_DEFINITIONS } from "../../scenarios/index.ts";
import type { SoloMatchState } from "../types.ts";
import { getSurvivorCombatModifiers } from "../../characters/index.ts";
import type { EquippedWeaponEntry, ExtendedWeaponProfile } from "./weapons.ts";

export function resolveItemDef(
  state: SoloMatchState,
  definitionId: string,
): ItemDefinition | undefined {
  return (
    state.match.equipmentDeck.definitions[definitionId] ?? DEFAULT_ITEM_DEFINITIONS[definitionId]
  );
}

export function buildFallbackWeaponProfile(
  itemDef: ItemDefinition,
  meta: Readonly<Record<string, unknown>>,
  instanceId?: string,
): ExtendedWeaponProfile {
  const minRange = typeof meta.rangeMin === "number" ? meta.rangeMin : 0;
  const maxRange = typeof meta.rangeMax === "number" ? meta.rangeMax : 0;
  const dice = typeof meta.dice === "number" ? meta.dice : 1;
  const accuracy = typeof meta.accuracy === "number" ? meta.accuracy : 4;
  const damage = typeof meta.damage === "number" ? meta.damage : 1;
  const kind: AttackKind =
    itemDef.category === "spell" ? "magic" : maxRange > 0 ? "ranged" : "melee";
  const ammoCategory =
    meta.ammoType === "bow" ? "arrows" : meta.ammoType === "crossbow" ? "bolts" : undefined;

  return {
    id: itemDef.id,
    ...(instanceId !== undefined && instanceId.length > 0 ? { instanceId } : {}),
    cardId: itemDef.id,
    name: itemDef.name,
    kind,
    minRange,
    maxRange,
    dice,
    accuracy,
    damage,
    actionCost: 1,
    requiresLineOfSight: maxRange > 0,
    noisy: Boolean(itemDef.noisy),
    dual: Boolean(meta.dual),
    reloadRequired: Boolean(meta.reloadRequired),
    ...(ammoCategory !== undefined ? { ammoCategory } : {}),
    meleeBonusDice: typeof meta.meleeBonusDice === "number" ? meta.meleeBonusDice : 0,
    ...(typeof meta.meleeBonusDice === "number" && meta.meleeBonusDice !== 0
      ? { meleePartnerDiceBonus: meta.meleeBonusDice }
      : {}),
  };
}

function getCandidateAttackModes(
  profile: ExtendedWeaponProfile,
  requestedMode?: AttackKind,
): AttackKind[] {
  if (requestedMode !== undefined) return [requestedMode];
  if (profile.profiles === undefined) return [profile.kind];
  const extraModes: AttackKind[] = [];
  for (const mode of ["melee", "ranged", "magic"] as const) {
    if (mode !== profile.kind && profile.profiles[mode] !== undefined) {
      extraModes.push(mode);
    }
  }
  return [profile.kind, ...extraModes];
}

function isModeReachable(
  state: SoloMatchState,
  survivor: CharacterState | undefined,
  profile: ExtendedWeaponProfile,
  mode: AttackKind,
  isUnloaded: boolean,
  attackerZone: ZoneId,
  targetZoneId: ZoneId,
  distance: number,
): boolean {
  const modeProfile = profile.profiles?.[mode];
  if (profile.profiles !== undefined && modeProfile === undefined && mode !== profile.kind) {
    return false;
  }
  const modeReloadRequired =
    mode === "melee" && profile.profiles?.melee !== undefined
      ? false
      : Boolean(profile.reloadRequired);
  if (isUnloaded && modeReloadRequired) return false;

  const baseMinRange = modeProfile?.minRange ?? profile.minRange;
  const baseMaxRange = modeProfile?.maxRange ?? profile.maxRange;
  const requiresLoS = modeProfile?.requiresLineOfSight ?? profile.requiresLineOfSight;
  const combatMods =
    survivor !== undefined
      ? getSurvivorCombatModifiers(survivor, {
          actionType: mode,
          range: distance,
          baseMinRange,
          baseMaxRange,
        })
      : null;

  const effectiveMinRange = combatMods?.allowRangeZeroOverride === true ? 0 : baseMinRange;
  const effectiveMaxRange = baseMaxRange + (combatMods?.maxRangeBonus ?? 0);
  if (distance < effectiveMinRange || distance > effectiveMaxRange) return false;
  if (requiresLoS === true && distance > 0) {
    return hasLineOfSight(state.match.navigation.graph, attackerZone, targetZoneId, {
      maxRange: effectiveMaxRange,
    });
  }
  return true;
}

export function findReachableAttackMode(
  state: SoloMatchState,
  survivor: CharacterState | undefined,
  entry: EquippedWeaponEntry,
  attackerZone: ZoneId,
  targetZoneId: ZoneId,
  distance: number,
  requestedMode?: AttackKind,
): AttackKind | null {
  const isUnloaded = state.unloadedWeaponIds.includes(entry.instance.instanceId);
  for (const mode of getCandidateAttackModes(entry.profile, requestedMode)) {
    if (
      isModeReachable(
        state,
        survivor,
        entry.profile,
        mode,
        isUnloaded,
        attackerZone,
        targetZoneId,
        distance,
      )
    ) {
      return mode;
    }
  }
  return null;
}

export function buildReloadableWeaponsList(state: SoloMatchState): ReloadableWeaponState[] {
  const unloadedSet = new Set(state.unloadedWeaponIds);
  const list: ReloadableWeaponState[] = [];
  for (const [charId, inv] of Object.entries(state.match.inventories)) {
    const allItems: ItemInstance[] = [
      ...inv.hands,
      ...inv.backpack,
      ...(inv.armor !== null ? [inv.armor] : []),
    ];
    for (const item of allItems) {
      const def = resolveItemDef(state, item.definitionId);
      const meta: Readonly<Record<string, unknown>> = def?.metadata ?? {};
      const canonical = BLACK_PLAGUE_WEAPON_PROFILES[item.definitionId];
      const reloadRequired = Boolean(canonical?.reloadRequired ?? meta.reloadRequired);
      if (!reloadRequired && !unloadedSet.has(item.instanceId)) continue;
      list.push({
        instanceId: item.instanceId,
        cardId: item.definitionId,
        name: def?.name ?? item.definitionId,
        reloadRequired,
        unloaded: unloadedSet.has(item.instanceId),
        dual: Boolean(canonical?.dual ?? meta.dual),
        ownerSurvivorId: charId,
      });
    }
  }
  return list;
}
