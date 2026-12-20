import {
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  type CharacterState,
} from '../../characters/index.ts'
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  type AttackKind,
  type ReloadableWeaponState,
  type WeaponProfile,
} from '../../combat/index.ts'
import type { ItemDefinition, ItemInstance } from '../../equipment/index.ts'
import type { BodySlotContext, InventoryState } from '../../inventory/index.ts'
import { hasLineOfSight, type ZoneId } from '../../navigation/index.ts'
import { DEFAULT_ITEM_DEFINITIONS } from '../../scenarios/index.ts'
import type { SoloMatchState } from '../types.ts'

export interface DoorOpenerCapability {
  readonly itemId: string
  readonly itemName: string
  readonly mode: 'auto' | 'roll'
  readonly dice: number
  readonly accuracy: number | null
  readonly noisy: boolean
}

export interface ExtendedWeaponProfile extends WeaponProfile {
  readonly noisy: boolean
  readonly dual: boolean
  readonly meleeBonusDice: number
}

export interface EquippedWeaponEntry {
  readonly instance: ItemInstance
  readonly profile: ExtendedWeaponProfile
}

export interface ArmorAndShieldInfo {
  readonly armorTarget: number | null
  readonly shieldTarget: number | null
  readonly hasShield: boolean
  readonly ironHideBonus: number
}

export function resolveItemDef(
  state: SoloMatchState,
  definitionId: string,
): ItemDefinition | undefined {
  return state.match.equipmentDeck.definitions[definitionId] ?? DEFAULT_ITEM_DEFINITIONS[definitionId]
}

export function getBodyContextForCharacter(
  state: SoloMatchState,
  characterId: string,
): BodySlotContext {
  const def = state.match.characterDefinitions[characterId]
  return {
    definitions: state.match.equipmentDeck.definitions,
    ...(def?.bodySlotEquipmentId ? { characterSpecialBodyItemId: def.bodySlotEquipmentId } : {}),
  }
}

export function toWeaponProfile(
  itemDef: ItemDefinition,
  instanceId?: string,
): ExtendedWeaponProfile | null {
  if (itemDef.category !== 'weapon' && itemDef.category !== 'spell') {
    return null
  }
  const meta = (itemDef.metadata ?? {}) as Record<string, unknown>
  if (meta.enchantment === true) {
    return null
  }

  const canonical = BLACK_PLAGUE_WEAPON_PROFILES[itemDef.id]
  if (canonical) {
    return {
      ...canonical,
      ...(instanceId ? { instanceId } : {}),
      cardId: itemDef.id,
      noisy: Boolean(canonical.noisy ?? itemDef.noisy),
      dual: Boolean(canonical.dual ?? meta.dual),
      meleeBonusDice:
        typeof canonical.meleePartnerDiceBonus === 'number'
          ? canonical.meleePartnerDiceBonus
          : typeof meta.meleeBonusDice === 'number'
            ? meta.meleeBonusDice
            : 0,
    }
  }

  const minRange = typeof meta.rangeMin === 'number' ? meta.rangeMin : 0
  const maxRange = typeof meta.rangeMax === 'number' ? meta.rangeMax : 0
  const dice = typeof meta.dice === 'number' ? meta.dice : 1
  const accuracy = typeof meta.accuracy === 'number' ? meta.accuracy : 4
  const damage = typeof meta.damage === 'number' ? meta.damage : 1
  const kind: AttackKind =
    itemDef.category === 'spell' ? 'magic' : maxRange > 0 ? 'ranged' : 'melee'
  const ammoCategory =
    meta.ammoType === 'bow' ? 'arrows' : meta.ammoType === 'crossbow' ? 'bolts' : undefined

  return {
    id: itemDef.id,
    ...(instanceId ? { instanceId } : {}),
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
    ...(ammoCategory ? { ammoCategory } : {}),
    meleeBonusDice: typeof meta.meleeBonusDice === 'number' ? meta.meleeBonusDice : 0,
    ...(meta.meleeBonusDice ? { meleePartnerDiceBonus: Number(meta.meleeBonusDice) } : {}),
  }
}

export function getEquippedWeaponProfiles(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
  bodySlotWeaponId?: string,
): readonly ExtendedWeaponProfile[] {
  if (!inventory) return []
  const profiles: ExtendedWeaponProfile[] = []
  const seen = new Set<string>()

  const inspect = (item: ItemInstance) => {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    if (!def) return
    const profile = toWeaponProfile(def, item.instanceId)
    if (profile && !seen.has(profile.id)) {
      seen.add(profile.id)
      profiles.push(profile)
    }
  }

  for (const handItem of inventory.hands) {
    inspect(handItem)
  }
  // Regra Three Hands: arma especial no slot Body também pode ser usada normalmente
  if (inventory.armor && bodySlotWeaponId && inventory.armor.definitionId === bodySlotWeaponId) {
    inspect(inventory.armor)
  }

  return profiles
}

/**
 * Avalia os equipamentos nas mãos (e slot Body Three Hands) do sobrevivente conforme Zombicide: Black Plague:
 * - Machado / Martelo: abertura automática (`auto`), barulhenta.
 * - Espadas / Adaga: exige rolagem de `weapon.dice` dados 4+ (`roll`), silenciosa na Adaga e barulhenta nas Espadas.
 * - Arcos, Bestas, Feitiços e mãos vazias: não abrem portas (`null`).
 */
export function getBestDoorOpener(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>> = DEFAULT_ITEM_DEFINITIONS,
  bodySlotWeaponId?: string,
): DoorOpenerCapability | null {
  if (!inventory) return null
  let best: DoorOpenerCapability | null = null

  const activeItems: ItemInstance[] = [...inventory.hands]
  if (inventory.armor && bodySlotWeaponId && inventory.armor.definitionId === bodySlotWeaponId) {
    activeItems.push(inventory.armor)
  }

  for (const item of activeItems) {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    if (!def) continue
    const meta = (def.metadata ?? {}) as Record<string, unknown>
    if (meta.opensDoor !== true) continue

    const rawMode = meta.doorOpenMode
    const mode: 'auto' | 'roll' = rawMode === 'auto' ? 'auto' : 'roll'
    const accuracy =
      mode === 'roll' ? (typeof meta.doorAccuracy === 'number' ? meta.doorAccuracy : 4) : null
    const noisy = typeof meta.doorNoisy === 'boolean' ? meta.doorNoisy : true
    const baseDice = typeof meta.dice === 'number' && meta.dice > 0 ? meta.dice : 1

    const candidate: DoorOpenerCapability = {
      itemId: def.id,
      itemName: def.name,
      mode,
      dice: mode === 'auto' ? 0 : baseDice,
      accuracy,
      noisy,
    }

    if (
      best === null ||
      (candidate.mode === 'auto' && best.mode === 'roll') ||
      (candidate.mode === 'roll' && best.mode === 'roll' && candidate.dice > best.dice) ||
      (candidate.mode === best.mode && candidate.dice === best.dice && !candidate.noisy && best.noisy)
    ) {
      best = candidate
    }
  }

  return best
}

export function getArmorAndShieldInfo(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>>,
  survivor: CharacterState,
): ArmorAndShieldInfo {
  let armorTarget: number | null = null
  let shieldTarget: number | null = null
  let hasShield = false

  if (inventory?.armor) {
    const def =
      definitions[inventory.armor.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[inventory.armor.definitionId]
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    if (typeof meta.armorRoll === 'number') {
      if (meta.shieldReroll === true) {
        hasShield = true
        shieldTarget = meta.armorRoll
      } else {
        armorTarget = meta.armorRoll
      }
    }
  }

  for (const item of inventory?.hands ?? []) {
    const def = definitions[item.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    const meta = (def?.metadata ?? {}) as Record<string, unknown>
    if (meta.shieldReroll === true) {
      hasShield = true
      shieldTarget = typeof meta.armorRoll === 'number' ? meta.armorRoll : 4
    }
  }

  const defMods = getSurvivorDefenseModifiers(survivor, {
    hasEquippedArmor: armorTarget !== null,
    equippedArmorTarget: armorTarget,
  })

  // Iron Hide (Samson): se sem armadura equipada, fornece 5+; se com armadura equipada, +1 na rolagem (ironHideBonus)
  const effectiveArmorTarget = armorTarget ?? defMods.baseArmorTarget
  const ironHideBonus = armorTarget !== null ? defMods.armorRollBonus : 0

  return {
    armorTarget: effectiveArmorTarget,
    shieldTarget,
    hasShield,
    ironHideBonus,
  }
}

export function getEquippedWeaponEntries(
  state: SoloMatchState,
  characterId: string,
): readonly EquippedWeaponEntry[] {
  const inv = state.match.inventories[characterId]
  if (!inv) return []
  const def = state.match.characterDefinitions[characterId]
  const activeItems: ItemInstance[] = [...inv.hands]
  if (inv.armor && def?.bodySlotEquipmentId && inv.armor.definitionId === def.bodySlotEquipmentId) {
    activeItems.push(inv.armor)
  }

  const entries: EquippedWeaponEntry[] = []
  for (const item of activeItems) {
    const itemDef = resolveItemDef(state, item.definitionId)
    if (!itemDef) continue
    const profile = toWeaponProfile(itemDef, item.instanceId)
    if (profile) {
      entries.push({ instance: item, profile })
    }
  }
  return entries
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
  const { profile, instance } = entry
  const unloadedSet = new Set(state.unloadedWeaponIds)
  const isUnloaded = unloadedSet.has(instance.instanceId)

  const candidateModes: AttackKind[] = requestedMode
    ? [requestedMode]
    : profile.profiles
      ? [
          profile.kind,
          ...(Object.keys(profile.profiles) as AttackKind[]).filter(m => m !== profile.kind),
        ]
      : [profile.kind]

  for (const mode of candidateModes) {
    const modeProfile = profile.profiles?.[mode]
    if (profile.profiles && !modeProfile && mode !== profile.kind) {
      continue
    }
    const modeReloadRequired =
      mode === 'melee' && profile.profiles?.melee ? false : Boolean(profile.reloadRequired)
    if (isUnloaded && modeReloadRequired) {
      continue
    }

    const baseMinRange = modeProfile?.minRange ?? profile.minRange
    const baseMaxRange = modeProfile?.maxRange ?? profile.maxRange
    const requiresLoS = modeProfile?.requiresLineOfSight ?? profile.requiresLineOfSight

    const combatMods = survivor
      ? getSurvivorCombatModifiers(survivor, {
          actionType: mode,
          range: distance,
          baseMinRange,
          baseMaxRange,
        })
      : null

    const effectiveMinRange = combatMods?.allowRangeZeroOverride ? 0 : baseMinRange
    const effectiveMaxRange = baseMaxRange + (combatMods?.maxRangeBonus ?? 0)

    if (distance < effectiveMinRange || distance > effectiveMaxRange) {
      continue
    }
    if (requiresLoS && distance > 0) {
      const hasLoS = hasLineOfSight(state.match.navigation.graph, attackerZone, targetZoneId, {
        maxRange: effectiveMaxRange,
      })
      if (!hasLoS) continue
    }
    return mode
  }

  return null
}

export function buildReloadableWeaponsList(state: SoloMatchState): ReloadableWeaponState[] {
  const unloadedSet = new Set(state.unloadedWeaponIds)
  const list: ReloadableWeaponState[] = []
  for (const [charId, inv] of Object.entries(state.match.inventories)) {
    const allItems = [...inv.hands, ...inv.backpack, ...(inv.armor ? [inv.armor] : [])]
    for (const item of allItems) {
      const def = resolveItemDef(state, item.definitionId)
      const meta = (def?.metadata ?? {}) as Record<string, unknown>
      const canonical = BLACK_PLAGUE_WEAPON_PROFILES[item.definitionId]
      const reloadRequired = Boolean(canonical?.reloadRequired ?? meta.reloadRequired)
      if (!reloadRequired && !unloadedSet.has(item.instanceId)) continue
      list.push({
        instanceId: item.instanceId,
        cardId: item.definitionId,
        name: def?.name ?? item.definitionId,
        reloadRequired,
        unloaded: unloadedSet.has(item.instanceId),
        dual: Boolean(canonical?.dual ?? meta.dual),
        ownerSurvivorId: charId,
      })
    }
  }
  return list
}
