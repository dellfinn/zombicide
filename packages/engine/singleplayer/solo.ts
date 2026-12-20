import {
  awardSurvivorXp,
  canUseTypedFreeAction,
  consumeTypedFreeAction,
  CORE_SURVIVOR_DEFINITIONS,
  createSurvivorState,
  getSkillMetadata,
  getSurvivorCombatModifiers,
  getSurvivorDefenseModifiers,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
  isCoreSurvivorId,
  recordLightLost,
  resolveAfterAttackHook,
  resolveSpecialSkillAction,
  selectTierSkill,
  startSurvivorTurn,
  type CharacterDefinition,
  type CharacterState,
  type ConcreteActionType,
  type DangerLevel,
  type SkillId,
  type TypedFreeActionKind,
} from '../characters/index.ts'
import {
  BLACK_PLAGUE_WEAPON_PROFILES,
  castEnchantment,
  placeDragonBileToken,
  reloadAllWeaponsEndPhase,
  reloadWeapons,
  resolveArmorSave,
  resolveCombatAttack,
  resolveDragonFireIgnition,
  type ArmorSaveChoiceMode,
  type AttackKind,
  type CombatZoneEnemy,
  type CombatZoneSurvivor,
  type ReloadableWeaponState,
  type WeaponProfile,
  type ZombieCategory,
} from '../combat/index.ts'
import {
  BLACK_PLAGUE_ENEMY_DEFINITIONS,
  resolveZombiesPhase,
  type EnemyState,
  type PhaseSpawnToken,
} from '../enemies/index.ts'
import {
  discardEquipmentCard,
  drawEquipmentCard,
  type EquipmentDeck,
  type ItemDefinition,
  type ItemInstance,
} from '../equipment/index.ts'
import {
  checkInventoryConservation,
  clearInventoryToDiscard,
  consumeFoodForXp,
  discardItemFree,
  equipItem,
  getFreeCapacity,
  reorganizeInventory,
  resolveSearchLoot,
  searchItem,
  tradeAndReorganize,
  unequipItem,
  type BodySlotContext,
  type InventoryState,
} from '../inventory/index.ts'
import {
  applyMissionCommand,
  evaluateMissionOutcome,
  type MissionState,
} from '../missions/index.ts'
import {
  compareIds,
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
  moveEntity,
  openDoor,
  traceMultiZoneMove,
  type DoorId,
  type NavigationGraph,
  type NavigationState,
  type ZoneId,
} from '../navigation/index.ts'
import { createTrackedSeededRandom } from '../persistence/index.ts'
import { createSeededRandom, rollDice } from '../random/index.ts'
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
  createPlayableMatch,
  getScenarioSpec,
  type PlayableMatchState,
} from '../scenarios/index.ts'
import {
  applySevenPlusSurvivorsScaling,
  BLACK_PLAGUE_ZOMBIE_DECK,
  checkPoolConservation,
  createZombieDeckState,
  resolveBuildingSpawn,
  resolveNecromancerKillReward,
  resolveSpawn,
  resolveSpawnStep,
  returnSpawnedEnemyToReserve,
  type BoardSpawnToken,
  type SpawnState,
} from '../spawning/index.ts'
import type {
  SerializedSoloMatch,
  SoloCombatSummary,
  SoloCommand,
  SoloCommandResult,
  SoloDifficulty,
  SoloDifficultyMeta,
  SoloDoorAttemptSummary,
  SoloEnemyAttackRecord,
  SoloEnemyMoveRecord,
  SoloMatchConfig,
  SoloMatchState,
  SoloRoundResolution,
  SoloSpawnedEnemySummary,
} from './types.ts'

export const SOLO_SCHEMA_VERSION = 1 as const

export const SOLO_DIFFICULTY_META: Readonly<Record<SoloDifficulty, SoloDifficultyMeta>> = {
  normal: {
    id: 'normal',
    label: 'Normal',
    summary: 'Hordas equilibradas para explorar o cenário e aprender o ritmo tático.',
    initialWalkersPerZone: 1,
    initialRunners: 0,
    extraSpawnsPerWave: 0,
  },
  veteran: {
    id: 'veteran',
    label: 'Veterano',
    summary: 'Mais zumbis desde a rodada 1 e ondas mais intensas em níveis maiores.',
    initialWalkersPerZone: 1,
    initialRunners: 1,
    extraSpawnsPerWave: 1,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Pesadelo',
    summary: 'Cerco implacável desde o início; exige coordenação precisa do esquadrão.',
    initialWalkersPerZone: 2,
    initialRunners: 1,
    extraSpawnsPerWave: 2,
  },
}

export function getSoloDifficultyMeta(difficulty: SoloDifficulty): SoloDifficultyMeta {
  return SOLO_DIFFICULTY_META[difficulty]
}

export interface DoorOpenerCapability {
  readonly itemId: string
  readonly itemName: string
  readonly mode: 'auto' | 'roll'
  readonly dice: number
  readonly accuracy: number | null
  readonly noisy: boolean
}

export interface SearchEligibility {
  readonly allowed: boolean
  readonly code?: string
  readonly reason?: string
}

interface ExtendedWeaponProfile extends WeaponProfile {
  readonly noisy: boolean
  readonly dual: boolean
  readonly meleeBonusDice: number
}

const DANGER_ORDER: readonly DangerLevel[] = ['blue', 'yellow', 'orange', 'red']
const FOOD_IDS = new Set(['apples', 'salted-meat', 'water'])

function highestDangerLevel(characters: readonly CharacterState[]): DangerLevel {
  let maxRank = 0
  for (const ch of characters) {
    if (ch.health <= 0) continue
    const rank = DANGER_ORDER.indexOf(ch.dangerLevel)
    if (rank > maxRank) {
      maxRank = rank
    }
  }
  return DANGER_ORDER[maxRank] ?? 'blue'
}

function resolveItemDef(
  state: SoloMatchState,
  definitionId: string,
): ItemDefinition | undefined {
  return state.match.equipmentDeck.definitions[definitionId] ?? DEFAULT_ITEM_DEFINITIONS[definitionId]
}

function getBodyContextForCharacter(
  state: SoloMatchState,
  characterId: string,
): BodySlotContext {
  const def = state.match.characterDefinitions[characterId]
  return {
    definitions: state.match.equipmentDeck.definitions,
    ...(def?.bodySlotEquipmentId ? { characterSpecialBodyItemId: def.bodySlotEquipmentId } : {}),
  }
}

function toWeaponProfile(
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

function getActiveParticipant(state: SoloMatchState) {
  const found = state.match.participants.find(p => p.playerId === state.match.activePlayerId)
  return found ?? state.match.participants[0]
}

function isSurvivorEscaped(
  mission: MissionState,
  characterId: string,
): boolean {
  return mission.survivors[characterId]?.escaped === true
}

function resolveDiscardXpBonus(
  card: { readonly definitionId: string },
  definitions: Readonly<Record<string, ItemDefinition>>,
): number {
  const def = definitions[card.definitionId]
  if (typeof def?.xpBonus === 'number' && def.xpBonus > 0) return def.xpBonus
  if (typeof def?.metadata?.xpBonus === 'number' && def.metadata.xpBonus > 0) {
    return def.metadata.xpBonus
  }
  return 0
}

function syncNavigationEntities(
  navigation: NavigationState,
  characters: Readonly<Record<string, CharacterState>>,
  activePlayerId?: string,
): NavigationState {
  const nextEntities = { ...navigation.entities }
  for (const [charId, charState] of Object.entries(characters)) {
    const existing = nextEntities[charId]
    if (existing) {
      nextEntities[charId] = {
        ...existing,
        zoneId: charState.zoneId,
        actionsRemaining: charState.actionsRemaining,
      }
    }
  }
  return {
    ...navigation,
    ...(activePlayerId !== undefined ? { activePlayerId } : {}),
    entities: nextEntities,
  }
}

function addNoise(
  noiseByZone: Readonly<Record<ZoneId, number>> | undefined,
  zoneId: ZoneId,
  amount = 1,
): Readonly<Record<ZoneId, number>> {
  const next = { ...(noiseByZone ?? {}) }
  next[zoneId] = (next[zoneId] ?? 0) + amount
  return next
}

function getArmorAndShieldInfo(
  inventory: InventoryState | undefined,
  definitions: Readonly<Record<string, ItemDefinition>>,
  survivor: CharacterState,
): {
  readonly armorTarget: number | null
  readonly shieldTarget: number | null
  readonly hasShield: boolean
  readonly ironHideBonus: number
} {
  let armorTarget: number | null = null
  let shieldTarget: number | null = null
  let hasShield = false

  if (inventory?.armor) {
    const def = definitions[inventory.armor.definitionId] ?? DEFAULT_ITEM_DEFINITIONS[inventory.armor.definitionId]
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

function hasFreeMoveAvailable(state: SoloMatchState, characterId: string): boolean {
  const ch = state.match.characters[characterId]
  if (!ch) return false
  if ((state.speedBonusMovesByChar[characterId] ?? 0) > 0) return true
  if ((ch.pendingHitAndRunMoves ?? 0) > 0 || (ch.pendingBlitzMoves ?? 0) > 0) return true
  if (canUseTypedFreeAction(getSurvivorFreeActions(ch), 'move')) return true
  if (state.match.freeMoveUsedByChar?.[characterId]) return false
  const def = state.match.characterDefinitions[characterId]
  if (!def) return false
  const mods = getSurvivorMovementModifiers(ch)
  return mods.freeMoveActions > 0
}

export function getMovementCostForZone(
  state: SoloMatchState,
  characterId: string,
  targetZoneId: ZoneId,
): {
  readonly baseCost: number
  readonly zombiePenalty: number
  readonly usesFreeMove: boolean
  readonly apCost: number
} {
  const ch = state.match.characters[characterId]
  const originZone =
    state.match.navigation.entities[characterId]?.zoneId ??
    ch?.zoneId ??
    ''
  const zombiesInOrigin = state.match.enemies.filter(
    e => e.health > 0 && e.zoneId === originZone,
  ).length
  const mods = ch ? getSurvivorMovementModifiers(ch, { startingZoneZombieCount: zombiesInOrigin }) : null
  const zombiePenalty = mods?.ignoresZombiesOnExit ? 0 : zombiesInOrigin
  const baseCost = 1 + zombiePenalty
  const freeAvailable = hasFreeMoveAvailable(state, characterId)
  const usesFreeMove = freeAvailable && targetZoneId !== originZone
  const apCost = usesFreeMove ? Math.max(0, baseCost - 1) : baseCost
  return {
    baseCost,
    zombiePenalty,
    usesFreeMove,
    apCost,
  }
}

export function getAdjacentClosedDoors(
  state: SoloMatchState,
  characterId?: string,
): readonly DoorId[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const zoneId =
    state.match.navigation.entities[activeId]?.zoneId ??
    state.match.characters[activeId]?.zoneId
  if (!zoneId) return []

  return Object.values(state.match.navigation.graph.doors)
    .filter(d => d.state === 'closed' && (d.zones[0] === zoneId || d.zones[1] === zoneId))
    .map(d => d.id)
    .sort(compareIds)
}

/**
 * Retorna os `characterId`s de aliados vivos na mesma zona do sobrevivente informado
 * (elegíveis para a ação Trocar / Reorganizar, mesmo que já tenham concluído seu turno na rodada).
 */
export function getTradeEligibleAllies(
  state: SoloMatchState,
  characterId?: string,
): readonly string[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const actor = state.match.characters[activeId]
  if (!actor || actor.health <= 0 || isSurvivorEscaped(state.match.mission, activeId)) return []

  const actorZone =
    state.match.navigation.entities[activeId]?.zoneId ?? actor.zoneId
  if (!actorZone) return []

  return state.match.participants
    .filter(p => {
      if (p.characterId === activeId) return false
      const ally = state.match.characters[p.characterId]
      if (!ally || ally.health <= 0 || isSurvivorEscaped(state.match.mission, p.characterId)) return false
      const allyZone =
        state.match.navigation.entities[p.characterId]?.zoneId ?? ally.zoneId
      return allyZone === actorZone
    })
    .map(p => p.characterId)
}

export function canSurvivorSearch(
  state: SoloMatchState,
  characterId?: string,
): SearchEligibility {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const ch = state.match.characters[activeId]
  if (!ch || ch.health <= 0) {
    return { allowed: false, code: 'INVALID_ACTOR', reason: 'Sobrevivente derrotado.' }
  }
  if (isSurvivorEscaped(state.match.mission, activeId)) {
    return { allowed: false, code: 'SURVIVOR_ESCAPED', reason: 'Sobrevivente já escapou do tabuleiro.' }
  }
  const zoneId = state.match.navigation.entities[activeId]?.zoneId ?? ch.zoneId
  const zone = state.match.navigation.graph.zones[zoneId]
  if (!zone) {
    return { allowed: false, code: 'INVALID_ZONE', reason: 'Zona inválida.' }
  }
  // Regra oficial Black Plague (p. 36): NUNCA é permitido fazer Search dentro de Vault!
  if (zone.category === 'vault') {
    return {
      allowed: false,
      code: 'SEARCH_NOT_ALLOWED_IN_VAULT',
      reason: 'Não é possível buscar equipamentos em um Cofre (Vault); use Coletar Artefato.',
    }
  }
  const searchMods = getSurvivorSearchModifiers(ch)
  if (zone.category !== 'building' && !searchMods.canSearchAnyZone) {
    return {
      allowed: false,
      code: 'SEARCH_NOT_IN_BUILDING',
      reason: 'Só é possível buscar equipamentos dentro de cômodos de edifícios (não na rua).',
    }
  }
  const hasZombiesInZone = state.match.enemies.some(e => e.health > 0 && e.zoneId === zoneId)
  if (hasZombiesInZone) {
    return {
      allowed: false,
      code: 'SEARCH_ZOMBIES_IN_ZONE',
      reason: 'Não é possível buscar equipamentos enquanto houver zumbis na mesma zona.',
    }
  }
  if (state.match.searchedThisTurnByChar?.[activeId]) {
    return {
      allowed: false,
      code: 'SEARCH_ALREADY_USED',
      reason: 'Cada sobrevivente só pode realizar 1 ação de Busca por turno.',
    }
  }
  if (
    state.match.equipmentDeck.drawPile.length === 0 &&
    state.match.equipmentDeck.discardPile.length === 0
  ) {
    return {
      allowed: false,
      code: 'DECK_EXHAUSTED',
      reason: 'Baralho de equipamentos esgotado.',
    }
  }
  return { allowed: true }
}

interface EquippedWeaponEntry {
  readonly instance: ItemInstance
  readonly profile: ExtendedWeaponProfile
}

function getEquippedWeaponEntries(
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

function findReachableAttackMode(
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

export function getValidAttackTargetIds(
  state: SoloMatchState,
  characterId?: string,
  weaponId?: string,
): readonly string[] {
  const activeId = characterId ?? getActiveParticipant(state).characterId
  const survivor = state.match.characters[activeId]
  const weaponEntries = getEquippedWeaponEntries(state, activeId)
  if (weaponEntries.length === 0) return []

  const selectedEntries = weaponId
    ? weaponEntries.filter(
        entry => entry.profile.id === weaponId || entry.instance.instanceId === weaponId,
      )
    : weaponEntries
  if (selectedEntries.length === 0) return []

  const attackerZone =
    state.match.navigation.entities[activeId]?.zoneId ??
    survivor?.zoneId
  if (!attackerZone) return []

  const validIds: string[] = []
  for (const enemy of state.match.enemies) {
    if (enemy.health <= 0) continue
    const dist = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId)
    if (dist === null || !Number.isFinite(dist)) continue

    const reachableByAny = selectedEntries.some(
      entry =>
        findReachableAttackMode(state, survivor, entry, attackerZone, enemy.zoneId, dist) !== null,
    )

    if (reachableByAny) {
      validIds.push(enemy.id)
    }
  }

  return validIds.sort(compareIds)
}

export interface UsableFreeActionOptions {
  readonly unloadedWeaponIds?: readonly string[]
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[]
  readonly speedBonusMoves?: number
  readonly freeReorganizeAllowed?: boolean
  readonly hasPendingSearchLoot?: boolean
}

function hasReachableAttackForModes(
  match: PlayableMatchState,
  survivor: CharacterState,
  characterId: string,
  originZone: ZoneId,
  allowedModes: readonly AttackKind[],
  unloadedWeaponIds: readonly string[],
): boolean {
  const inv = match.inventories[characterId]
  if (!inv) return false

  const def = match.characterDefinitions[characterId]
  const activeItems: ItemInstance[] = [...inv.hands]
  if (inv.armor && def?.bodySlotEquipmentId && inv.armor.definitionId === def.bodySlotEquipmentId) {
    activeItems.push(inv.armor)
  }

  const unloadedSet = new Set(unloadedWeaponIds)
  const weaponEntries: EquippedWeaponEntry[] = []
  for (const item of activeItems) {
    const itemDef =
      match.equipmentDeck.definitions[item.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    if (!itemDef) continue
    const profile = toWeaponProfile(itemDef, item.instanceId)
    if (profile) {
      weaponEntries.push({ instance: item, profile })
    }
  }
  if (weaponEntries.length === 0) return false

  const livingEnemies = match.enemies.filter(enemy => enemy.health > 0)
  if (livingEnemies.length === 0) return false

  for (const enemy of livingEnemies) {
    const dist = getDistance(match.navigation.graph, originZone, enemy.zoneId)
    if (dist === null || !Number.isFinite(dist)) continue

    for (const { instance, profile } of weaponEntries) {
      const isUnloaded = unloadedSet.has(instance.instanceId)
      for (const mode of allowedModes) {
        const modeProfile = profile.profiles?.[mode]
        if (profile.profiles) {
          if (!modeProfile && mode !== profile.kind) continue
        } else if (profile.kind !== mode) {
          continue
        }

        const modeReloadRequired =
          mode === 'melee' && profile.profiles?.melee ? false : Boolean(profile.reloadRequired)
        if (isUnloaded && modeReloadRequired) continue

        const baseMinRange = modeProfile?.minRange ?? profile.minRange
        const baseMaxRange = modeProfile?.maxRange ?? profile.maxRange
        const requiresLoS = modeProfile?.requiresLineOfSight ?? profile.requiresLineOfSight

        const combatMods = getSurvivorCombatModifiers(survivor, {
          actionType: mode,
          range: dist,
          baseMinRange,
          baseMaxRange,
        })
        const effectiveMinRange = combatMods.allowRangeZeroOverride ? 0 : baseMinRange
        const effectiveMaxRange = baseMaxRange + combatMods.maxRangeBonus

        if (dist < effectiveMinRange || dist > effectiveMaxRange) continue
        if (requiresLoS && dist > 0) {
          const hasLoS = hasLineOfSight(match.navigation.graph, originZone, enemy.zoneId, {
            maxRange: effectiveMaxRange,
          })
          if (!hasLoS) continue
        }

        return true
      }
    }
  }

  return false
}

function hasCastableEnchantmentInHands(
  match: PlayableMatchState,
  characterId: string,
  originZone: ZoneId,
  castCopyIdsThisTurn: readonly string[],
): boolean {
  const inv = match.inventories[characterId]
  if (!inv || inv.hands.length === 0) return false

  const castSet = new Set(castCopyIdsThisTurn)
  for (const item of inv.hands) {
    if (castSet.has(item.instanceId)) continue
    const itemDef =
      match.equipmentDeck.definitions[item.definitionId] ??
      DEFAULT_ITEM_DEFINITIONS[item.definitionId]
    if (!itemDef || itemDef.category !== 'spell') continue
    const meta = (itemDef.metadata ?? {}) as Record<string, unknown>
    if (meta.enchantment !== true) continue

    if (itemDef.id === 'healing') {
      const hasInjuredInRange = match.participants.some(p => {
        const ch = match.characters[p.characterId]
        if (!ch || ch.health <= 0 || ch.health >= ch.maxHealth) return false
        const targetZone = match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
        if (!targetZone) return false
        const dist = getDistance(match.navigation.graph, originZone, targetZone)
        if (dist === null || dist > 1) return false
        return (
          targetZone === originZone ||
          hasLineOfSight(match.navigation.graph, originZone, targetZone, { maxRange: 1 })
        )
      })
      if (hasInjuredInRange) return true
      continue
    }

    if (itemDef.id === 'repulse') {
      const zombieZones = new Set(
        match.enemies.filter(e => e.health > 0).map(e => e.zoneId),
      )
      for (const targetZone of zombieZones) {
        const dist = getDistance(match.navigation.graph, originZone, targetZone)
        if (dist === null || dist > 1) continue
        if (
          targetZone !== originZone &&
          !hasLineOfSight(match.navigation.graph, originZone, targetZone, { maxRange: 1 })
        ) {
          continue
        }
        if (getAccessibleZones(match.navigation.graph, targetZone).length > 0) {
          return true
        }
      }
      continue
    }

    // Invisibility, Speed e demais encantamentos podem ser conjurados no próprio sobrevivente (alcance 0)
    return true
  }

  return false
}

/**
 * Verifica se o sobrevivente possui alguma ação gratuita (tipada ou de bônus de movimento)
 * que seja efetivamente executável no estado atual do tabuleiro.
 *
 * Usado para evitar que o turno fique travado em 0 PA quando a única ação gratuita restante
 * não tem alvo ou condição válida (ex.: Baldric com Conjurador sem zumbis no alcance nem encantamentos).
 */
export function hasUsableTypedFreeAction(
  match: PlayableMatchState,
  characterId: string,
  options: UsableFreeActionOptions = {},
): boolean {
  const survivor = match.characters[characterId]
  if (!survivor || survivor.health <= 0 || isSurvivorEscaped(match.mission, characterId)) return false

  // Regra oficial Black Plague (p. 19): após Buscar (ou com loot pendente), o sobrevivente pode reorganizar o inventário gratuitamente.
  if (options.freeReorganizeAllowed || options.hasPendingSearchLoot) {
    return true
  }

  const originZone = match.navigation.entities[characterId]?.zoneId ?? survivor.zoneId
  if (!originZone) return false

  const accessibleZones = getAccessibleZones(match.navigation.graph, originZone)
  const zombiesInOrigin = match.enemies.filter(
    enemy => enemy.health > 0 && enemy.zoneId === originZone,
  ).length
  const moveMods = getSurvivorMovementModifiers(survivor, {
    startingZoneZombieCount: zombiesInOrigin,
  })
  const exitZombiePenalty = moveMods.ignoresZombiesOnExit ? 0 : zombiesInOrigin
  const canPerformFreeMove =
    accessibleZones.length > 0 && exitZombiePenalty <= survivor.actionsRemaining

  // Hit & Run ignora zumbis ao sair da zona
  if ((survivor.pendingHitAndRunMoves ?? 0) > 0 && accessibleZones.length > 0) {
    return true
  }
  if (((survivor.pendingBlitzMoves ?? 0) > 0 || (options.speedBonusMoves ?? 0) > 0) && canPerformFreeMove) {
    return true
  }

  const unloadedWeaponIds = options.unloadedWeaponIds ?? []
  const castCopyIds = options.castEnchantmentCopyIdsThisTurn ?? []
  const freeActions = getSurvivorFreeActions(survivor)

  for (const [kind, count] of Object.entries(freeActions.byType) as [TypedFreeActionKind, number | undefined][]) {
    if (!count || count <= 0) continue

    switch (kind) {
      case 'move':
        if (canPerformFreeMove) return true
        break
      case 'melee':
        if (hasReachableAttackForModes(match, survivor, characterId, originZone, ['melee'], unloadedWeaponIds)) {
          return true
        }
        break
      case 'ranged':
        if (hasReachableAttackForModes(match, survivor, characterId, originZone, ['ranged'], unloadedWeaponIds)) {
          return true
        }
        break
      case 'combat':
        if (
          hasReachableAttackForModes(
            match,
            survivor,
            characterId,
            originZone,
            ['melee', 'ranged', 'magic'],
            unloadedWeaponIds,
          )
        ) {
          return true
        }
        break
      case 'magic':
        if (
          hasReachableAttackForModes(match, survivor, characterId, originZone, ['magic'], unloadedWeaponIds) ||
          hasCastableEnchantmentInHands(match, characterId, originZone, castCopyIds)
        ) {
          return true
        }
        break
      case 'enchantment':
        if (hasCastableEnchantmentInHands(match, characterId, originZone, castCopyIds)) {
          return true
        }
        break
      case 'search': {
        const zone = match.navigation.graph.zones[originZone]
        const searchMods = getSurvivorSearchModifiers(survivor)
        const hasCards =
          match.equipmentDeck.drawPile.length > 0 || match.equipmentDeck.discardPile.length > 0
        if (
          zone &&
          zone.category !== 'vault' &&
          (zone.category === 'building' || searchMods.canSearchAnyZone) &&
          zombiesInOrigin === 0 &&
          !match.searchedThisTurnByChar?.[characterId] &&
          hasCards
        ) {
          return true
        }
        break
      }
      case 'open_door': {
        const hasAdjacentClosedDoor = Object.values(match.navigation.graph.doors).some(
          door => door.state === 'closed' && (door.zones[0] === originZone || door.zones[1] === originZone),
        )
        if (
          hasAdjacentClosedDoor &&
          getBestDoorOpener(
            match.inventories[characterId],
            match.equipmentDeck.definitions,
            match.characterDefinitions[characterId]?.bodySlotEquipmentId,
          ) !== null
        ) {
          return true
        }
        break
      }
      default:
        return true
    }
  }

  return false
}

export type ActivatableSkillTargeting = 'zone' | 'self' | 'ally' | 'door'

export interface ActivatableSkillInfo {
  readonly skillId: SkillId
  readonly name: string
  readonly shortLabel: string
  readonly description: string
  readonly apCost: number
  readonly oncePerTurn: boolean
  readonly usedThisTurn: boolean
  readonly targeting: ActivatableSkillTargeting
  readonly validTargetZoneIds: readonly ZoneId[]
  readonly enabled: boolean
  readonly disabledReason: string | null
}

function findZonesByOpenSteps(
  graph: NavigationGraph,
  originZoneId: ZoneId,
  minSteps: number,
  maxSteps: number,
  zombieZones: ReadonlySet<ZoneId>,
): readonly ZoneId[] {
  const found = new Set<ZoneId>()
  const visited = new Set<ZoneId>([originZoneId])
  let frontier: ZoneId[] = [originZoneId]

  for (let step = 1; step <= maxSteps; step++) {
    const nextFrontier: ZoneId[] = []
    for (const current of frontier) {
      for (const neighbor of getAccessibleZones(graph, current)) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        if (step >= minSteps) {
          found.add(neighbor)
        }
        // Em Zombicide, entrar em zona com zumbi encerra o movimento (não atravessa)
        if (!zombieZones.has(neighbor)) {
          nextFrontier.push(neighbor)
        }
      }
    }
    frontier = nextFrontier
    if (frontier.length === 0) break
  }

  return [...found].sort(compareIds)
}

function buildShortSkillLabel(skillId: SkillId, namePt: string): string {
  if (skillId.startsWith('bloodlust_')) return 'SEDE'
  if (skillId === 'charge') return 'INVESTIDA'
  if (skillId === 'sprint') return 'CORRIDA'
  if (skillId === 'jump') return 'SALTO'
  if (skillId === 'shove') return 'EMPURRÃO'
  if (skillId === 'taunt') return 'PROVOCAR'
  if (skillId === 'loud') return 'BARULHO'
  if (skillId === 'medic') return 'CURAR'
  if (skillId === 'born_leader') return 'LÍDER'
  if (skillId === 'lifesaver') return 'RESGATE'
  if (skillId === 'lock_it_down') return 'TRANCAR'
  return namePt.split(':')[0].trim().slice(0, 10).toUpperCase()
}

/**
 * Retorna as habilidades ativas (`trigger === 'active_action'`) desbloqueadas pelo
 * sobrevivente, com custo de PA, zonas válidas e motivo de bloqueio.
 */
export function getActivatableSkills(
  state: SoloMatchState,
  characterId?: string,
): readonly ActivatableSkillInfo[] {
  const activeParticipant = getActiveParticipant(state)
  const targetCharId = characterId ?? activeParticipant.characterId
  const survivor = state.match.characters[targetCharId]
  if (!survivor || survivor.health <= 0 || isSurvivorEscaped(state.match.mission, targetCharId)) return []

  const isActiveTurn =
    state.match.mission.status === 'in_progress' &&
    activeParticipant.characterId === targetCharId
  const originZone =
    state.match.navigation.entities[targetCharId]?.zoneId ?? survivor.zoneId
  if (!originZone) return []

  const graph = state.match.navigation.graph
  const zombieCountByZone = computeZombieCountByZone(state.match.enemies)
  const zombieZones = new Set<ZoneId>(Object.keys(zombieCountByZone))
  const zombiesInOrigin = zombieCountByZone[originZone] ?? 0
  const usedSet = new Set(survivor.usedOncePerTurnSkills ?? [])

  const result: ActivatableSkillInfo[] = []

  for (const rawSkillId of survivor.unlockedSkillIds) {
    const meta = getSkillMetadata(rawSkillId)
    if (!meta || meta.trigger !== 'active_action') continue
    // Reações defensivas ou passivas de porta já tratadas em outros fluxos
    if (meta.id === 'is_that_all_youve_got' || meta.id === 'break_in') continue

    const usedThisTurn = Boolean(meta.oncePerTurn && usedSet.has(meta.id))
    let apCost = 0
    let targeting: ActivatableSkillTargeting = 'zone'
    let validTargetZoneIds: readonly ZoneId[] = []
    let noTargetReason = 'Nenhum alvo válido disponível.'

    switch (meta.id) {
      case 'bloodlust_melee':
      case 'bloodlust_ranged':
      case 'bloodlust_magic':
      case 'bloodlust_combat': {
        apCost = 1
        targeting = 'zone'
        const reachable = findZonesByOpenSteps(graph, originZone, 1, 2, zombieZones)
        validTargetZoneIds = reachable.filter(z => (zombieCountByZone[z] ?? 0) > 0)
        noTargetReason = 'Nenhum zumbi acessível a 1–2 zonas de distância.'
        break
      }
      case 'charge': {
        apCost = 0
        targeting = 'zone'
        const reachable = findZonesByOpenSteps(graph, originZone, 1, 2, zombieZones)
        validTargetZoneIds = reachable.filter(z => (zombieCountByZone[z] ?? 0) > 0)
        noTargetReason = 'Nenhum zumbi acessível a 1–2 zonas de distância.'
        break
      }
      case 'sprint': {
        apCost = 1
        targeting = 'zone'
        validTargetZoneIds = findZonesByOpenSteps(graph, originZone, 2, 3, zombieZones)
        noTargetReason = 'Nenhuma zona acessível a 2–3 zonas de distância.'
        break
      }
      case 'jump': {
        apCost = 1 + zombiesInOrigin
        targeting = 'zone'
        validTargetZoneIds = Object.keys(graph.zones)
          .filter(z => {
            if (z === originZone) return false
            const dist = getDistance(graph, originZone, z)
            return dist === 2 && hasLineOfSight(graph, originZone, z, { maxRange: 2 })
          })
          .sort(compareIds)
        noTargetReason = 'Nenhuma zona a distância 2 com linha de visão.'
        break
      }
      case 'shove': {
        apCost = 0
        targeting = 'zone'
        validTargetZoneIds = zombiesInOrigin > 0 ? getAccessibleZones(graph, originZone) : []
        noTargetReason =
          zombiesInOrigin === 0
            ? 'Nenhum zumbi na sua zona para empurrar.'
            : 'Nenhuma zona adjacente aberta para empurrar.'
        break
      }
      case 'taunt': {
        apCost = 0
        targeting = 'zone'
        validTargetZoneIds = Object.keys(zombieCountByZone)
          .filter(z => z !== originZone && hasLineOfSight(graph, originZone, z))
          .sort(compareIds)
        noTargetReason = 'Nenhum zumbi visível em outra zona.'
        break
      }
      case 'loud': {
        apCost = 0
        targeting = 'self'
        validTargetZoneIds = [originZone]
        break
      }
      case 'medic': {
        apCost = 0
        targeting = 'ally'
        const hasInjuredInZone = state.match.participants.some(p => {
          const ch = state.match.characters[p.characterId]
          const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch?.zoneId
          return (
            ch &&
            ch.health > 0 &&
            !isSurvivorEscaped(state.match.mission, p.characterId) &&
            ch.health < ch.maxHealth &&
            z === originZone
          )
        })
        validTargetZoneIds = hasInjuredInZone ? [originZone] : []
        noTargetReason = 'Nenhum sobrevivente ferido na mesma zona.'
        break
      }
      case 'born_leader': {
        apCost = 0
        targeting = 'ally'
        const hasOtherAlive = state.match.participants.some(
          p =>
            p.characterId !== targetCharId &&
            (state.match.characters[p.characterId]?.health ?? 0) > 0 &&
            !isSurvivorEscaped(state.match.mission, p.characterId),
        )
        validTargetZoneIds = hasOtherAlive ? [originZone] : []
        noTargetReason = 'Nenhum aliado vivo para receber a ação.'
        break
      }
      case 'lock_it_down': {
        apCost = 1
        targeting = 'door'
        const hasOpenDoor = Object.values(graph.doors).some(
          d => d.state === 'open' && (d.zones[0] === originZone || d.zones[1] === originZone),
        )
        validTargetZoneIds = hasOpenDoor ? [originZone] : []
        noTargetReason = 'Nenhuma porta aberta adjacente para fechar.'
        break
      }
      default: {
        apCost = 0
        targeting = 'self'
        validTargetZoneIds = []
        noTargetReason = 'Habilidade ainda não disponível para ativação manual.'
        break
      }
    }

    let disabledReason: string | null = null
    if (!isActiveTurn) {
      disabledReason = 'Aguarde o seu turno.'
    } else if (usedThisTurn) {
      disabledReason = 'Habilidade já usada neste turno.'
    } else if (survivor.actionsRemaining < apCost) {
      disabledReason = `Requer ${apCost} PA (restam ${survivor.actionsRemaining}).`
    } else if (validTargetZoneIds.length === 0) {
      disabledReason = noTargetReason
    }

    result.push({
      skillId: meta.id,
      name: meta.namePt,
      shortLabel: buildShortSkillLabel(meta.id, meta.namePt),
      description: meta.description,
      apCost,
      oncePerTurn: Boolean(meta.oncePerTurn),
      usedThisTurn,
      targeting,
      validTargetZoneIds,
      enabled: disabledReason === null,
      disabledReason,
    })
  }

  return result
}

function collectBuildingComponent(
  graph: NavigationGraph,
  seedZoneIds: readonly ZoneId[],
): readonly ZoneId[] {
  const visited = new Set<ZoneId>()
  const queue: ZoneId[] = []

  for (const id of seedZoneIds) {
    const zone = graph.zones[id]
    if (zone && (zone.category === 'building' || zone.category === 'vault')) {
      visited.add(id)
      queue.push(id)
    }
  }

  while (queue.length > 0) {
    const current = queue.pop()!
    for (const conn of Object.values(graph.connections)) {
      if (conn.passage !== 'open') continue
      const next = conn.from === current ? conn.to : conn.to === current ? conn.from : null
      if (!next || visited.has(next)) continue
      const nextZone = graph.zones[next]
      if (nextZone && (nextZone.category === 'building' || nextZone.category === 'vault')) {
        visited.add(next)
        queue.push(next)
      }
    }
  }

  return [...visited].sort(compareIds)
}

function computeTeamFoodCounts(
  inventories: Readonly<Record<string, InventoryState>>,
  characters: Readonly<Record<string, CharacterState>>,
): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const [charId, inv] of Object.entries(inventories)) {
    if ((characters[charId]?.health ?? 0) <= 0) continue
    const allItems = [...inv.hands, ...inv.backpack, ...(inv.armor ? [inv.armor] : [])]
    for (const item of allItems) {
      if (FOOD_IDS.has(item.definitionId)) {
        counts[item.definitionId] = (counts[item.definitionId] ?? 0) + 1
      }
    }
  }
  return counts
}

function computeZombieCountByZone(
  enemies: readonly EnemyState[],
): Readonly<Record<ZoneId, number>> {
  const counts: Record<ZoneId, number> = {}
  for (const e of enemies) {
    if (e.health > 0) {
      counts[e.zoneId] = (counts[e.zoneId] ?? 0) + 1
    }
  }
  return counts
}

function syncMissionSurvivors(
  mission: MissionState,
  state: SoloMatchState['match'],
  spawnTokens?: readonly BoardSpawnToken[],
): MissionState {
  const nextSurvivors: Record<string, MissionState['survivors'][string]> = {}
  for (const p of state.participants) {
    const ch = state.characters[p.characterId]
    const entity = state.navigation.entities[p.characterId]
    const prev = mission.survivors[p.characterId]
    nextSurvivors[p.characterId] = {
      ...(prev ?? {}),
      id: p.characterId,
      zoneId: entity?.zoneId ?? ch.zoneId ?? state.missionDefinition.startZoneId,
      alive: ch.health > 0,
      xp: ch.xp,
    }
  }
  const activeSpawnZones = spawnTokens
    ? spawnTokens.filter(t => t.active).map(t => t.zoneId)
    : mission.activeSpawnZones
  const activeSpawnTokenCount = spawnTokens
    ? spawnTokens.filter(t => t.active).length
    : mission.activeSpawnTokenCount

  return {
    ...mission,
    survivors: nextSurvivors,
    teamFoodCards: computeTeamFoodCounts(state.inventories, state.characters),
    zombieCountByZone: computeZombieCountByZone(state.enemies),
    ...(activeSpawnZones ? { activeSpawnZones } : {}),
    ...(activeSpawnTokenCount !== undefined ? { activeSpawnTokenCount } : {}),
  }
}

function handleSurvivorDeaths(params: {
  readonly prevCharacters: Readonly<Record<string, CharacterState>>
  readonly nextCharacters: Readonly<Record<string, CharacterState>>
  readonly inventories: Readonly<Record<string, InventoryState>>
  readonly equipmentDeck: EquipmentDeck
}): {
  readonly inventories: Readonly<Record<string, InventoryState>>
  readonly equipmentDeck: EquipmentDeck
  readonly newlyDeadIds: readonly string[]
} {
  let nextDeck = params.equipmentDeck
  const nextInventories: Record<string, InventoryState> = { ...params.inventories }
  const newlyDeadIds: string[] = []

  for (const [charId, nextChar] of Object.entries(params.nextCharacters)) {
    const prevHealth = params.prevCharacters[charId]?.health ?? 0
    if (prevHealth > 0 && nextChar.health <= 0) {
      newlyDeadIds.push(charId)
      const inv = nextInventories[charId]
      if (inv) {
        const cleared = clearInventoryToDiscard(inv)
        nextInventories[charId] = cleared.inventory
        for (const card of cleared.discardedCards) {
          nextDeck = discardEquipmentCard(nextDeck, card)
        }
      }
    }
  }

  return {
    inventories: nextInventories,
    equipmentDeck: nextDeck,
    newlyDeadIds,
  }
}

function buildReloadableWeaponsList(state: SoloMatchState): ReloadableWeaponState[] {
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

function consumeActionOrTypedFree(
  survivor: CharacterState,
  actionType: ConcreteActionType,
  apCost = 1,
): { readonly ok: boolean; readonly survivor: CharacterState; readonly usedFreeAction: boolean } {
  if (apCost === 0) {
    return { ok: true, survivor, usedFreeAction: true }
  }
  if (canUseTypedFreeAction(getSurvivorFreeActions(survivor), actionType)) {
    const freeRes = consumeTypedFreeAction(survivor, actionType)
    if (freeRes.ok) {
      return { ok: true, survivor: freeRes.survivor, usedFreeAction: true }
    }
  }
  if (survivor.actionsRemaining < apCost) {
    return { ok: false, survivor, usedFreeAction: false }
  }
  return {
    ok: true,
    survivor: {
      ...survivor,
      actionsRemaining: Math.max(0, survivor.actionsRemaining - apCost),
    },
    usedFreeAction: false,
  }
}

function createExtraSurvivorDef(id: string, index: number): CharacterDefinition {
  return {
    id,
    name: `Sobrevivente ${index}`,
    maxHealth: 3,
    baseActionsPerTurn: 3,
    startingItemIds: ['short-sword'],
    skills: [
      {
        id: 'plus_1_die_combat',
        skillId: 'plus_1_die_combat',
        name: '+1 dado: Combate',
        description: 'Adiciona +1 dado em ataques de combate.',
        trigger: 'before_attack',
        unlockAt: 'blue',
        effect: { kind: 'bonus_dice', value: 1 },
      },
      {
        id: 'plus_1_action',
        skillId: 'plus_1_action',
        name: '+1 Ação',
        description: '+1 ação no início do turno.',
        trigger: 'on_turn_start',
        unlockAt: 'yellow',
        effect: { kind: 'bonus_actions', value: 1 },
      },
    ],
  }
}

function toPhaseSpawnTokens(tokens: readonly BoardSpawnToken[]): readonly PhaseSpawnToken[] {
  return tokens.map(t => ({
    id: t.id,
    zoneId: t.zoneId,
    kind: t.kind,
    color: t.color,
    active: t.active,
    ...(t.ownerNecromancerId ? { ownerNecromancerId: t.ownerNecromancerId } : {}),
  }))
}

function mergePhaseSpawnTokensBack(
  existing: readonly BoardSpawnToken[],
  updated: readonly PhaseSpawnToken[],
): readonly BoardSpawnToken[] {
  const byId = new Map(updated.map(t => [t.id, t]))
  return existing.map(token => {
    const next = byId.get(token.id)
    if (!next) return token
    return {
      ...token,
      zoneId: next.zoneId,
      kind: next.kind,
      color: (next.color as BoardSpawnToken['color']) ?? token.color,
      active: next.active ?? token.active,
      ownerNecromancerId: next.ownerNecromancerId,
    }
  })
}

function syncSpawnStateFromPhase(
  prevSpawning: SpawnState,
  phaseReserve: Readonly<Record<string, number>>,
  phaseNextSeq: Readonly<Record<string, number>>,
  phaseEnemies: Readonly<Record<string, EnemyState>>,
): SpawnState {
  const spawnedList = Object.values(phaseEnemies).map(e => ({
    id: e.id,
    typeId: e.typeId,
    zoneId: e.zoneId,
  }))
  const onBoardCountByType: Record<string, number> = {}
  for (const e of spawnedList) {
    onBoardCountByType[e.typeId] = (onBoardCountByType[e.typeId] ?? 0) + 1
  }
  const nextPools: Record<string, SpawnState['pools'][string]> = {}
  for (const [typeId, pool] of Object.entries(prevSpawning.pools)) {
    const onBoard = onBoardCountByType[typeId] ?? 0
    const expectedAvail = Math.max(
      0,
      pool.initialTotal - onBoard - pool.specialReserve - pool.permanentlyRemoved,
    )
    const availFromPhase = phaseReserve[typeId]
    const available =
      availFromPhase !== undefined &&
      availFromPhase + onBoard + pool.specialReserve + pool.permanentlyRemoved === pool.initialTotal
        ? availFromPhase
        : expectedAvail
    nextPools[typeId] = {
      ...pool,
      onBoard,
      available,
    }
  }
  return {
    ...prevSpawning,
    pools: nextPools,
    enemies: spawnedList,
    nextSequenceByType: { ...prevSpawning.nextSequenceByType, ...phaseNextSeq },
  }
}

/**
 * Cria uma partida Single Player pura, determinística e pronta para jogar,
 * suportando 1 a 9+ sobreviventes, distribuição cooperativa de equipamento inicial,
 * baralho oficial de 54 cartas de Zumbi e todas as 10 categorias de regras Black Plague.
 */
export function createSoloMatch(config: SoloMatchConfig): SoloMatchState {
  const difficulty: SoloDifficulty = config.difficulty ?? 'normal'
  const meta = SOLO_DIFFICULTY_META[difficulty]

  const requestedIds =
    config.characterIds.length > 0
      ? config.characterIds
      : DEFAULT_CHARACTER_CATALOG.slice(0, 3).map(c => c.id)

  if (requestedIds.length < 1) {
    throw new Error('Modo single player exige ao menos 1 sobrevivente.')
  }

  const uniqueIds = new Set(requestedIds)
  if (uniqueIds.size !== requestedIds.length) {
    throw new Error('Não é permitido selecionar sobreviventes duplicados no modo single player.')
  }

  const seed = Number.isInteger(config.seed) ? (config.seed as number) : 2026

  // Monta catálogo usando as árvores oficiais dos 6 core survivors + extras para 7+ sobreviventes
  const baseCatalog: CharacterDefinition[] = config.characterCatalog
    ? [...config.characterCatalog]
    : Object.values(CORE_SURVIVOR_DEFINITIONS)
  const catalogIds = new Set(baseCatalog.map(c => c.id))
  let extraCounter = baseCatalog.length + 1
  for (const id of requestedIds) {
    if (!catalogIds.has(id)) {
      baseCatalog.push(createExtraSurvivorDef(id, extraCounter))
      catalogIds.add(id)
      extraCounter += 1
    }
  }

  const participants = requestedIds.map((characterId, idx) => ({
    playerId: `solo-${idx + 1}`,
    characterId,
  }))

  const baseMatch = createPlayableMatch({
    scenarioId: config.scenarioId,
    seed,
    participants,
    matchId: config.matchId ?? `solo-${String(config.scenarioId)}-${seed}`,
    characterCatalog: JSON.parse(JSON.stringify(baseCatalog)) as CharacterDefinition[],
    ...(config.startingEquipmentAssignment
      ? { startingEquipmentAssignment: config.startingEquipmentAssignment }
      : {}),
  })

  // Inicializa os sobreviventes core com suas árvores oficiais Black Plague (Blue unlocked + typedFreeActions)
  const upgradedCharacters: Record<string, CharacterState> = { ...baseMatch.characters }
  for (const p of baseMatch.participants) {
    if (isCoreSurvivorId(p.characterId)) {
      const prev = baseMatch.characters[p.characterId]
      upgradedCharacters[p.characterId] = createSurvivorState(p.characterId, {
        controllerId: prev.controllerId,
        zoneId: prev.zoneId,
        xp: prev.xp,
        pressureLevel: prev.pressureLevel,
      })
    }
  }

  // Inicializa baralho oficial de 54 cartas de Zumbi (Z01–Z54), excluindo Necromancer se a Quest mandar (ex.: Quest 0)
  const excludeNecro = baseMatch.missionDefinition.officialQuest?.excludeNecromancerCards === true
  const deckCards = excludeNecro
    ? BLACK_PLAGUE_ZOMBIE_DECK.filter(c => c.category !== 'necromancer')
    : BLACK_PLAGUE_ZOMBIE_DECK
  const zombieDeckRng = createSeededRandom(seed ^ 0x5a01b1e)
  const zombieDeck = createZombieDeckState({
    cards: deckCards,
    random: zombieDeckRng,
    shuffle: true,
  })

  // Inicializa Spawn Tokens no tabuleiro (padrão + coloridos + escala 7+ sobreviventes)
  let spawnTokens: BoardSpawnToken[] = baseMatch.spawnZones.map((zoneId, idx) => ({
    id: `spawn-std-${idx + 1}`,
    zoneId,
    kind: 'standard',
    color: 'red',
    active: true,
    clockwiseOrder: idx,
  }))

  for (const cs of baseMatch.missionDefinition.coloredSpawnZones ?? []) {
    spawnTokens.push({
      id: `spawn-colored-${cs.color}-${cs.zoneId}`,
      zoneId: cs.zoneId,
      kind: 'colored',
      color: cs.color,
      active: cs.initiallyActive,
      clockwiseOrder: spawnTokens.length,
    })
  }

  if (participants.length >= 7) {
    spawnTokens = [...applySevenPlusSurvivorsScaling(spawnTokens, participants.length)]
  }

  // Spawna inimigos iniciais oficiais da Quest (ex.: Q0, Q8, Q10) e onda inicial de dificuldade respeitando o estoque finito
  let spawning = baseMatch.spawning
  const initialEnemies: EnemyState[] = []
  const scenarioSpec = getScenarioSpec(baseMatch.scenarioNumber)
  const specInitialEnemies = scenarioSpec.initialEnemies ?? []

  for (const preset of specInitialEnemies) {
    const presetSpawn = resolveSpawn(spawning, {
      typeId: preset.typeId,
      zoneId: preset.zoneId,
      count: 1,
      exhaustionPolicy: 'cap_to_available',
    })
    if (presetSpawn.ok) {
      spawning = presetSpawn.state
      for (const rec of presetSpawn.spawnedEnemies) {
        initialEnemies.push({
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
        })
      }
    }
  }

  const shouldSpawnGenericWave =
    !config.skipDifficultyInitialWave && (specInitialEnemies.length === 0 || difficulty !== 'normal')

  if (shouldSpawnGenericWave) {
    const activeSpawnZones = baseMatch.spawnZones.slice(0, 2)
    for (const zoneId of activeSpawnZones) {
      const walkerSpawn = resolveSpawn(spawning, {
        typeId: 'walker',
        zoneId,
        count: meta.initialWalkersPerZone,
        exhaustionPolicy: 'cap_to_available',
      })
      if (walkerSpawn.ok) {
        spawning = walkerSpawn.state
        for (const rec of walkerSpawn.spawnedEnemies) {
          initialEnemies.push({
            id: rec.id,
            typeId: rec.typeId,
            zoneId: rec.zoneId,
            health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
          })
        }
      }
    }

    if (meta.initialRunners > 0 && baseMatch.spawnZones.length > 0) {
      const runnerZone = baseMatch.spawnZones[baseMatch.spawnZones.length - 1]
      const runnerSpawn = resolveSpawn(spawning, {
        typeId: 'runner',
        zoneId: runnerZone,
        count: meta.initialRunners,
        exhaustionPolicy: 'cap_to_available',
      })
      if (runnerSpawn.ok) {
        spawning = runnerSpawn.state
        for (const rec of runnerSpawn.spawnedEnemies) {
          initialEnemies.push({
            id: rec.id,
            typeId: rec.typeId,
            zoneId: rec.zoneId,
            health: baseMatch.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
          })
        }
      }
    }
  }

  const poolCheck = checkPoolConservation(spawning)
  if (!poolCheck.valid) {
    throw new Error(`Falha de conservação de miniaturas no setup solo: ${poolCheck.violations.join(' | ')}`)
  }

  const cardCheck = checkInventoryConservation(
    baseMatch.equipmentDeck,
    Object.values(baseMatch.inventories),
    baseMatch.conservation.expectedEquipmentCards,
  )
  if (!cardCheck.valid) {
    throw new Error(`Falha de conservação de cartas no setup solo.`)
  }

  const syncedNav = syncNavigationEntities(
    baseMatch.navigation,
    upgradedCharacters,
    baseMatch.activePlayerId,
  )

  return {
    mode: 'singleplayer',
    difficulty,
    match: {
      ...baseMatch,
      navigation: syncedNav,
      characters: upgradedCharacters,
      enemyDefinitions: {
        ...baseMatch.enemyDefinitions,
        ...BLACK_PLAGUE_ENEMY_DEFINITIONS,
      },
      spawning,
      enemies: initialEnemies,
    },
    rngCallsConsumed: 0,
    stats: {
      enemiesEliminated: 0,
      totalXpEarned: 0,
      searchesPerformed: 0,
      doorsOpened: 0,
      roundsCompleted: 0,
    },
    lastCombat: null,
    lastDoorAttempt: null,
    lastRoundResolution: null,
    firstPlayerIndex: 0,
    zombieDeck,
    spawnTokens,
    dragonBileTokens: [],
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    pendingNecromancerKillRewards: [],
    pendingSearchLoot: null,
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
  }
}

/**
 * Despacha um comando no modo Single Player preservando todas as invariantes do motor
 * e as regras oficiais de Zombicide: Black Plague (Grupos 1–10).
 */
export function dispatchSoloCommand(
  state: SoloMatchState,
  command: SoloCommand,
): SoloCommandResult {
  if (state.match.mission.status !== 'in_progress') {
    return {
      ok: false,
      state,
      errorCode: 'MATCH_ALREADY_ENDED',
      message: `A partida já foi encerrada (${state.match.mission.status === 'victory' ? 'Vitória' : 'Derrota'}).`,
    }
  }

  const activeParticipant = getActiveParticipant(state)
  const activeCharId = activeParticipant.characterId
  const activeChar = state.match.characters[activeCharId]
  const activeDef = state.match.characterDefinitions[activeCharId]
  const actorName = activeDef?.name ?? activeParticipant.displayName

  // --- SELECIONAR SOBREVIVENTE ATIVO (Grupo 1: Ordem livre de ativação na Players' Phase) ---
  if (command.type === 'select_active_survivor') {
    const targetParticipant = state.match.participants.find(
      p =>
        (command.playerId !== undefined && p.playerId === command.playerId) ||
        (command.characterId !== undefined && p.characterId === command.characterId),
    )
    if (!targetParticipant) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_SURVIVOR',
        message: 'Sobrevivente não encontrado na partida.',
      }
    }
    const targetChar = state.match.characters[targetParticipant.characterId]
    if (!targetChar || targetChar.health <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'SURVIVOR_DEAD',
        message: `${targetParticipant.displayName} já foi eliminado.`,
      }
    }
    if (isSurvivorEscaped(state.match.mission, targetParticipant.characterId)) {
      return {
        ok: false,
        state,
        errorCode: 'SURVIVOR_ESCAPED',
        message: `${targetParticipant.displayName} já escapou pela Exit Zone.`,
      }
    }
    if (state.activatedPlayerIdsThisRound.includes(targetParticipant.playerId)) {
      return {
        ok: false,
        state,
        errorCode: 'ALREADY_ACTIVATED',
        message: `${targetParticipant.displayName} já concluiu sua ativação nesta rodada.`,
      }
    }

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          activePlayerId: targetParticipant.playerId,
          navigation: syncNavigationEntities(
            state.match.navigation,
            state.match.characters,
            targetParticipant.playerId,
          ),
        },
      },
      message: `Ativação alternada para ${targetParticipant.displayName}.`,
    }
  }

  // --- MOVER (Grupo 2: LoS, custo por zumbi na origem, movimento multi-zona parando em zumbis) ---
  if (command.type === 'move') {
    const originZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const moveCost = getMovementCostForZone(state, activeCharId, command.targetZoneId)

    // Verifica se usa Speed bonus move, Hit & Run, Typed Free Move, ou AP normal
    const hasSpeedBonus = (state.speedBonusMovesByChar[activeCharId] ?? 0) > 0
    const hasPendingHitRun = (activeChar.pendingHitAndRunMoves ?? 0) > 0
    const hasTypedFreeMove = canUseTypedFreeAction(getSurvivorFreeActions(activeChar), 'move')

    if (activeChar.actionsRemaining < moveCost.apCost) {
      const reason =
        moveCost.zombiePenalty > 0
          ? `${actorName} precisa de ${moveCost.apCost} PA para sair desta zona (${moveCost.zombiePenalty} zumbi(s) bloqueando), mas possui apenas ${activeChar.actionsRemaining} PA.`
          : `${actorName} não tem ações restantes neste turno.`
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: reason,
      }
    }

    const syncedNav = syncNavigationEntities(
      state.match.navigation,
      state.match.characters,
      state.match.activePlayerId,
    )

    let finalZoneId = command.targetZoneId
    let stoppedByZombie = false
    let nextNavBase: NavigationState

    if (command.pathZoneIds && command.pathZoneIds.length > 0) {
      const zombieZones = new Set<ZoneId>(
        state.match.enemies.filter(e => e.health > 0).map(e => e.zoneId),
      )
      const trace = traceMultiZoneMove(
        syncedNav.graph,
        originZone,
        command.pathZoneIds,
        zombieZones,
      )
      if (trace.stepsTaken === 0) {
        return {
          ok: false,
          state,
          errorCode: 'INVALID_MOVE',
          message: 'Caminho multi-zona inválido ou bloqueado.',
        }
      }
      finalZoneId = trace.stoppedZoneId
      stoppedByZombie = trace.stoppedByZombie
      nextNavBase = syncedNav
    } else {
      const res = moveEntity(
        syncedNav,
        {
          commandId: `solo-move-${state.match.revision + 1}`,
          entityId: activeCharId,
          playerId: state.match.activePlayerId,
          targetZoneId: command.targetZoneId,
        },
        {
          defaultCost: moveCost.apCost,
        },
      )
      if (!res.ok) {
        return {
          ok: false,
          state,
          errorCode: res.errorCode ?? 'INVALID_MOVE',
          message: res.errorMessage ?? 'Movimento inválido.',
        }
      }
      nextNavBase = res.state
    }

    const spent = Math.max(0, moveCost.apCost)
    let updatedChar: CharacterState = {
      ...activeChar,
      zoneId: finalZoneId,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - spent),
    }

    let nextSpeedBonus = state.speedBonusMovesByChar
    let nextFreeMoveUsed = state.match.freeMoveUsedByChar

    if (moveCost.usesFreeMove) {
      if (hasSpeedBonus) {
        nextSpeedBonus = {
          ...state.speedBonusMovesByChar,
          [activeCharId]: Math.max(0, (state.speedBonusMovesByChar[activeCharId] ?? 1) - 1),
        }
      } else if (hasPendingHitRun) {
        updatedChar = {
          ...updatedChar,
          pendingHitAndRunMoves: Math.max(0, (updatedChar.pendingHitAndRunMoves ?? 1) - 1),
        }
      } else if (hasTypedFreeMove) {
        const consumed = consumeTypedFreeAction(updatedChar, 'move')
        if (consumed.ok) {
          updatedChar = consumed.survivor
        }
        nextFreeMoveUsed = { ...(state.match.freeMoveUsedByChar ?? {}), [activeCharId]: true }
      } else {
        nextFreeMoveUsed = { ...(state.match.freeMoveUsedByChar ?? {}), [activeCharId]: true }
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: updatedChar,
    }

    const nextNav = syncNavigationEntities(nextNavBase, nextCharacters, state.match.activePlayerId)
    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: nextNav,
      characters: nextCharacters,
      freeMoveUsedByChar: nextFreeMoveUsed,
    }

    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    const nextState: SoloMatchState = {
      ...state,
      speedBonusMovesByChar: nextSpeedBonus,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
    }

    const stopNote = stoppedByZombie ? ' (parou ao entrar em zona com zumbis)' : ''
    const suffix =
      outcome.state.status === 'victory'
        ? ` Vitória: ${outcome.state.outcomeReason ?? 'Missão concluída!'}`
        : ''
    const costLabel =
      moveCost.usesFreeMove && spent === 0 ? 'movimento gratuito' : `-${spent} ação`

    return {
      ok: true,
      state: nextState,
      message: `${actorName} moveu para ${finalZoneId}${stopNote} (${costLabel}).${suffix}`,
    }
  }

  // --- ABRIR PORTA (Grupo 4: weapon.dice real, portas coloridas, resolveBuildingSpawn 54 cartas pulando Vault) ---
  if (command.type === 'open_door') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const door = state.match.navigation.graph.doors[command.doorId]
    if (!door) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_DOOR',
        message: `Porta "${command.doorId}" não encontrada.`,
      }
    }
    if (door.state === 'open') {
      return {
        ok: false,
        state,
        errorCode: 'DOOR_ALREADY_OPEN',
        message: `A porta "${command.doorId}" já está aberta.`,
      }
    }

    // Verifica portas coloridas da Quest
    const coloredDoorDef = (state.match.missionDefinition.coloredDoors ?? []).find(
      d => d.doorId === command.doorId,
    )
    const isColoredUnlocked =
      coloredDoorDef !== undefined &&
      (coloredDoorDef.unlockCondition.kind === 'always_openable' ||
        (state.match.mission.unlockedDoorIds ?? []).includes(command.doorId))

    if (door.state === 'locked' && !isColoredUnlocked) {
      return {
        ok: false,
        state,
        errorCode: 'DOOR_LOCKED',
        message: `A porta "${command.doorId}" está trancada até cumprir o objetivo correspondente da Quest.`,
      }
    }

    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    if (door.zones[0] !== actorZone && door.zones[1] !== actorZone) {
      return {
        ok: false,
        state,
        errorCode: 'NOT_ADJACENT',
        message: `${actorName} precisa estar adjacente à porta para abri-la.`,
      }
    }

    const inv = state.match.inventories[activeCharId]
    const opener = getBestDoorOpener(
      inv,
      state.match.equipmentDeck.definitions,
      activeDef?.bodySlotEquipmentId,
    )
    if (!opener) {
      return {
        ok: false,
        state,
        errorCode: 'NO_DOOR_OPENER',
        message: `${actorName} não possui equipamento nas mãos capaz de abrir portas (equipe uma arma corpo a corpo como Espada, Adaga, Machado ou Martelo).`,
      }
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    let rolls: readonly number[] = []
    let opened = true

    if (opener.mode === 'roll') {
      const accuracy = opener.accuracy ?? 4
      // Regra oficial p. 19: rola o número real de dados (`weapon.dice`) da arma!
      const rollRes = rollDice(Math.max(1, opener.dice), rng.next, { sides: 6, accuracy })
      rolls = rollRes.rolls
      opened = rollRes.hits > 0
    }

    const nextNoise = opener.noisy
      ? addNoise(state.match.noiseByZone, actorZone, 1)
      : (state.match.noiseByZone ?? {})

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    if (!opened) {
      const syncedNav = syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      )
      const attempt: SoloDoorAttemptSummary = {
        attemptId: `solo-door-${state.match.revision + 1}`,
        actorId: activeCharId,
        actorName,
        doorId: command.doorId,
        itemId: opener.itemId,
        itemName: opener.itemName,
        mode: opener.mode,
        rolls,
        accuracy: opener.accuracy,
        opened: false,
        noisy: opener.noisy,
        noiseZoneId: opener.noisy ? actorZone : null,
        revealedZones: [],
        spawnedEnemies: [],
      }

      return {
        ok: true,
        state: {
          ...state,
          rngCallsConsumed: rng.checkpoint().callsConsumed,
          freeReorganizeAllowedForCharId: null,
          match: {
            ...state.match,
            revision: state.match.revision + 1,
            navigation: syncedNav,
            characters: nextCharacters,
            noiseByZone: nextNoise,
          },
          lastDoorAttempt: attempt,
        },
        doorAttempt: attempt,
        message: `${actorName} tentou arrombar a porta com ${opener.itemName} (dados: [${rolls.join(', ')}], precisava ${opener.accuracy}+) e falhou${opener.noisy ? ' — gerou barulho!' : ''} (-1 ação).`,
      }
    }

    // Se era uma porta colorida desbloqueada que ainda estava com state 'locked' no grafo, passa para 'closed' antes de abrir
    const navForOpen: NavigationState =
      door.state === 'locked' && isColoredUnlocked
        ? {
            ...state.match.navigation,
            graph: {
              ...state.match.navigation.graph,
              doors: {
                ...state.match.navigation.graph.doors,
                [command.doorId]: { ...door, state: 'closed' },
              },
            },
          }
        : state.match.navigation

    const syncedBeforeOpen = syncNavigationEntities(
      navForOpen,
      state.match.characters,
      state.match.activePlayerId,
    )
    const openRes = openDoor(syncedBeforeOpen, {
      commandId: `solo-door-${state.match.revision + 1}`,
      entityId: activeCharId,
      playerId: state.match.activePlayerId,
      doorId: command.doorId,
    })

    if (!openRes.ok) {
      return {
        ok: false,
        state,
        errorCode: openRes.errorCode ?? 'INVALID_DOOR',
        message: openRes.errorMessage ?? 'Não foi possível abrir a porta.',
      }
    }

    const syncedAfterOpen = syncNavigationEntities(
      openRes.state,
      nextCharacters,
      state.match.activePlayerId,
    )

    // Atualiza missão se for porta colorida
    let nextMission = state.match.mission
    if (coloredDoorDef) {
      const mRes = applyMissionCommand(
        state.match.missionDefinition,
        syncMissionSurvivors(nextMission, state.match, state.spawnTokens),
        { type: 'OPEN_COLORED_DOOR', survivorId: activeCharId, doorId: command.doorId },
      )
      if (mRes.ok) nextMission = mRes.state
    }

    const buildingZones = collectBuildingComponent(syncedAfterOpen.graph, [
      door.zones[0],
      door.zones[1],
    ])
    const prevRevealed = new Set(state.match.revealedZones ?? [])
    const newlyRevealed = buildingZones.filter(z => !prevRevealed.has(z))
    const nextRevealed = [...new Set([...prevRevealed, ...newlyRevealed])].sort(compareIds)

    let nextSpawning = state.match.spawning
    let nextZombieDeck = state.zombieDeck
    let nextSpawnTokens = state.spawnTokens
    let nextEnemies = state.match.enemies
    let spawnedInRooms: SoloSpawnedEnemySummary[] = []
    let skippedVaultZones: readonly ZoneId[] = []
    let drawnSpawnCardIds: readonly string[] = []

    if (newlyRevealed.length > 0) {
      const orderedRooms =
        command.roomOrder && command.roomOrder.length > 0
          ? [
              ...command.roomOrder.filter(z => newlyRevealed.includes(z)),
              ...newlyRevealed.filter(z => !command.roomOrder!.includes(z)),
            ]
          : newlyRevealed

      const topDanger = highestDangerLevel(Object.values(nextCharacters))
      const buildingSpawnRes = resolveBuildingSpawn(
        {
          spawnState: nextSpawning,
          deck: nextZombieDeck,
          spawnTokens: nextSpawnTokens,
        },
        orderedRooms,
        {
          dangerLevel: topDanger,
          random: rng.next,
          graph: syncedAfterOpen.graph,
        },
      )

      nextSpawning = buildingSpawnRes.spawnState
      nextZombieDeck = buildingSpawnRes.deck
      nextSpawnTokens = buildingSpawnRes.spawnTokens
      skippedVaultZones = buildingSpawnRes.skippedVaultZoneIds
      drawnSpawnCardIds = buildingSpawnRes.drawnCards.map(c => c.cardId)

      const addedEnemies: EnemyState[] = buildingSpawnRes.spawnedEnemies.map(rec => {
        const def = state.match.enemyDefinitions[rec.typeId]
        const necroToken =
          rec.typeId === 'necromancer'
            ? nextSpawnTokens.find(t => t.ownerNecromancerId === rec.id)
            : undefined
        return {
          id: rec.id,
          typeId: rec.typeId,
          zoneId: rec.zoneId,
          health: def?.maxHealth ?? 1,
          ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
          ...(necroToken ? { necromancerSpawnTokenId: necroToken.id } : {}),
        }
      })

      nextEnemies = [...nextEnemies, ...addedEnemies]
      spawnedInRooms = addedEnemies.map(e => ({ id: e.id, typeId: e.typeId, zoneId: e.zoneId }))
    }

    const attempt: SoloDoorAttemptSummary = {
      attemptId: `solo-door-${state.match.revision + 1}`,
      actorId: activeCharId,
      actorName,
      doorId: command.doorId,
      itemId: opener.itemId,
      itemName: opener.itemName,
      mode: opener.mode,
      rolls,
      accuracy: opener.accuracy,
      opened: true,
      noisy: opener.noisy,
      noiseZoneId: opener.noisy ? actorZone : null,
      revealedZones: newlyRevealed,
      skippedVaultZones,
      spawnedEnemies: spawnedInRooms,
      drawnSpawnCardIds,
    }

    const rollText = opener.mode === 'roll' ? ` (dados: [${rolls.join(', ')}])` : ' (automático)'
    const spawnText =
      spawnedInRooms.length > 0
        ? ` ${spawnedInRooms.length} zumbi(s) surgiram nos cômodos revelados!`
        : ''
    const noiseText = opener.noisy ? ' Barulho gerado.' : ''

    return {
      ok: true,
      state: {
        ...state,
        rngCallsConsumed: rng.checkpoint().callsConsumed,
        zombieDeck: nextZombieDeck,
        spawnTokens: nextSpawnTokens,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncedAfterOpen,
          mission: nextMission,
          characters: nextCharacters,
          noiseByZone: nextNoise,
          revealedZones: nextRevealed,
          spawning: nextSpawning,
          enemies: nextEnemies,
        },
        stats: {
          ...state.stats,
          doorsOpened: state.stats.doorsOpened + 1,
        },
        lastDoorAttempt: attempt,
      },
      doorAttempt: attempt,
      message: `${actorName} abriu a porta com ${opener.itemName}${rollText}.${noiseText}${spawnText} (-1 ação).`,
    }
  }

  // --- BUSCAR EQUIPAMENTOS (Grupo 3: bloqueia Vault, reshuffle, Aaahh!! spawna Walker, inventário cheio 8/8, reorg grátis) ---
  if (command.type === 'search') {
    const actionCheck = consumeActionOrTypedFree(activeChar, 'search', 1)
    if (!actionCheck.ok) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes neste turno.`,
      }
    }

    const eligibility = canSurvivorSearch(state, activeCharId)
    if (!eligibility.allowed) {
      return {
        ok: false,
        state,
        errorCode: eligibility.code ?? 'SEARCH_NOT_ALLOWED',
        message: eligibility.reason ?? 'Não é possível buscar equipamentos aqui.',
      }
    }

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const inv = state.match.inventories[activeCharId]
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const hasTorch = inv.hands.some(item => {
      const def = resolveItemDef(state, item.definitionId)
      return Boolean((def?.metadata as Record<string, unknown> | undefined)?.searchBonusCards)
    })
    const searchMods = getSurvivorSearchModifiers(activeChar)
    const drawsTarget = 1 + (hasTorch ? 1 : 0) + searchMods.extraCards

    let currentDeck = state.match.equipmentDeck
    let currentInv = inv
    let nextSpawning = state.match.spawning
    let nextEnemies = [...state.match.enemies]
    let pendingLoot: SoloMatchState['pendingSearchLoot'] = null
    const foundNames: string[] = []
    let ambushCount = 0

    for (let i = 0; i < drawsTarget; i++) {
      const freeSlots = getFreeCapacity(currentInv)
      if (freeSlots > 0) {
        const searchRes = searchItem(currentDeck, currentInv, {
          random: rng.next,
          preferSlot: command.preferSlot ?? 'backpack',
          reshuffleDiscardWhenEmpty: true,
        })
        if (!searchRes.ok || !searchRes.item) {
          if (i === 0) {
            return {
              ok: false,
              state,
              errorCode: searchRes.errorCode ?? 'DECK_EXHAUSTED',
              message: searchRes.errorMessage ?? 'Não foi possível buscar equipamentos nesta zona.',
            }
          }
          break
        }
        currentDeck = searchRes.deck
        currentInv = searchRes.inventory
        if (searchRes.ambush) {
          ambushCount += 1
          const walkerSpawn = resolveSpawn(nextSpawning, {
            typeId: 'walker',
            zoneId: actorZone,
            count: 1,
            exhaustionPolicy: 'partial_and_extra_activation',
          })
          if (walkerSpawn.ok) {
            nextSpawning = walkerSpawn.state
            for (const rec of walkerSpawn.spawnedEnemies) {
              nextEnemies.push({
                id: rec.id,
                typeId: rec.typeId,
                zoneId: rec.zoneId,
                health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
              })
            }
          }
          foundNames.push('Aaahh!! (1 Lerdo surgiu!)')
        } else {
          const itemDef = resolveItemDef(state, searchRes.item.definitionId)
          foundNames.push(itemDef?.name ?? searchRes.item.definitionId)
        }
      } else {
        // Inventário cheio (8/8 ou mãos+mochila cheias): compra a carta e resolve escolha de descarte (p. 19)
        const drawRes = drawEquipmentCard(currentDeck, {
          random: rng.next,
          reshuffleDiscardWhenEmpty: true,
        })
        if (!drawRes.ok) {
          if (i === 0) {
            return {
              ok: false,
              state,
              errorCode: 'DECK_EXHAUSTED',
              message: drawRes.errorMessage ?? 'Baralho de equipamentos esgotado.',
            }
          }
          break
        }
        currentDeck = drawRes.deck
        if (drawRes.ambush) {
          ambushCount += 1
          const walkerSpawn = resolveSpawn(nextSpawning, {
            typeId: 'walker',
            zoneId: actorZone,
            count: 1,
            exhaustionPolicy: 'partial_and_extra_activation',
          })
          if (walkerSpawn.ok) {
            nextSpawning = walkerSpawn.state
            for (const rec of walkerSpawn.spawnedEnemies) {
              nextEnemies.push({
                id: rec.id,
                typeId: rec.typeId,
                zoneId: rec.zoneId,
                health: state.match.enemyDefinitions[rec.typeId]?.maxHealth ?? 1,
              })
            }
          }
          foundNames.push('Aaahh!! (1 Lerdo surgiu!)')
        } else if (command.discardCardId !== undefined) {
          const lootRes = resolveSearchLoot(
            currentInv,
            drawRes.card,
            command.discardCardId,
            {
              ...getBodyContextForCharacter(state, activeCharId),
              preferSlot: command.preferSlot ?? 'backpack',
            },
          )
          if (!lootRes.ok) {
            return {
              ok: false,
              state,
              errorCode: lootRes.errorCode ?? 'INVENTORY_FULL',
              message: lootRes.errorMessage ?? 'Não foi possível resolver o loot da busca.',
            }
          }
          currentInv = lootRes.inventory
          if (lootRes.discardedCard) {
            currentDeck = discardEquipmentCard(currentDeck, lootRes.discardedCard)
          }
          const itemDef = resolveItemDef(state, drawRes.card.definitionId)
          foundNames.push(itemDef?.name ?? drawRes.card.definitionId)
        } else {
          // Fica pendente para resolve_search_loot
          pendingLoot = {
            survivorId: activeCharId,
            drawnCard: drawRes.card,
            remainingDraws: drawsTarget - i - 1,
          }
          const itemDef = resolveItemDef(state, drawRes.card.definitionId)
          foundNames.push(`${itemDef?.name ?? drawRes.card.definitionId} (escolha descarte)`)
          break
        }
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: actionCheck.survivor,
    }

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      pendingSearchLoot: pendingLoot,
      freeReorganizeAllowedForCharId: activeCharId,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        equipmentDeck: currentDeck,
        inventories: {
          ...state.match.inventories,
          [activeCharId]: currentInv,
        },
        characters: nextCharacters,
        spawning: nextSpawning,
        enemies: nextEnemies,
        searchedThisTurnByChar: {
          ...(state.match.searchedThisTurnByChar ?? {}),
          [activeCharId]: true,
        },
      },
      stats: {
        ...state.stats,
        searchesPerformed: state.stats.searchesPerformed + 1,
      },
    }

    const costLabel = actionCheck.usedFreeAction ? 'ação gratuita' : '-1 ação'
    return {
      ok: true,
      state: nextState,
      message: `${actorName} vasculhou o cômodo e encontrou ${foundNames.join(' e ')}${ambushCount > 0 ? ' [Emboscada!]' : ''} (${costLabel}).`,
    }
  }

  // --- RESOLVER LOOT DE BUSCA COM INVENTÁRIO CHEIO (Grupo 3) ---
  if (command.type === 'resolve_search_loot') {
    const pending = state.pendingSearchLoot
    if (!pending || pending.survivorId !== activeCharId) {
      return {
        ok: false,
        state,
        errorCode: 'NO_PENDING_SEARCH_LOOT',
        message: 'Não há carta pendente de busca para resolver.',
      }
    }
    const lootRes = resolveSearchLoot(
      state.match.inventories[activeCharId],
      pending.drawnCard,
      command.discardCardId,
      {
        ...getBodyContextForCharacter(state, activeCharId),
        ...(command.preferSlot ? { preferSlot: command.preferSlot } : {}),
      },
    )
    if (!lootRes.ok) {
      return {
        ok: false,
        state,
        errorCode: lootRes.errorCode ?? 'INVENTORY_FULL',
        message: lootRes.errorMessage ?? 'Não foi possível resolver o descarte da busca.',
      }
    }
    let nextDeck = state.match.equipmentDeck
    let discardXp = 0
    if (lootRes.discardedCard) {
      nextDeck = discardEquipmentCard(nextDeck, lootRes.discardedCard)
      discardXp = resolveDiscardXpBonus(lootRes.discardedCard, nextDeck.definitions)
    }

    let nextCharacters = state.match.characters
    if (discardXp > 0) {
      const xpRes = awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree)
      nextCharacters = {
        ...state.match.characters,
        [activeCharId]: xpRes.survivor,
      }
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: lootRes.inventory,
      },
      characters: nextCharacters,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    return {
      ok: true,
      state: {
        ...state,
        pendingSearchLoot: null,
        freeReorganizeAllowedForCharId: activeCharId,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + discardXp,
        },
      },
      message:
        discardXp > 0
          ? `${actorName} resolveu o equipamento encontrado na busca e ganhou +${discardXp} XP pelo descarte.`
          : `${actorName} resolveu o equipamento encontrado na busca.`,
    }
  }

  // --- EQUIPAR (Grupo 3: suporta slot Body / Three Hands) ---
  if (command.type === 'equip') {
    const isFree = state.freeReorganizeAllowedForCharId === activeCharId
    if (!isFree && activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para equipar.`,
      }
    }
    const res = equipItem(
      state.match.inventories[activeCharId],
      command.instanceId,
      command.targetSlot ?? 'hands',
      state.match.equipmentDeck.definitions,
      activeDef?.bodySlotEquipmentId
        ? { characterSpecialBodyItemId: activeDef.bodySlotEquipmentId }
        : undefined,
    )
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_EQUIP',
        message: res.errorMessage ?? 'Não foi possível equipar o item.',
      }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: isFree
          ? activeChar.actionsRemaining
          : Math.max(0, activeChar.actionsRemaining - 1),
      },
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} equipou um item (${isFree ? 'reorganização grátis' : '-1 ação'}).`,
    }
  }

  // --- DESEQUIPAR ---
  if (command.type === 'unequip') {
    const isFree = state.freeReorganizeAllowedForCharId === activeCharId
    if (!isFree && activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para guardar o item.`,
      }
    }
    const res = unequipItem(state.match.inventories[activeCharId], command.instanceId)
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_UNEQUIP',
        message: res.errorMessage ?? 'Não foi possível desequipar o item.',
      }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: isFree
          ? activeChar.actionsRemaining
          : Math.max(0, activeChar.actionsRemaining - 1),
      },
    }
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          inventories: {
            ...state.match.inventories,
            [activeCharId]: res.inventory,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} guardou o item na mochila (${isFree ? 'reorganização grátis' : '-1 ação'}).`,
    }
  }

  // --- DESCARTAR ITEM (Grupo 3: 0 AP a qualquer momento, excluindo Vault do discardPile principal) ---
  if (command.type === 'discard' || command.type === 'discard_item') {
    const res = discardItemFree(state.match.inventories[activeCharId], command.instanceId)
    if (!res.ok || !res.discardedCard) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'INVALID_DISCARD',
        message: res.errorMessage ?? 'Não foi possível descartar o item.',
      }
    }
    const nextDeck = discardEquipmentCard(state.match.equipmentDeck, res.discardedCard)
    const discardXp = resolveDiscardXpBonus(res.discardedCard, nextDeck.definitions)
    const discardedDef = nextDeck.definitions[res.discardedCard.definitionId]
    const discardedName = discardedDef?.name ?? res.discardedCard.definitionId

    let nextCharacters = state.match.characters
    if (discardXp > 0) {
      const xpRes = awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree)
      nextCharacters = {
        ...state.match.characters,
        [activeCharId]: xpRes.survivor,
      }
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: res.inventory,
      },
      characters: nextCharacters,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + discardXp,
        },
      },
      message:
        discardXp > 0
          ? `${actorName} descartou ${discardedName} e ganhou +${discardXp} XP (gratuito).`
          : `${actorName} descartou um item (gratuito).`,
    }
  }

  // --- REORGANIZAR INVENTÁRIO (Grupo 3: 1 AP ou gratuito pós-Search / pós-Trade) ---
  if (command.type === 'reorganize') {
    const isFree =
      command.free === true || state.freeReorganizeAllowedForCharId === activeCharId
    if (!isFree && activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para reorganizar o inventário.`,
      }
    }
    const reorgRes = reorganizeInventory(
      state.match.inventories[activeCharId],
      command.operations,
      {
        ...getBodyContextForCharacter(state, activeCharId),
        free: isFree,
        reason: isFree ? 'post_search' : 'action',
      },
    )
    if (!reorgRes.ok) {
      return {
        ok: false,
        state,
        errorCode: reorgRes.errorCode ?? 'INVALID_REORGANIZE',
        message: reorgRes.errorMessage ?? 'Não foi possível reorganizar o inventário.',
      }
    }

    let nextDeck = state.match.equipmentDeck
    let discardXp = 0
    for (const card of reorgRes.discardedCards) {
      nextDeck = discardEquipmentCard(nextDeck, card)
      discardXp += resolveDiscardXpBonus(card, nextDeck.definitions)
    }

    const charAfterReorg: CharacterState = {
      ...activeChar,
      actionsRemaining: isFree
        ? activeChar.actionsRemaining
        : Math.max(0, activeChar.actionsRemaining - 1),
    }
    const finalActorChar =
      discardXp > 0
        ? awardSurvivorXp(charAfterReorg, discardXp, activeDef?.skillTree).survivor
        : charAfterReorg

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: finalActorChar,
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: reorgRes.inventory,
      },
      characters: nextCharacters,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: isFree ? state.freeReorganizeAllowedForCharId : null,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + discardXp,
        },
      },
      message:
        discardXp > 0
          ? `${actorName} reorganizou o inventário (${isFree ? 'gratuito' : '-1 ação'}) e ganhou +${discardXp} XP pelo descarte.`
          : `${actorName} reorganizou o inventário (${isFree ? 'gratuito' : '-1 ação'}).`,
    }
  }

  // --- TROCA / REORGANIZAÇÃO UNIFICADA (Grupo 3: 1 AP, troca assimétrica + reorganização grátis de ambos) ---
  if (command.type === 'trade') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para trocar equipamentos.`,
      }
    }
    const targetChar = state.match.characters[command.targetCharacterId]
    const targetInv = state.match.inventories[command.targetCharacterId]
    if (!targetChar || !targetInv || targetChar.health <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_TARGET',
        message: `Sobrevivente alvo "${command.targetCharacterId}" inválido ou eliminado.`,
      }
    }

    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const targetZone =
      state.match.navigation.entities[command.targetCharacterId]?.zoneId ?? targetChar.zoneId

    const tradeRes = tradeAndReorganize(
      state.match.inventories[activeCharId],
      targetInv,
      {
        giveToB: command.giveToTarget,
        giveToA: command.giveToActor,
        reorganizeA: command.reorganizeActor,
        reorganizeB: command.reorganizeTarget,
        requireSameZone: true,
        zoneIdA: actorZone,
        zoneIdB: targetZone,
        definitions: state.match.equipmentDeck.definitions,
        bodyContextA: getBodyContextForCharacter(state, activeCharId),
        bodyContextB: getBodyContextForCharacter(state, command.targetCharacterId),
      },
    )
    if (!tradeRes.ok) {
      return {
        ok: false,
        state,
        errorCode: tradeRes.errorCode ?? 'INVALID_TRADE',
        message: tradeRes.errorMessage ?? 'Não foi possível concluir a troca de equipamentos.',
      }
    }

    let nextDeck = state.match.equipmentDeck
    for (const card of tradeRes.discardedCards) {
      nextDeck = discardEquipmentCard(nextDeck, card)
    }
    const discardXpA = tradeRes.discardedCardsA.reduce(
      (sum, card) => sum + resolveDiscardXpBonus(card, nextDeck.definitions),
      0,
    )
    const discardXpB = tradeRes.discardedCardsB.reduce(
      (sum, card) => sum + resolveDiscardXpBonus(card, nextDeck.definitions),
      0,
    )
    const actorAfterTrade: CharacterState = {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    }
    const finalActor =
      discardXpA > 0
        ? awardSurvivorXp(actorAfterTrade, discardXpA, activeDef?.skillTree).survivor
        : actorAfterTrade
    const targetDef = state.match.characterDefinitions[command.targetCharacterId]
    const finalTarget =
      discardXpB > 0
        ? awardSurvivorXp(targetChar, discardXpB, targetDef?.skillTree).survivor
        : targetChar

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: finalActor,
      [command.targetCharacterId]: finalTarget,
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: tradeRes.invA,
        [command.targetCharacterId]: tradeRes.invB,
      },
      characters: nextCharacters,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: activeCharId,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + discardXpA + discardXpB,
        },
      },
      message: `${actorName} trocou e reorganizou equipamentos com ${state.match.characterDefinitions[command.targetCharacterId]?.name ?? command.targetCharacterId} (-1 ação).`,
    }
  }

  // --- CONSUMIR COMIDA (Grupo 3: 1 AP, descarta comida e ganha +1 XP via awardSurvivorXp) ---
  if (command.type === 'consume_food') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para consumir provisões.`,
      }
    }

    const foodRes = consumeFoodForXp(
      state.match.inventories[activeCharId],
      command.instanceId,
      state.match.equipmentDeck.definitions,
    )
    if (!foodRes.ok || !foodRes.discardedCard) {
      return {
        ok: false,
        state,
        errorCode: foodRes.errorCode ?? 'INVALID_ITEM',
        message: foodRes.errorMessage ?? 'Item não é uma provisão consumível.',
      }
    }

    const nextDeck = discardEquipmentCard(state.match.equipmentDeck, foodRes.discardedCard)
    const charAfterSpend: CharacterState = {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    }
    const xpRes = awardSurvivorXp(charAfterSpend, foodRes.xpGained, activeDef?.skillTree)

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: xpRes.survivor,
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: nextDeck,
      inventories: {
        ...state.match.inventories,
        [activeCharId]: foodRes.inventory,
      },
      characters: nextCharacters,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + foodRes.xpGained,
        },
      },
      message: `${actorName} consumiu provisão e ganhou +${foodRes.xpGained} XP (-1 ação).`,
    }
  }

  // --- FAZER BARULHO (Grupo 4: 1 AP, +1 Noise token na zona) ---
  if (command.type === 'make_noise') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para fazer barulho.`,
      }
    }
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }
    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          characters: nextCharacters,
          noiseByZone: addNoise(state.match.noiseByZone, actorZone, 1),
        },
      },
      message: `${actorName} fez barulho na zona ${actorZone} (-1 ação).`,
    }
  }

  // --- CONJURAR ENCANTAMENTO (Grupo 4: healing, invisibility, repulse, speed — LoS, 1x/turno/cópia, Free Enchantment) ---
  if (command.type === 'cast_enchantment') {
    const inv = state.match.inventories[activeCharId]
    const handCopy = command.copyInstanceId
      ? inv.hands.find(i => i.instanceId === command.copyInstanceId)
      : inv.hands.find(i => i.definitionId === command.enchantmentId)

    const isFreeEnchant = canUseTypedFreeAction(getSurvivorFreeActions(activeChar), 'enchantment')
    if (!isFreeEnchant && activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para conjurar encantamento.`,
      }
    }

    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const targetSurvivorId = command.targetSurvivorId ?? activeCharId
    const targetChar = state.match.characters[targetSurvivorId]
    const targetZoneId =
      command.targetZoneId ??
      (targetChar
        ? (state.match.navigation.entities[targetSurvivorId]?.zoneId ?? targetChar.zoneId)
        : actorZone)

    const distance = getDistance(state.match.navigation.graph, actorZone, targetZoneId) ?? 99
    const los =
      actorZone === targetZoneId ||
      hasLineOfSight(state.match.navigation.graph, actorZone, targetZoneId)

    const zombiesInTarget: CombatZoneEnemy[] = state.match.enemies
      .filter(e => e.health > 0 && e.zoneId === targetZoneId)
      .map(e => ({
        id: e.id,
        category: e.typeId as ZombieCategory,
      }))

    const castRes = castEnchantment({
      enchantmentId: command.enchantmentId,
      copyInstanceId: handCopy?.instanceId ?? command.copyInstanceId ?? `${command.enchantmentId}-missing`,
      casterSurvivorId: activeCharId,
      casterZoneId: actorZone,
      equippedInHand: Boolean(handCopy),
      hasLineOfSight: los,
      distance,
      castCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn,
      targetSurvivorId,
      targetSurvivorWounds: targetChar ? Math.max(0, targetChar.maxHealth - targetChar.health) : 0,
      targetZoneId,
      zombiesInTargetZone: zombiesInTarget,
      repulseDestinationZoneId: command.repulseDestinationZoneId,
      graph: state.match.navigation.graph,
      isFreeEnchantmentAction: isFreeEnchant,
    })

    if (!castRes.ok || !castRes.effect) {
      return {
        ok: false,
        state,
        errorCode: castRes.errorCode ?? 'ENCHANTMENT_FAILED',
        message: castRes.errorMessage ?? 'Não foi possível conjurar o encantamento.',
      }
    }

    const actionRes = consumeActionOrTypedFree(activeChar, 'enchantment', castRes.actionCost)
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: actionRes.survivor,
    }
    let nextEnemies = state.match.enemies
    let nextInvisible = state.invisibleSurvivorIds
    let nextSpeedBonus = state.speedBonusMovesByChar

    if (castRes.effect.type === 'HEALING') {
      const healedTarget = nextCharacters[castRes.effect.targetSurvivorId]
      if (healedTarget && healedTarget.health > 0) {
        nextCharacters[castRes.effect.targetSurvivorId] = {
          ...healedTarget,
          health: Math.min(healedTarget.maxHealth, healedTarget.health + castRes.effect.woundsHealed),
        }
      }
    } else if (castRes.effect.type === 'INVISIBILITY') {
      if (!nextInvisible.includes(castRes.effect.targetSurvivorId)) {
        nextInvisible = [...nextInvisible, castRes.effect.targetSurvivorId]
      }
    } else if (castRes.effect.type === 'REPULSE') {
      const pushedSet = new Set(castRes.effect.pushedZombieIds)
      const destZone = castRes.effect.toZoneId
      nextEnemies = state.match.enemies.map(e =>
        pushedSet.has(e.id) ? { ...e, zoneId: destZone } : e,
      )
    } else if (castRes.effect.type === 'SPEED') {
      const tId = castRes.effect.targetSurvivorId
      nextSpeedBonus = {
        ...nextSpeedBonus,
        [tId]: (nextSpeedBonus[tId] ?? 0) + castRes.effect.freeMoveActionsGranted,
      }
    }

    return {
      ok: true,
      state: {
        ...state,
        castEnchantmentCopyIdsThisTurn: castRes.nextCastCopyIdsThisTurn,
        invisibleSurvivorIds: nextInvisible,
        speedBonusMovesByChar: nextSpeedBonus,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          characters: nextCharacters,
          enemies: nextEnemies,
        },
      },
      message: `${actorName} conjurou ${command.enchantmentId} (${castRes.actionCost === 0 ? 'ação gratuita' : '-1 ação'}).`,
    }
  }

  // --- COLETAR OBJETIVO (Grupo 4: 1 AP, +5 XP, revela cor, destrava portas coloridas, ativa spawns e gatilhos da Quest) ---
  if (command.type === 'pickup_objective') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para coletar o objetivo.`,
      }
    }
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const objectiveId =
      command.objectiveId ??
      Object.values(state.match.mission.objectiveTokens ?? {}).find(
        t => !t.taken && t.zoneId === actorZone,
      )?.id

    if (!objectiveId) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_OBJECTIVE',
        message: `Não há token de objetivo disponível na zona ${actorZone}.`,
      }
    }

    const prevToken = state.match.mission.objectiveTokens?.[objectiveId]
    const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
    const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
      type: 'TAKE_OBJECTIVE',
      survivorId: activeCharId,
      objectiveId,
    })
    if (!missionRes.ok) {
      return {
        ok: false,
        state,
        errorCode: missionRes.errorCode ?? 'INVALID_OBJECTIVE',
        message: missionRes.errorMessage ?? 'Não foi possível coletar o objetivo.',
      }
    }

    const takenEvent = missionRes.events.find(e => e.type === 'OBJECTIVE_TAKEN')
    const xpAwarded = takenEvent && takenEvent.type === 'OBJECTIVE_TAKEN' ? takenEvent.xpAwarded : 5
    const revealedColor =
      takenEvent && takenEvent.type === 'OBJECTIVE_TAKEN' ? takenEvent.color : prevToken?.color ?? 'red'

    const charAfterSpend: CharacterState = {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    }
    const xpRes = awardSurvivorXp(charAfterSpend, xpAwarded, activeDef?.skillTree)

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: xpRes.survivor,
    }

    // Destrava portas coloridas no grafo se DOOR_UNLOCKED foi emitido
    const nextDoors = { ...state.match.navigation.graph.doors }
    const unlockedDoors: string[] = []
    for (const ev of missionRes.events) {
      if (ev.type === 'DOOR_UNLOCKED' && nextDoors[ev.doorId]?.state === 'locked') {
        nextDoors[ev.doorId] = { ...nextDoors[ev.doorId], state: 'closed' }
        unlockedDoors.push(ev.doorId)
      }
    }

    // Ativa tokens de spawn coloridos se SPAWN_ZONE_ACTIVATED foi emitido
    const activatedColors = new Set(missionRes.state.activatedSpawnColors ?? [])
    const nextSpawnTokens = state.spawnTokens.map(token =>
      token.kind === 'colored' && activatedColors.has(token.color as 'blue' | 'green')
        ? { ...token, active: true }
        : token,
    )
    const nextActiveSpawnZones = nextSpawnTokens.filter(t => t.active).map(t => t.zoneId)

    // Processa gatilhos especiais de Quest (QUEST_RULE_TRIGGERED) preservando conservação de miniaturas e cartas
    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    let nextSpawning = state.match.spawning
    let nextZombieDeck = state.zombieDeck
    let nextEnemies = [...state.match.enemies]
    let nextInventories: Readonly<Record<string, InventoryState>> = state.match.inventories
    let nextEquipmentDeck = state.match.equipmentDeck
    const triggerNotes: string[] = []
    const topDanger = highestDangerLevel(Object.values(nextCharacters))

    for (const ev of missionRes.events) {
      if (ev.type !== 'QUEST_RULE_TRIGGERED') continue
      const targetZone = ev.zoneId ?? actorZone

      if (ev.triggerKind === 'spawn_necromancer_or_abomination') {
        let spawned = resolveSpawn(nextSpawning, {
          typeId: 'necromancer',
          zoneId: targetZone,
          count: 1,
          exhaustionPolicy: 'cap_to_available',
        })
        if (!spawned.ok || spawned.spawnedEnemies.length === 0) {
          spawned = resolveSpawn(nextSpawning, {
            typeId: 'abomination',
            zoneId: targetZone,
            count: 1,
            exhaustionPolicy: 'cap_to_available',
          })
        }
        if (spawned.ok && spawned.spawnedEnemies.length > 0) {
          nextSpawning = spawned.state
          for (const rec of spawned.spawnedEnemies) {
            const def = state.match.enemyDefinitions[rec.typeId]
            nextEnemies.push({
              id: rec.id,
              typeId: rec.typeId,
              zoneId: rec.zoneId,
              health: def?.maxHealth ?? 1,
              ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
            })
            triggerNotes.push(`${def?.name ?? rec.typeId} surgiu em ${rec.zoneId}!`)
          }
        }
      } else if (ev.triggerKind === 'immediate_zombie_spawn') {
        const bRes = resolveBuildingSpawn(
          {
            spawnState: nextSpawning,
            deck: nextZombieDeck,
            spawnTokens: nextSpawnTokens,
          },
          [targetZone],
          {
            dangerLevel: topDanger,
            random: rng.next,
            graph: { ...state.match.navigation.graph, doors: nextDoors },
          },
        )
        nextSpawning = bRes.spawnState
        nextZombieDeck = bRes.deck
        for (const rec of bRes.spawnedEnemies) {
          const def = state.match.enemyDefinitions[rec.typeId]
          nextEnemies.push({
            id: rec.id,
            typeId: rec.typeId,
            zoneId: rec.zoneId,
            health: def?.maxHealth ?? 1,
            ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
          })
        }
        if (bRes.spawnedEnemies.length > 0) {
          triggerNotes.push(`${bRes.spawnedEnemies.length} zumbi(s) surgiram em ${targetZone}!`)
        }
      } else if (ev.triggerKind === 'grant_free_dragon_bile') {
        const inv = nextInventories[activeCharId]
        if (inv && getFreeCapacity(inv) > 0) {
          const inDrawIdx = nextEquipmentDeck.drawPile.findIndex(c => c.definitionId === 'dragon-bile')
          const inDiscardIdx =
            inDrawIdx === -1
              ? nextEquipmentDeck.discardPile.findIndex(c => c.definitionId === 'dragon-bile')
              : -1
          if (inDrawIdx !== -1 || inDiscardIdx !== -1) {
            const card =
              inDrawIdx !== -1
                ? nextEquipmentDeck.drawPile[inDrawIdx]
                : nextEquipmentDeck.discardPile[inDiscardIdx]
            const nextDrawPile =
              inDrawIdx !== -1
                ? nextEquipmentDeck.drawPile.filter((_, i) => i !== inDrawIdx)
                : nextEquipmentDeck.drawPile
            const nextDiscardPile =
              inDiscardIdx !== -1
                ? nextEquipmentDeck.discardPile.filter((_, i) => i !== inDiscardIdx)
                : nextEquipmentDeck.discardPile
            const lootRes = resolveSearchLoot(inv, card, undefined, {
              ...getBodyContextForCharacter(state, activeCharId),
              preferSlot: 'backpack',
            })
            if (lootRes.ok) {
              nextEquipmentDeck = {
                ...nextEquipmentDeck,
                drawPile: nextDrawPile,
                discardPile: nextDiscardPile,
              }
              nextInventories = { ...nextInventories, [activeCharId]: lootRes.inventory }
              triggerNotes.push('Bile de Dragão obtida!')
            }
          }
        }
      }
    }

    const nextNav = syncNavigationEntities(
      {
        ...state.match.navigation,
        graph: { ...state.match.navigation.graph, doors: nextDoors },
      },
      nextCharacters,
      state.match.activePlayerId,
    )

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: nextNav,
      mission: missionRes.state,
      characters: nextCharacters,
      inventories: nextInventories,
      equipmentDeck: nextEquipmentDeck,
      spawning: nextSpawning,
      enemies: nextEnemies,
      spawnZones: nextActiveSpawnZones,
    }
    const reSyncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, nextSpawnTokens)
    const finalOutcome =
      reSyncedMission.status === 'in_progress'
        ? evaluateMissionOutcome(nextMatchBase.missionDefinition, reSyncedMission, false).state
        : reSyncedMission

    const colorLabel =
      revealedColor === 'blue' ? 'Azul' : revealedColor === 'green' ? 'Verde' : 'Vermelho'
    const details: string[] = [`+${xpAwarded} XP`, '-1 ação']
    if (unlockedDoors.length > 0) {
      details.push(`porta ${colorLabel.toLowerCase()} destrancada`)
    }
    if (missionRes.events.some(e => e.type === 'SPAWN_ZONE_ACTIVATED')) {
      details.push(`spawn ${colorLabel.toLowerCase()} ativado`)
    }
    const triggerSuffix = triggerNotes.length > 0 ? ` ${triggerNotes.join(' ')}` : ''
    const victorySuffix =
      finalOutcome.status === 'victory'
        ? ` Vitória: ${finalOutcome.outcomeReason ?? 'Missão concluída!'}`
        : ''

    return {
      ok: true,
      state: {
        ...state,
        rngCallsConsumed: rng.checkpoint().callsConsumed,
        zombieDeck: nextZombieDeck,
        spawnTokens: nextSpawnTokens,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...nextMatchBase,
          mission: finalOutcome,
        },
        stats: {
          ...state.stats,
          totalXpEarned: state.stats.totalXpEarned + xpAwarded,
        },
      },
      message: `${actorName} coletou o objetivo (${colorLabel}) (${details.join(', ')}).${triggerSuffix}${victorySuffix}`,
    }
  }

  // --- COLETAR ARTEFATO DE COFRE / VAULT (Grupo 8: 1 AP, dentro de Vault, não conta como Search, repetível) ---
  if (command.type === 'pickup_vault_artifact') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para coletar artefato do cofre.`,
      }
    }
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const vaultState = command.vaultId
      ? state.match.mission.vaults?.[command.vaultId]
      : Object.values(state.match.mission.vaults ?? {}).find(v => v.zoneId === actorZone)

    if (!vaultState) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_VAULT',
        message: `Não há Cofre (Vault) na zona ${actorZone}.`,
      }
    }

    const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
    const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
      type: 'TAKE_VAULT_ARTIFACT',
      survivorId: activeCharId,
      vaultId: vaultState.id,
      ...(command.artifactId ? { artifactId: command.artifactId } : {}),
    })
    if (!missionRes.ok) {
      return {
        ok: false,
        state,
        errorCode: missionRes.errorCode ?? 'NO_VAULT_ARTIFACTS',
        message: missionRes.errorMessage ?? 'Não foi possível coletar artefato do cofre.',
      }
    }

    const artifactEv = missionRes.events.find(e => e.type === 'VAULT_ARTIFACT_TAKEN')
    const artifactId =
      artifactEv && artifactEv.type === 'VAULT_ARTIFACT_TAKEN' ? artifactEv.artifactId : ''

    let nextInv = state.match.inventories[activeCharId]
    if (artifactId) {
      const instance: ItemInstance = {
        instanceId: `vault:${vaultState.id}:${artifactId}#${state.match.revision + 1}`,
        definitionId: artifactId,
      }
      const lootRes = resolveSearchLoot(nextInv, instance, undefined, {
        ...getBodyContextForCharacter(state, activeCharId),
        preferSlot: 'backpack',
      })
      if (lootRes.ok) {
        nextInv = lootRes.inventory
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: activeCharId,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          mission: missionRes.state,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: nextInv,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} coletou o artefato de cofre ${artifactId} (-1 ação, não conta como Procura).`,
    }
  }

  // --- RECARREGAR ARMA (Grupo 5: 1 AP ou 0 AP com free_reload; recarrega par Dual de Hand Crossbows junto) ---
  if (command.type === 'reload_weapon') {
    const combatMods = getSurvivorCombatModifiers(activeChar, { actionType: 'ranged' })
    const apCost = combatMods.freeReload ? 0 : 1
    if (activeChar.actionsRemaining < apCost) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para recarregar.`,
      }
    }

    const reloadables = buildReloadableWeaponsList(state)
    const targetWeaponId =
      command.weaponInstanceId ??
      reloadables.find(w => w.ownerSurvivorId === activeCharId && w.unloaded)?.instanceId

    if (!targetWeaponId) {
      return {
        ok: false,
        state,
        errorCode: 'WEAPON_ALREADY_LOADED',
        message: `${actorName} não possui armas descarregadas para recarregar.`,
      }
    }

    const primaryTarget = reloadables.find(w => w.instanceId === targetWeaponId)
    const dualPartner =
      primaryTarget && primaryTarget.dual
        ? reloadables.find(
            w =>
              w.instanceId !== primaryTarget.instanceId &&
              w.ownerSurvivorId === activeCharId &&
              w.cardId === primaryTarget.cardId &&
              w.dual &&
              w.unloaded,
          )
        : undefined
    const targetIds = dualPartner
      ? [targetWeaponId, dualPartner.instanceId]
      : [targetWeaponId]

    const reloadRes = reloadWeapons(reloadables, targetIds)
    if (!reloadRes.ok) {
      return {
        ok: false,
        state,
        errorCode: reloadRes.errorCode ?? 'RELOAD_FAILED',
        message: reloadRes.errorMessage ?? 'Não foi possível recarregar a arma.',
      }
    }

    const reloadedSet = new Set(reloadRes.reloadedWeaponIds)
    const nextUnloaded = state.unloadedWeaponIds.filter(id => !reloadedSet.has(id))
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - apCost),
      },
    }

    return {
      ok: true,
      state: {
        ...state,
        unloadedWeaponIds: nextUnloaded,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          characters: nextCharacters,
        },
      },
      message: `${actorName} recarregou ${reloadRes.reloadedWeaponIds.length} arma(s) (${apCost === 0 ? 'gratuito' : '-1 ação'}).`,
    }
  }

  // --- LANÇAR BILE DE DRAGÃO (Grupo 5: 1 AP, alcance 0–1, LoS, descarta carta, sem ruído) ---
  if (command.type === 'throw_dragon_bile') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para lançar Bile de Dragão.`,
      }
    }
    const inv = state.match.inventories[activeCharId]
    const bileCard = inv.hands.find(i => i.definitionId === 'dragon-bile')
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99
    const los =
      actorZone === command.targetZoneId ||
      hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 })

    const placeRes = placeDragonBileToken(state.dragonBileTokens, command.targetZoneId, 4, {
      replaceTokenId: command.replaceTokenId,
      distance,
      hasLineOfSight: los,
      hasDragonBileInHand: Boolean(bileCard),
    })
    if (!placeRes.ok) {
      return {
        ok: false,
        state,
        errorCode: placeRes.errorCode ?? 'DRAGON_BILE_FAILED',
        message: placeRes.errorMessage ?? 'Não foi possível lançar Bile de Dragão.',
      }
    }

    let nextInv = inv
    let nextDeck = state.match.equipmentDeck
    if (bileCard) {
      const disc = discardItemFree(inv, bileCard.instanceId)
      if (disc.ok && disc.discardedCard) {
        nextInv = disc.inventory
        nextDeck = discardEquipmentCard(nextDeck, disc.discardedCard)
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    return {
      ok: true,
      state: {
        ...state,
        dragonBileTokens: placeRes.tokens,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          navigation: syncNavigationEntities(
            state.match.navigation,
            nextCharacters,
            state.match.activePlayerId,
          ),
          equipmentDeck: nextDeck,
          inventories: {
            ...state.match.inventories,
            [activeCharId]: nextInv,
          },
          characters: nextCharacters,
        },
      },
      message: `${actorName} lançou Bile de Dragão na zona ${command.targetZoneId} (silencioso, -1 ação).`,
    }
  }

  // --- ACENDER FOGO DE DRAGÃO (Grupo 5: 1 AP, descarta Tocha, mata TUDO ignorando armadura, sem ruído, XP ao lançador) ---
  if (command.type === 'ignite_dragon_fire') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para acender Fogo de Dragão.`,
      }
    }
    const inv = state.match.inventories[activeCharId]
    const torchCard = inv.hands.find(i => i.definitionId === 'torch')
    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99
    const los =
      actorZone === command.targetZoneId ||
      hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 })

    const zombiesInZone: CombatZoneEnemy[] = state.match.enemies
      .filter(e => e.health > 0 && e.zoneId === command.targetZoneId)
      .map(e => ({
        id: e.id,
        category: e.typeId as ZombieCategory,
        rewardXp: state.match.enemyDefinitions[e.typeId]?.rewardXp,
      }))

    const survivorsInZone: CombatZoneSurvivor[] = state.match.participants
      .filter(p => {
        const ch = state.match.characters[p.characterId]
        const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
        return ch.health > 0 && !isSurvivorEscaped(state.match.mission, p.characterId) && z === command.targetZoneId
      })
      .map(p => ({ id: p.characterId }))

    const fireRes = resolveDragonFireIgnition({
      targetZoneId: command.targetZoneId,
      dragonBileTokens: state.dragonBileTokens,
      zombiesInZone,
      survivorsInZone,
      throwerSurvivorId: activeCharId,
      distance,
      hasLineOfSight: los,
      hasTorchInHand: Boolean(torchCard),
    })

    if (!fireRes.ok) {
      return {
        ok: false,
        state,
        errorCode: fireRes.errorCode ?? 'DRAGON_FIRE_FAILED',
        message: fireRes.errorMessage ?? 'Não foi possível acender o Fogo de Dragão.',
      }
    }

    let nextInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
    let nextDeck = state.match.equipmentDeck
    if (torchCard) {
      const disc = discardItemFree(inv, torchCard.instanceId)
      if (disc.ok && disc.discardedCard) {
        nextInventories = { ...nextInventories, [activeCharId]: disc.inventory }
        nextDeck = discardEquipmentCard(nextDeck, disc.discardedCard)
      }
    }

    const killedZombieSet = new Set(fireRes.killedZombieIds)
    const killedSurvivorSet = new Set(fireRes.killedSurvivorIds)
    let nextSpawning = state.match.spawning
    const nextPendingNecro = [...state.pendingNecromancerKillRewards]

    for (const enemy of state.match.enemies) {
      if (killedZombieSet.has(enemy.id)) {
        nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, enemy.id)
        if (enemy.typeId === 'necromancer') {
          nextPendingNecro.push(enemy.id)
        }
      }
    }
    const nextEnemies = state.match.enemies.filter(e => !killedZombieSet.has(e.id))

    const nextCharacters: Record<string, CharacterState> = { ...state.match.characters }
    for (const deadId of killedSurvivorSet) {
      if (nextCharacters[deadId]) {
        nextCharacters[deadId] = { ...nextCharacters[deadId], health: 0 }
      }
    }

    // XP ao lançador da Tocha (mesmo se o lançador também sobreviveu; se sobreviveu aplica +1 AP imediato no Yellow)
    const throwerAfter = nextCharacters[activeCharId]
    if (throwerAfter.health > 0) {
      const spentChar: CharacterState = {
        ...throwerAfter,
        actionsRemaining: Math.max(0, throwerAfter.actionsRemaining - 1),
      }
      nextCharacters[activeCharId] = awardSurvivorXp(
        spentChar,
        fireRes.xpGained,
        activeDef?.skillTree,
      ).survivor
    } else {
      nextCharacters[activeCharId] = {
        ...throwerAfter,
        xp: throwerAfter.xp + fireRes.xpGained,
        actionsRemaining: 0,
      }
    }

    // Limpa inventários de sobreviventes mortos pelo Fogo de Dragão
    const deaths = handleSurvivorDeaths({
      prevCharacters: state.match.characters,
      nextCharacters,
      inventories: nextInventories,
      equipmentDeck: nextDeck,
    })

    // Registra Dragon Fire e kills na Missão
    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      equipmentDeck: deaths.equipmentDeck,
      inventories: deaths.inventories,
      characters: nextCharacters,
      spawning: nextSpawning,
      enemies: nextEnemies,
    }
    let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    for (const enemy of state.match.enemies) {
      if (killedZombieSet.has(enemy.id)) {
        const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
          type: 'RECORD_ENEMY_KILL',
          survivorId: activeCharId,
          enemyType: enemy.typeId as 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer',
          xpGained: 0,
        })
        if (kRes.ok) nextMission = kRes.state
      }
    }
    const dfMissionRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'TRIGGER_DRAGON_FIRE',
      survivorId: activeCharId,
      zoneId: command.targetZoneId,
    })
    if (dfMissionRes.ok) nextMission = dfMissionRes.state
    const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

    return {
      ok: true,
      state: {
        ...state,
        dragonBileTokens: fireRes.remainingTokens,
        pendingNecromancerKillRewards: nextPendingNecro,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
        stats: {
          ...state.stats,
          enemiesEliminated: state.stats.enemiesEliminated + fireRes.killedZombieIds.length,
          totalXpEarned: state.stats.totalXpEarned + fireRes.xpGained,
        },
      },
      message: `${actorName} acendeu Fogo de Dragão na zona ${command.targetZoneId}: ${fireRes.killedZombieIds.length} zumbi(s) incinerado(s), +${fireRes.xpGained} XP (silencioso, -1 ação).`,
    }
  }

  // --- ESCOLHER REMOÇÃO DE SPAWN TOKEN AO MATAR NECROMANTE (Grupo 7) ---
  if (command.type === 'choose_necromancer_spawn_removal') {
    const killedNecroId = command.necromancerId ?? state.pendingNecromancerKillRewards[0]
    const rewardRes = resolveNecromancerKillReward(
      state.spawnTokens,
      command.tokenId,
      killedNecroId,
    )
    if (!rewardRes.ok) {
      return {
        ok: false,
        state,
        errorCode: rewardRes.errorCode ?? 'TOKEN_NOT_FOUND',
        message: `Não foi possível remover o Spawn Token "${command.tokenId}".`,
      }
    }

    const nextPending =
      killedNecroId !== undefined
        ? state.pendingNecromancerKillRewards.filter((id, idx) =>
            idx === state.pendingNecromancerKillRewards.indexOf(killedNecroId) ? false : true,
          )
        : state.pendingNecromancerKillRewards.slice(1)

    const nextActiveSpawnZones = rewardRes.spawnTokens.filter(t => t.active).map(t => t.zoneId)
    let nextMission = syncMissionSurvivors(
      state.match.mission,
      state.match,
      rewardRes.spawnTokens,
    )
    const consRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'CONSOLIDATE_SPAWN_ZONES',
      spawnZones: nextActiveSpawnZones,
    })
    if (consRes.ok) nextMission = consRes.state

    return {
      ok: true,
      state: {
        ...state,
        spawnTokens: rewardRes.spawnTokens,
        pendingNecromancerKillRewards: nextPending,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          spawnZones: nextActiveSpawnZones,
          mission: nextMission,
        },
      },
      message: `Spawn Token "${command.tokenId}" removido como recompensa pela eliminação do Necromante.`,
    }
  }

  // --- ESCOLHER SKILL NO ORANGE (1-de-2) OU RED (1-de-3) (Grupo 9) ---
  if (command.type === 'choose_skill') {
    const targetCharId = command.characterId ?? activeCharId
    const targetChar = state.match.characters[targetCharId]
    const targetDef = state.match.characterDefinitions[targetCharId]
    if (!targetChar) {
      return {
        ok: false,
        state,
        errorCode: 'INVALID_SURVIVOR',
        message: `Sobrevivente "${targetCharId}" não encontrado.`,
      }
    }

    const selectRes = selectTierSkill(
      targetChar,
      command.tier,
      command.skillId,
      targetDef?.skillTree,
    )
    if (!selectRes.ok) {
      return {
        ok: false,
        state,
        errorCode: selectRes.errorCode,
        message: selectRes.message,
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [targetCharId]: selectRes.survivor,
    }

    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          characters: nextCharacters,
        },
      },
      message: `${targetDef?.name ?? targetCharId} escolheu a habilidade "${command.skillId}" no nível ${command.tier}.`,
    }
  }

  // --- USAR AÇÃO ESPECIAL DE SKILL (Grupo 9: Bloodlust, Sprint, Charge, Shove, Taunt, Medic, Born Leader, etc.) ---
  if (command.type === 'use_skill_action') {
    const res = resolveSpecialSkillAction(activeChar, command.request)
    if (!res.ok) {
      return {
        ok: false,
        state,
        errorCode: res.errorCode ?? 'SKILL_ACTION_FAILED',
        message: res.message ?? 'Não foi possível usar a habilidade especial.',
      }
    }

    let updatedActor = res.survivor
    if (res.movedToZoneId) {
      updatedActor = { ...updatedActor, zoneId: res.movedToZoneId }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: updatedActor,
    }

    if (res.allyGrantedBonusAction && nextCharacters[res.allyGrantedBonusAction]) {
      const ally = nextCharacters[res.allyGrantedBonusAction]
      nextCharacters[res.allyGrantedBonusAction] = {
        ...ally,
        bornLeaderBonusActions: (ally.bornLeaderBonusActions ?? 0) + 1,
      }
    }
    if (res.healedSurvivorId && res.healedWounds && nextCharacters[res.healedSurvivorId]) {
      const healed = nextCharacters[res.healedSurvivorId]
      nextCharacters[res.healedSurvivorId] = {
        ...healed,
        health: Math.min(healed.maxHealth, healed.health + res.healedWounds),
      }
    }

    const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    const nextNoise = res.makesNoise || res.loudZoneId
      ? addNoise(state.match.noiseByZone, res.loudZoneId ?? actorZone, 1)
      : (state.match.noiseByZone ?? {})

    let nextEnemies = state.match.enemies
    if (command.request.skillId === 'shove' && res.affectedZoneId) {
      nextEnemies = state.match.enemies.map(e =>
        e.health > 0 && e.zoneId === actorZone ? { ...e, zoneId: res.affectedZoneId! } : e,
      )
    }

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      characters: nextCharacters,
      enemies: nextEnemies,
      noiseByZone: nextNoise,
    }
    const syncedMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    const outcome = evaluateMissionOutcome(nextMatchBase.missionDefinition, syncedMission, false)
    const skillMeta = getSkillMetadata(command.request.skillId)
    const skillLabel = skillMeta?.namePt ?? command.request.skillId

    return {
      ok: true,
      state: {
        ...state,
        freeReorganizeAllowedForCharId: null,
        match: {
          ...nextMatchBase,
          mission: outcome.state,
        },
      },
      message: res.movedToZoneId
        ? `${actorName} ativou ${skillLabel} e avançou para ${res.movedToZoneId}!`
        : `${actorName} ativou ${skillLabel}.`,
    }
  }

  // --- ESCAPAR PELA EXIT ZONE (Grupo 10: saída individual na Exit Zone) ---
  if (command.type === 'escape_exit') {
    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para escapar.`,
      }
    }
    const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
    const escRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
      type: 'ESCAPE_SURVIVOR',
      survivorId: activeCharId,
    })
    if (!escRes.ok) {
      return {
        ok: false,
        state,
        errorCode: escRes.errorCode ?? 'ESCAPE_FAILED',
        message: escRes.errorMessage ?? 'Não foi possível escapar pela Exit Zone.',
      }
    }
    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: 0,
      },
    }
    const escapedState: SoloMatchState = {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        mission: escRes.state,
        characters: nextCharacters,
      },
    }
    if (escRes.state.status !== 'in_progress') {
      return {
        ok: true,
        state: escapedState,
        message: `${actorName} escapou pela Exit Zone! Vitória: ${escRes.state.outcomeReason ?? 'Missão concluída!'}`,
      }
    }
    const endTurnRes = dispatchSoloCommand(escapedState, { type: 'end_turn' })
    if (endTurnRes.ok) {
      return {
        ok: true,
        state: endTurnRes.state,
        ...(endTurnRes.roundResolution ? { roundResolution: endTurnRes.roundResolution } : {}),
        message: `${actorName} escapou pela Exit Zone! ${endTurnRes.message}`,
      }
    }
    return {
      ok: true,
      state: escapedState,
      message: `${actorName} escapou pela Exit Zone!`,
    }
  }

  // --- ATACAR (Grupo 5: resolveCombatAttack completo — Dual Daggers 4 dados, Prioridade, Friendly Fire, Ammo Reroll, Orcish Crossbow, Reload, XP +1 AP Yellow, Hit & Run) ---
  if (command.type === 'attack') {
    const livingEnemies = state.match.enemies.filter(e => e.health > 0)
    if (livingEnemies.length === 0) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: 'Não há inimigos vivos no tabuleiro para atacar.',
      }
    }

    const inv = state.match.inventories[activeCharId]
    const equippedWeaponPairs = getEquippedWeaponEntries(state, activeCharId)

    if (equippedWeaponPairs.length === 0) {
      return {
        ok: false,
        state,
        errorCode: 'NO_WEAPON_EQUIPPED',
        message: `${actorName} precisa ter uma arma ou feitiço de combate equipado nas mãos para atacar.`,
      }
    }

    const attackerZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId

    // Determina zona alvo (por targetZoneId explícito ou a partir do targetEnemyId)
    let targetEnemy = command.targetEnemyId
      ? livingEnemies.find(e => e.id === command.targetEnemyId)
      : undefined
    let targetZoneId: ZoneId | undefined = command.targetZoneId ?? targetEnemy?.zoneId

    let primaryEntry: EquippedWeaponEntry | undefined
    let resolvedMode: AttackKind | undefined = command.attackMode

    if (command.weaponId) {
      primaryEntry = equippedWeaponPairs.find(
        w => w.profile.id === command.weaponId || w.instance.instanceId === command.weaponId,
      )
      if (!primaryEntry) {
        return {
          ok: false,
          state,
          errorCode: 'NO_WEAPON_EQUIPPED',
          message: `Arma "${command.weaponId}" não está equipada nas mãos.`,
        }
      }
      if (targetZoneId && !resolvedMode) {
        const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
        if (d !== null && Number.isFinite(d)) {
          resolvedMode =
            findReachableAttackMode(state, activeChar, primaryEntry, attackerZone, targetZoneId, d) ??
            undefined
        }
      }
    } else if (targetZoneId) {
      // Sem weaponId explícito: escolhe a primeira arma equipada capaz de alcançar a zona alvo
      const d = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
      if (d !== null && Number.isFinite(d)) {
        for (const entry of equippedWeaponPairs) {
          const mode = findReachableAttackMode(
            state,
            activeChar,
            entry,
            attackerZone,
            targetZoneId,
            d,
            command.attackMode,
          )
          if (mode) {
            primaryEntry = entry
            resolvedMode = mode
            break
          }
        }
      }
      primaryEntry = primaryEntry ?? equippedWeaponPairs[0]
    } else {
      // Sem arma nem alvo explícito: escolhe a primeira combinação (arma, inimigo) alcançável
      for (const entry of equippedWeaponPairs) {
        for (const enemy of livingEnemies) {
          const d = getDistance(state.match.navigation.graph, attackerZone, enemy.zoneId)
          if (d === null || !Number.isFinite(d)) continue
          const mode = findReachableAttackMode(
            state,
            activeChar,
            entry,
            attackerZone,
            enemy.zoneId,
            d,
            command.attackMode,
          )
          if (mode) {
            primaryEntry = entry
            resolvedMode = mode
            targetEnemy = enemy
            targetZoneId = enemy.zoneId
            break
          }
        }
        if (primaryEntry) break
      }
      primaryEntry = primaryEntry ?? equippedWeaponPairs[0]
    }

    const chosenWeapon = primaryEntry.profile
    const effectiveMode: AttackKind = resolvedMode ?? chosenWeapon.kind
    const activeModeProfile = chosenWeapon.profiles?.[effectiveMode]

    const actionCheck = consumeActionOrTypedFree(activeChar, effectiveMode, 1)
    if (!actionCheck.ok) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para atacar.`,
      }
    }

    if (!targetZoneId) {
      const minR = activeModeProfile?.minRange ?? chosenWeapon.minRange
      const maxR = activeModeProfile?.maxRange ?? chosenWeapon.maxRange
      const reqLoS = activeModeProfile?.requiresLineOfSight ?? chosenWeapon.requiresLineOfSight
      targetEnemy =
        livingEnemies.find(e => {
          const d = getDistance(state.match.navigation.graph, attackerZone, e.zoneId)
          if (d === null || d < minR || d > maxR) return false
          if (reqLoS && d > 0) {
            return hasLineOfSight(state.match.navigation.graph, attackerZone, e.zoneId, {
              maxRange: maxR,
            })
          }
          return true
        }) ?? livingEnemies[0]
      targetZoneId = targetEnemy?.zoneId
    }

    if (!targetZoneId) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: 'Alvo selecionado não encontrado.',
      }
    }

    const enemiesInTargetZone = livingEnemies.filter(e => e.zoneId === targetZoneId)
    if (enemiesInTargetZone.length === 0) {
      return {
        ok: false,
        state,
        errorCode: 'TARGET_NOT_FOUND',
        message: `Não há inimigos vivos na zona ${targetZoneId}.`,
      }
    }

    // Identifica arma secundária (Dual ou Adaga parceira)
    let secondaryEntry = command.secondaryWeaponId
      ? equippedWeaponPairs.find(
          w =>
            w.instance.instanceId !== primaryEntry.instance.instanceId &&
            (w.profile.id === command.secondaryWeaponId ||
              w.instance.instanceId === command.secondaryWeaponId),
        )
      : equippedWeaponPairs.find(
          w =>
            w.instance.instanceId !== primaryEntry.instance.instanceId &&
            ((chosenWeapon.dual && w.profile.id === chosenWeapon.id) ||
              (effectiveMode === 'melee' && w.profile.id === 'dagger')),
        )

    const distance = getDistance(state.match.navigation.graph, attackerZone, targetZoneId)
    const combatMods = getSurvivorCombatModifiers(activeChar, {
      actionType: effectiveMode,
      isDual: Boolean(secondaryEntry && secondaryEntry.profile.id === chosenWeapon.id && chosenWeapon.dual),
      range: distance ?? 0,
      baseDice: activeModeProfile?.dice ?? chosenWeapon.dice,
      baseDamage: activeModeProfile?.damage ?? chosenWeapon.damage,
      baseMinRange: activeModeProfile?.minRange ?? chosenWeapon.minRange,
      baseMaxRange: activeModeProfile?.maxRange ?? chosenWeapon.maxRange,
      targetZoneZombieCount: enemiesInTargetZone.length,
    })

    const effectiveMaxRange =
      (activeModeProfile?.maxRange ?? chosenWeapon.maxRange) + combatMods.maxRangeBonus
    const los =
      attackerZone === targetZoneId ||
      hasLineOfSight(state.match.navigation.graph, attackerZone, targetZoneId, {
        maxRange: effectiveMaxRange,
      })

    // Verifica ammoReroll SOMENTE na mochila (p. 17: Plenty of Arrows / Plenty of Bolts ativos na mochila!)
    const ammoCategory = chosenWeapon.ammoCategory
    const ammoRerollAvailable =
      (ammoCategory === 'arrows' && inv.backpack.some(i => i.definitionId === 'plenty-of-arrows')) ||
      (ammoCategory === 'bolts' && inv.backpack.some(i => i.definitionId === 'plenty-of-bolts'))

    const unloadedSet = new Set(state.unloadedWeaponIds)
    const primaryUnloaded = unloadedSet.has(primaryEntry.instance.instanceId)
    const secondaryUnloaded = secondaryEntry
      ? unloadedSet.has(secondaryEntry.instance.instanceId)
      : false

    // Monta sobreviventes aliados na zona alvo (para Friendly Fire)
    const survivorsInTargetZone: CombatZoneSurvivor[] = state.match.participants
      .filter(p => p.characterId !== activeCharId)
      .filter(p => {
        const ch = state.match.characters[p.characterId]
        const z = state.match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId
        return ch.health > 0 && !isSurvivorEscaped(state.match.mission, p.characterId) && z === targetZoneId
      })
      .sort((a, b) => compareIds(a.characterId, b.characterId))
      .map(p => {
        const ch = state.match.characters[p.characterId]
        const armorInfo = getArmorAndShieldInfo(
          state.match.inventories[p.characterId],
          state.match.equipmentDeck.definitions,
          ch,
        )
        return {
          id: p.characterId,
          armorTarget: armorInfo.armorTarget,
          shieldTarget: armorInfo.shieldTarget,
          hasShield: armorInfo.hasShield,
          ironHideBonus: armorInfo.ironHideBonus,
          armorSaveMode: command.armorSaveModeBySurvivor?.[p.characterId],
        }
      })

    const zoneEnemiesInput: CombatZoneEnemy[] = enemiesInTargetZone.map(e => {
      const def = state.match.enemyDefinitions[e.typeId]
      return {
        id: e.id,
        category: e.typeId as ZombieCategory,
        minDamageToKill: def?.minDamageToKill ?? def?.armor ?? 1,
        rewardXp: def?.rewardXp ?? (e.typeId === 'abomination' ? 5 : 1),
      }
    })

    const preferredTargetIds =
      command.preferredTargetIds ??
      (targetEnemy && effectiveMode === 'melee' ? [targetEnemy.id] : undefined)

    const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
    const combatRes = resolveCombatAttack({
      attackerId: activeCharId,
      attackerZoneId: attackerZone,
      targetZoneId,
      enemiesInZone: zoneEnemiesInput,
      survivorsInZone: combatMods.ignoreFriendlyFire ? [] : survivorsInTargetZone,
      weapon: {
        ...chosenWeapon,
        maxRange: effectiveMaxRange,
        ...(combatMods.allowRangeZeroOverride ? { minRange: 0 } : {}),
      },
      ...(secondaryEntry ? { secondaryWeapon: secondaryEntry.profile } : {}),
      attackMode: effectiveMode,
      distance: distance ?? 999,
      hasLineOfSight: los,
      preferredTargetIds,
      fattyAbominationTieBreak: command.fattyAbominationTieBreak,
      friendlyFireTargetOrder: command.friendlyFireTargetOrder,
      ammoRerollAvailable,
      weaponUnloaded: primaryUnloaded,
      secondaryWeaponUnloaded: secondaryUnloaded,
      diceBonus: combatMods.extraDice,
      accuracyModifier: combatMods.diceRollBonus,
      damageBonus: combatMods.damageBonus,
      resolveFriendlyFireArmorSaves: true,
      rng: rng.next,
    })

    if (!combatRes.ok) {
      return {
        ok: false,
        state,
        errorCode: combatRes.errorCode ?? 'ATTACK_FAILED',
        message: combatRes.errorMessage ?? 'Ataque inválido.',
      }
    }

    const eliminatedIds = new Set(combatRes.killedEnemyIds)
    const eliminatedEnemies = combatRes.killedEnemyIds.map(id => {
      const e = state.match.enemies.find(item => item.id === id)
      const def = e ? state.match.enemyDefinitions[e.typeId] : undefined
      return { id, name: def?.name ?? e?.typeId ?? id }
    })

    let nextSpawning = state.match.spawning
    const nextPendingNecro = [...state.pendingNecromancerKillRewards]
    for (const id of combatRes.killedEnemyIds) {
      const e = state.match.enemies.find(item => item.id === id)
      nextSpawning = returnSpawnedEnemyToReserve(nextSpawning, id)
      if (e?.typeId === 'necromancer') {
        nextPendingNecro.push(id)
      }
    }
    const nextEnemies = state.match.enemies.filter(e => !eliminatedIds.has(e.id))

    // Aplica ferimentos de Friendly Fire em aliados
    const nextCharacters: Record<string, CharacterState> = { ...state.match.characters }
    let friendlyFireHits = 0
    for (const ff of combatRes.friendlyFire) {
      friendlyFireHits += ff.wounds
      const victim = nextCharacters[ff.survivorId]
      if (victim && victim.health > 0 && ff.wounds > 0) {
        nextCharacters[ff.survivorId] = {
          ...victim,
          health: Math.max(0, victim.health - ff.wounds),
        }
      }
    }

    // Concede XP via awardSurvivorXp (crédito IMEDIATO de +1 AP ao cruzar 7 XP / Yellow!)
    const xpAwardRes = awardSurvivorXp(actionCheck.survivor, combatRes.xpGained, activeDef?.skillTree)
    // Hook pós-ataque (Hit & Run, Blitz, Reaper)
    const afterHook = resolveAfterAttackHook(xpAwardRes.survivor, {
      actionType: combatRes.attackKind,
      zombiesKilled: combatRes.killedEnemyIds.length,
      killedLastZombieInZone:
        combatRes.killedEnemyIds.length > 0 && combatRes.survivingEnemyIds.length === 0,
      hitsScored: combatRes.totalHits,
    })
    nextCharacters[activeCharId] = afterHook.survivor

    // Limpa inventários de aliados eventualmente mortos por Friendly Fire
    const deaths = handleSurvivorDeaths({
      prevCharacters: state.match.characters,
      nextCharacters,
      inventories: state.match.inventories,
      equipmentDeck: state.match.equipmentDeck,
    })

    // Atualiza armas descarregadas (se não tiver freeReload)
    const nextUnloaded = combatMods.freeReload
      ? state.unloadedWeaponIds
      : [...new Set([...state.unloadedWeaponIds, ...combatRes.unloadedWeaponIds])]

    const nextNoise = combatRes.noiseGenerated
      ? addNoise(state.match.noiseByZone, attackerZone, 1)
      : (state.match.noiseByZone ?? {})

    const primaryTargetEnemy =
      state.match.enemies.find(e => e.id === combatRes.hitsApplied[0]?.enemyId) ??
      targetEnemy ??
      enemiesInTargetZone[0]
    const primaryTargetDef = state.match.enemyDefinitions[primaryTargetEnemy.typeId]
    const primaryTargetName = primaryTargetDef?.name ?? primaryTargetEnemy.typeId
    const armorBlocked = combatRes.hitsApplied.some(h => h.wasted)
    const totalDamage = combatRes.hitsApplied.reduce((s, h) => s + (h.wasted ? 0 : h.damageDealt), 0)

    const combatSummary: SoloCombatSummary = {
      attackId: `solo-atk-${state.match.revision + 1}`,
      attackerId: activeCharId,
      attackerName: actorName,
      weaponId: chosenWeapon.id,
      weaponName: combatRes.isDualAttack ? `${chosenWeapon.name} (Dupla)` : chosenWeapon.name,
      attackKind: combatRes.attackKind,
      targetZoneId,
      targetEnemyId: primaryTargetEnemy.id,
      targetName: primaryTargetName,
      rolls: combatRes.ammoRerollUsed ? combatRes.ammoRerollRolls : combatRes.initialRolls,
      accuracy: Math.max(
        2,
        (activeModeProfile?.accuracy ?? chosenWeapon.accuracy) - combatMods.diceRollBonus,
      ),
      hits: combatRes.totalHits,
      totalDamage,
      enemyDefeated: combatRes.killedEnemyIds.length > 0,
      xpGained: combatRes.xpGained,
      eliminatedEnemies,
      armorBlocked,
      friendlyFireHits,
      ammoRerollUsed: combatRes.ammoRerollUsed,
      isDualAttack: combatRes.isDualAttack,
      unloadedWeaponIds: combatRes.unloadedWeaponIds,
      noisy: combatRes.noiseGenerated,
      noiseZoneId: combatRes.noiseGenerated ? attackerZone : null,
    }

    const nextNav = syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    )

    const nextMatchBase = {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: nextNav,
      equipmentDeck: deaths.equipmentDeck,
      inventories: deaths.inventories,
      spawning: nextSpawning,
      enemies: nextEnemies,
      characters: nextCharacters,
      noiseByZone: nextNoise,
    }

    // Registra eliminações na missão (Quests com kill_enemy_type e reach_danger_level)
    let nextMission = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens)
    for (const id of combatRes.killedEnemyIds) {
      const e = state.match.enemies.find(item => item.id === id)
      if (e) {
        const kRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
          type: 'RECORD_ENEMY_KILL',
          survivorId: activeCharId,
          enemyType: e.typeId as 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer',
          xpGained: 0,
        })
        if (kRes.ok) nextMission = kRes.state
      }
    }
    const outcome = evaluateMissionOutcome(state.match.missionDefinition, nextMission, false)

    const nextState: SoloMatchState = {
      ...state,
      rngCallsConsumed: rng.checkpoint().callsConsumed,
      unloadedWeaponIds: nextUnloaded,
      pendingNecromancerKillRewards: nextPendingNecro,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...nextMatchBase,
        mission: outcome.state,
      },
      stats: {
        ...state.stats,
        enemiesEliminated: state.stats.enemiesEliminated + combatRes.killedEnemyIds.length,
        totalXpEarned: state.stats.totalXpEarned + combatRes.xpGained,
      },
      lastCombat: combatSummary,
    }

    const elimText =
      eliminatedEnemies.length > 0
        ? ` (${eliminatedEnemies.length} eliminado(s), +${combatRes.xpGained} XP!)`
        : armorBlocked
          ? ' (dano insuficiente contra armadura!)'
          : ''
    const ffText =
      friendlyFireHits > 0 ? ` Fogo amigo: ${friendlyFireHits} ferimento(s) em aliado!` : ''
    const noiseText = combatRes.noiseGenerated ? ' [Barulho]' : ''

    return {
      ok: true,
      state: nextState,
      combat: combatSummary,
      message: `${actorName} atacou ${primaryTargetName} com ${combatSummary.weaponName}: [${combatSummary.rolls.join(', ')}] → ${combatSummary.hits} acerto(s)${elimText}${ffText}${noiseText}`,
    }
  }

  // --- INTERAGIR (Objetivo na zona atual ou Farol legado) ---
  if (command.type === 'interact') {
    const currentZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId
    if (!state.match.beaconZones.includes(currentZone)) {
      const untakenObjective = Object.values(state.match.mission.objectiveTokens ?? {}).find(
        t => !t.taken && t.zoneId === currentZone,
      )
      if (untakenObjective) {
        return dispatchSoloCommand(state, {
          type: 'pickup_objective',
          objectiveId: untakenObjective.id,
        })
      }
    }

    if (activeChar.actionsRemaining <= 0) {
      return {
        ok: false,
        state,
        errorCode: 'INSUFFICIENT_ACTIONS',
        message: `${actorName} não tem ações restantes para interagir.`,
      }
    }

    const syncedMission = syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens)
    const missionRes = applyMissionCommand(state.match.missionDefinition, syncedMission, {
      type: 'LIGHT_BEACON',
      survivorId: activeCharId,
      zoneId: currentZone,
    })

    if (!missionRes.ok) {
      return {
        ok: false,
        state,
        errorCode: missionRes.errorCode ?? 'INTERACT_FAILED',
        message: missionRes.errorMessage ?? 'Não há interação disponível nesta zona.',
      }
    }

    const nextCharacters: Record<string, CharacterState> = {
      ...state.match.characters,
      [activeCharId]: {
        ...activeChar,
        actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
      },
    }

    const nextState: SoloMatchState = {
      ...state,
      freeReorganizeAllowedForCharId: null,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        mission: missionRes.state,
        characters: nextCharacters,
      },
    }

    return {
      ok: true,
      state: nextState,
      message: `${actorName} acendeu o farol na zona ${currentZone}!`,
    }
  }

  // --- END TURN (Grupos 1, 6, 7, 10: Ordem livre, Fase dos Zumbis global com Splitting/Cabals, Spawn 54 cartas, Free Reload, First Player rotativo) ---
  const livingTurnOrder = state.match.turnOrder.filter(playerId => {
    const p = state.match.participants.find(item => item.playerId === playerId)
    return p
      ? state.match.characters[p.characterId].health > 0 &&
          !isSurvivorEscaped(state.match.mission, p.characterId)
      : false
  })

  if (livingTurnOrder.length === 0) {
    const defeatedMission = evaluateMissionOutcome(
      state.match.missionDefinition,
      syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
      true,
    )
    return {
      ok: true,
      state: {
        ...state,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          mission: defeatedMission.state,
        },
      },
      message: 'Todos os sobreviventes foram derrotados.',
    }
  }

  const nextActivatedThisRound = [
    ...new Set([...state.activatedPlayerIdsThisRound, state.match.activePlayerId]),
  ]
  const remainingUnactivated = livingTurnOrder.filter(
    pid => !nextActivatedThisRound.includes(pid),
  )

  if (remainingUnactivated.length > 0) {
    // Escolhe próximo sobrevivente vivo em sentido horário a partir do ativo que ainda não ativou
    const currentPos = livingTurnOrder.indexOf(state.match.activePlayerId)
    let nextPlayerId = remainingUnactivated[0]
    if (currentPos !== -1) {
      for (let offset = 1; offset <= livingTurnOrder.length; offset++) {
        const candidate = livingTurnOrder[(currentPos + offset) % livingTurnOrder.length]
        if (remainingUnactivated.includes(candidate)) {
          nextPlayerId = candidate
          break
        }
      }
    }
    const nextParticipant = state.match.participants.find(p => p.playerId === nextPlayerId)!

    return {
      ok: true,
      state: {
        ...state,
        castEnchantmentCopyIdsThisTurn: [],
        freeReorganizeAllowedForCharId: null,
        activatedPlayerIdsThisRound: nextActivatedThisRound,
        match: {
          ...state.match,
          revision: state.match.revision + 1,
          activePlayerId: nextPlayerId,
          completedTurnPlayerIds: nextActivatedThisRound,
          navigation: syncNavigationEntities(
            state.match.navigation,
            state.match.characters,
            nextPlayerId,
          ),
        },
      },
      message: `Turno de ${actorName} encerrado. Próximo sobrevivente: ${nextParticipant.displayName}.`,
    }
  }

  // === TODOS OS SOBREVIVENTES VIVOS ATIVARAM → FASE DOS ZUMBIS + SPAWN 54 CARTAS + END PHASE ===
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed)
  let workingCharacters: Record<string, CharacterState> = { ...state.match.characters }
  let workingInventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories }
  let workingDeck = state.match.equipmentDeck
  let workingSpawning = state.match.spawning
  let workingZombieDeck = state.zombieDeck
  let workingSpawnTokens: readonly BoardSpawnToken[] = state.spawnTokens
  const enemyAttacks: SoloEnemyAttackRecord[] = []
  const enemyMoves: SoloEnemyMoveRecord[] = []
  const extinguishedLights: ZoneId[] = []
  const escapedNecromancerIds: string[] = []
  let totalSplits = 0
  let totalActivatedCount = 0
  let necromancerDefeatTriggered = false

  const buildSurvivorTargets = () =>
    Object.fromEntries(
      state.match.participants
        .filter(p => !isSurvivorEscaped(state.match.mission, p.characterId))
        .map(p => {
        const ch = workingCharacters[p.characterId]
        return [
          p.characterId,
          {
            id: p.characterId,
            zoneId:
              state.match.navigation.entities[p.characterId]?.zoneId ??
              ch.zoneId ??
              state.match.missionDefinition.startZoneId,
            health: ch.health,
            invisible:
              state.invisibleSurvivorIds.includes(p.characterId) || Boolean(ch.rottenActive),
          },
        ]
      }),
    )

  const buildReserveByType = (sp: SpawnState): Readonly<Record<string, number>> =>
    Object.fromEntries(Object.entries(sp.pools).map(([k, v]) => [k, v.available]))

  const applyPhaseAttacks = (attacks: ReturnType<typeof resolveZombiesPhase>['attacks']) => {
    for (const atk of attacks) {
      const targetChar = workingCharacters[atk.targetSurvivorId]
      if (!targetChar || targetChar.health <= 0) continue

      const armorInfo = getArmorAndShieldInfo(
        workingInventories[atk.targetSurvivorId],
        workingDeck.definitions,
        targetChar,
      )
      const saveRes = resolveArmorSave({
        wounds: atk.damage,
        armorTarget: armorInfo.armorTarget,
        shieldTarget: armorInfo.shieldTarget,
        hasShield: armorInfo.hasShield,
        mode: command.armorSaveModeBySurvivor?.[atk.targetSurvivorId],
        ignoresArmor: atk.ignoresArmor,
        ironHideBonus: armorInfo.ironHideBonus,
        rng: rng.next,
      })

      const prevCharactersSnapshot = { ...workingCharacters }
      const applied = saveRes.woundsTaken
      const remainingHealth = Math.max(0, targetChar.health - applied)
      workingCharacters[atk.targetSurvivorId] = {
        ...targetChar,
        health: remainingHealth,
      }

      if (remainingHealth <= 0) {
        const deaths = handleSurvivorDeaths({
          prevCharacters: prevCharactersSnapshot,
          nextCharacters: workingCharacters,
          inventories: workingInventories,
          equipmentDeck: workingDeck,
        })
        workingInventories = deaths.inventories
        workingDeck = deaths.equipmentDeck
      }

      enemyAttacks.push({
        enemyId: atk.enemyId,
        targetSurvivorId: atk.targetSurvivorId,
        zoneId: atk.zoneId,
        damageApplied: applied,
        remainingHealth,
        armorRolls: [...saveRes.initialRolls, ...saveRes.rerollRolls],
        armorThreshold: saveRes.targetUsed,
        blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
        armorIgnored: saveRes.armorIgnored,
        armorSave: saveRes,
      })
    }
  }

  // Step 1 — Ativação Global dos Zumbis (Attack -> Move com Splitting -> Runner 2ª ação -> Cabals)
  const livingEnemyRecord = Object.fromEntries(
    state.match.enemies.filter(e => e.health > 0).map(e => [e.id, e]),
  )
  const activeSpawnZoneIds = workingSpawnTokens.filter(t => t.active).map(t => t.zoneId)

  const phaseRes = resolveZombiesPhase({
    graph: state.match.navigation.graph,
    definitions: state.match.enemyDefinitions,
    enemies: livingEnemyRecord,
    survivors: buildSurvivorTargets(),
    litZones: state.match.mission.litZones,
    noiseByZone: state.match.noiseByZone ?? {},
    spawnZones: activeSpawnZoneIds,
    spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
    reserveByType: buildReserveByType(workingSpawning),
    nextSequenceByType: workingSpawning.nextSequenceByType,
    woundAllocation: command.woundAllocation,
    tieBreakDirection: command.tieBreakDirection,
    survivorCount: state.match.participants.length,
  })

  totalActivatedCount += phaseRes.activatedEnemyIds.length
  totalSplits += phaseRes.splits.length
  applyPhaseAttacks(phaseRes.attacks)
  for (const mv of phaseRes.moves) {
    const typeId =
      phaseRes.state.enemies[mv.enemyId]?.typeId ??
      livingEnemyRecord[mv.enemyId]?.typeId ??
      'walker'
    enemyMoves.push({
      enemyId: mv.enemyId,
      typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action',
    })
  }

  for (const ev of phaseRes.events) {
    if (ev.type === 'LIGHT_EXTINGUISHED' && !extinguishedLights.includes(ev.zoneId)) {
      extinguishedLights.push(ev.zoneId)
    }
  }
  for (const esc of phaseRes.escapedNecromancers) {
    escapedNecromancerIds.push(esc.enemyId)
  }
  if (phaseRes.defeatTriggered) {
    necromancerDefeatTriggered = true
  }

  workingSpawnTokens = mergePhaseSpawnTokensBack(workingSpawnTokens, phaseRes.spawnTokens)
  workingSpawning = syncSpawnStateFromPhase(
    workingSpawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  )
  let currentEnemies: EnemyState[] = Object.values(phaseRes.state.enemies)

  // Atualiza luzes apagadas e pressão na missão
  let nextMission = syncMissionSurvivors(
    state.match.mission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: currentEnemies,
    },
    workingSpawnTokens,
  )
  let nextPressure = state.match.pressure

  for (const zoneId of extinguishedLights) {
    const extRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'EXTINGUISH_LIGHT',
      zoneId,
    })
    if (extRes.ok) {
      nextMission = extRes.state
      const pressureRes = recordLightLost(nextPressure, workingCharacters, 1)
      nextPressure = pressureRes.pressure
      for (const [cid, cstate] of Object.entries(pressureRes.characters)) {
        workingCharacters[cid] = cstate
      }
    }
  }

  if (escapedNecromancerIds.length > 0 || necromancerDefeatTriggered) {
    const escMissionRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escMissionRes.ok) nextMission = escMissionRes.state
  }

  // Step 2 — Spawn Step oficial com Baralho 54 cartas (Z01–Z54), Double Spawn encadeado + wrap-around, Necromante, 7+ sobreviventes
  const topDanger = highestDangerLevel(Object.values(workingCharacters))
  const spawnStepRes = resolveSpawnStep(
    {
      spawnState: workingSpawning,
      deck: workingZombieDeck,
      spawnTokens: workingSpawnTokens,
    },
    {
      dangerLevel: topDanger,
      random: rng.next,
      unlockedColors: nextMission.activatedSpawnColors,
      survivorCount: state.match.participants.length,
    },
  )

  workingSpawning = spawnStepRes.spawnState
  workingZombieDeck = spawnStepRes.deck
  workingSpawnTokens = spawnStepRes.spawnTokens

  const spawnedSummaries: SoloSpawnedEnemySummary[] = []
  for (const rec of spawnStepRes.spawnedEnemies) {
    const def = state.match.enemyDefinitions[rec.typeId]
    const necroToken =
      rec.typeId === 'necromancer'
        ? workingSpawnTokens.find(t => t.ownerNecromancerId === rec.id)
        : undefined
    currentEnemies.push({
      id: rec.id,
      typeId: rec.typeId,
      zoneId: rec.zoneId,
      health: def?.maxHealth ?? 1,
      ...(rec.typeId === 'necromancer' ? { entrySpawnZoneId: rec.zoneId } : {}),
      ...(necroToken ? { necromancerSpawnTokenId: necroToken.id } : {}),
    })
    spawnedSummaries.push({ id: rec.id, typeId: rec.typeId, zoneId: rec.zoneId })
  }

  // Extra Activations (do Splitting esgotado ou de cartas Extra Activation / estoque esgotado / 2ª carta Necromancer)
  const extraActivationQueue: string[] = [
    ...phaseRes.extraActivationTypes,
    ...spawnStepRes.extraActivations.map(ea => ea.enemyTypeId),
  ]
  const extraActivationsResolved: string[] = []

  for (const extraType of extraActivationQueue) {
    const matching = currentEnemies.filter(e => e.health > 0 && e.typeId === extraType)
    if (matching.length === 0) continue

    extraActivationsResolved.push(extraType)
    const extraRes = resolveZombiesPhase({
      graph: state.match.navigation.graph,
      definitions: state.match.enemyDefinitions,
      enemies: Object.fromEntries(currentEnemies.filter(e => e.health > 0).map(e => [e.id, e])),
      survivors: buildSurvivorTargets(),
      litZones: nextMission.litZones,
      noiseByZone: state.match.noiseByZone ?? {},
      spawnZones: workingSpawnTokens.filter(t => t.active).map(t => t.zoneId),
      spawnTokens: toPhaseSpawnTokens(workingSpawnTokens),
      reserveByType: buildReserveByType(workingSpawning),
      nextSequenceByType: workingSpawning.nextSequenceByType,
      woundAllocation: command.woundAllocation,
      tieBreakDirection: command.tieBreakDirection,
      survivorCount: state.match.participants.length,
      filterTypeId: extraType,
      skipCabals: true,
    })

    totalActivatedCount += extraRes.activatedEnemyIds.length
    applyPhaseAttacks(extraRes.attacks)
    for (const mv of extraRes.moves) {
      const typeId =
        extraRes.state.enemies[mv.enemyId]?.typeId ??
        currentEnemies.find(e => e.id === mv.enemyId)?.typeId ??
        extraType
      enemyMoves.push({
        enemyId: mv.enemyId,
        typeId,
        fromZoneId: mv.fromZoneId,
        toZoneId: mv.toZoneId,
        step: mv.step === 'runner_second_action' ? 'runner_second_action' : 'first_action',
      })
    }
    for (const esc of extraRes.escapedNecromancers) {
      escapedNecromancerIds.push(esc.enemyId)
    }
    if (extraRes.defeatTriggered) {
      necromancerDefeatTriggered = true
    }
    workingSpawnTokens = mergePhaseSpawnTokensBack(workingSpawnTokens, extraRes.spawnTokens)
    workingSpawning = syncSpawnStateFromPhase(
      workingSpawning,
      extraRes.reserveByType,
      extraRes.nextSequenceByType,
      extraRes.state.enemies,
    )
    currentEnemies = Object.values(extraRes.state.enemies)
  }

  // Re-sincroniza missão e avalia END_ROUND (vitória primeiro, depois derrota)
  nextMission = syncMissionSurvivors(
    nextMission,
    {
      ...state.match,
      characters: workingCharacters,
      inventories: workingInventories,
      enemies: currentEnemies,
    },
    workingSpawnTokens,
  )
  if (necromancerDefeatTriggered && nextMission.status === 'in_progress') {
    const escRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
      type: 'RECORD_NECROMANCER_ESCAPE',
      totalSpawnTokensOnBoard: workingSpawnTokens.length,
    })
    if (escRes.ok) nextMission = escRes.state
  }
  const endRoundRes = applyMissionCommand(state.match.missionDefinition, nextMission, {
    type: 'END_ROUND',
  })
  const finalMission = endRoundRes.ok ? endRoundRes.state : nextMission

  // Step 3 — End Phase:
  // 1. Recarga gratuita automática de todas as armas descarregadas
  const endPhaseReloadRes = reloadAllWeaponsEndPhase(buildReloadableWeaponsList(state))

  // 2. Restaura ações e ações livres tipadas dos sobreviventes vivos para a nova rodada
  for (const p of state.match.participants) {
    const ch = workingCharacters[p.characterId]
    const def = state.match.characterDefinitions[p.characterId]
    if (ch && ch.health > 0 && !isSurvivorEscaped(finalMission, p.characterId) && def) {
      workingCharacters[p.characterId] = startSurvivorTurn(ch, def.baseActionsPerTurn)
    }
  }

  // 3. Rotaciona First Player Token em sentido horário entre sobreviventes vivos (Grupo 1)
  const aliveTurnOrderNext = state.match.turnOrder.filter(pid => {
    const p = state.match.participants.find(item => item.playerId === pid)
    return p
      ? workingCharacters[p.characterId].health > 0 &&
          !isSurvivorEscaped(finalMission, p.characterId)
      : false
  })
  const nextFirstPlayerIndex =
    aliveTurnOrderNext.length > 0 ? (state.firstPlayerIndex + 1) % aliveTurnOrderNext.length : 0
  const nextFirstPlayerId =
    aliveTurnOrderNext[nextFirstPlayerIndex] ?? state.match.turnOrder[0]

  const syncedNavNewRound = syncNavigationEntities(
    state.match.navigation,
    workingCharacters,
    nextFirstPlayerId,
  )

  const spawnedIdsByCardZone = new Map<string, string[]>()
  for (const ev of spawnStepRes.events) {
    if (ev.type === 'ZOMBIES_SPAWNED') {
      const key = `${ev.cardId}@${ev.zoneId}`
      const prev = spawnedIdsByCardZone.get(key) ?? []
      spawnedIdsByCardZone.set(key, [...prev, ...ev.enemyIds])
    } else if (ev.type === 'NECROMANCER_SPAWNED') {
      // Associa o Necromante e eventuais zumbis da carta imediata à zona da carta do Necromante
      const necroKey = `necromancer@${ev.zoneId}`
      const prev = spawnedIdsByCardZone.get(necroKey) ?? []
      const extraFromImmediate = ev.immediateCardId
        ? (spawnedIdsByCardZone.get(`${ev.immediateCardId}@${ev.zoneId}`) ?? [])
        : []
      spawnedIdsByCardZone.set(necroKey, [...prev, ev.enemyId, ...extraFromImmediate])
    }
  }

  const drawnSpawnCards = spawnStepRes.drawnCards.map(rec => {
    const directIds = spawnedIdsByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? []
    const necroIds =
      rec.category === 'necromancer'
        ? (spawnedIdsByCardZone.get(`necromancer@${rec.zoneId}`) ?? [])
        : []
    return {
      cardId: rec.cardId,
      zoneId: rec.zoneId,
      wrapAroundPass: rec.wrapAroundPass,
      reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
      spawnedEnemyIds: [...new Set([...directIds, ...necroIds])],
    }
  })

  const roundResolution: SoloRoundResolution = {
    roundCompleted: state.match.round,
    nextRound: finalMission.round,
    activatedEnemyCount: totalActivatedCount,
    enemyAttacks,
    enemyMoves,
    extinguishedLights,
    spawnedEnemies: spawnedSummaries,
    drawnSpawnCardIds: spawnStepRes.drawnCards.map(c => c.cardId),
    drawnSpawnCards,
    extraActivations: extraActivationsResolved,
    escapedNecromancerIds,
    splitCount: totalSplits,
    reloadedWeaponIds: endPhaseReloadRes.reloadedWeaponIds,
    nextFirstPlayerId,
    pressureLevel: nextPressure.level,
    missionStatus: finalMission.status,
  }

  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed: rng.checkpoint().callsConsumed,
    firstPlayerIndex: nextFirstPlayerIndex,
    zombieDeck: workingZombieDeck,
    spawnTokens: workingSpawnTokens,
    unloadedWeaponIds: [],
    castEnchantmentCopyIdsThisTurn: [],
    invisibleSurvivorIds: [],
    speedBonusMovesByChar: {},
    freeReorganizeAllowedForCharId: null,
    activatedPlayerIdsThisRound: [],
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      round: finalMission.round,
      activePlayerId: nextFirstPlayerId,
      navigation: syncedNavNewRound,
      mission: finalMission,
      pressure: nextPressure,
      characters: workingCharacters,
      inventories: workingInventories,
      equipmentDeck: workingDeck,
      spawning: workingSpawning,
      enemies: currentEnemies,
      spawnZones: workingSpawnTokens.filter(t => t.active).map(t => t.zoneId),
      noiseByZone: {},
      completedTurnPlayerIds: [],
      searchedThisTurnByChar: {},
      freeMoveUsedByChar: {},
    },
    stats: {
      ...state.stats,
      roundsCompleted: state.stats.roundsCompleted + 1,
    },
    lastRoundResolution: roundResolution,
  }

  const attackSummary =
    enemyAttacks.length > 0 ? ` ${enemyAttacks.length} ataque(s) contra sobreviventes.` : ''
  const spawnSummary =
    spawnedSummaries.length > 0 ? ` ${spawnedSummaries.length} reforço(s) surgiram.` : ''
  const extraSummary =
    extraActivationsResolved.length > 0
      ? ` Ativação extra: ${extraActivationsResolved.join(', ')}!`
      : ''

  return {
    ok: true,
    state: nextState,
    roundResolution,
    message: `Fim da Rodada ${state.match.round}. Fase dos Zumbis (${roundResolution.activatedEnemyCount} ativação(ões)).${attackSummary}${spawnSummary}${extraSummary}`,
  }
}

export function serializeSoloMatch(state: SoloMatchState, savedAt = new Date().toISOString()): string {
  const payload: SerializedSoloMatch = {
    schemaVersion: SOLO_SCHEMA_VERSION,
    savedAt,
    state,
  }
  return JSON.stringify(payload)
}

export function deserializeSoloMatch(raw: string): SoloMatchState {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('JSON de partida single player inválido.')
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as SerializedSoloMatch).schemaVersion !== SOLO_SCHEMA_VERSION ||
    typeof (parsed as SerializedSoloMatch).state !== 'object' ||
    (parsed as SerializedSoloMatch).state === null ||
    (parsed as SerializedSoloMatch).state.mode !== 'singleplayer'
  ) {
    throw new Error('Formato ou versão incompatível de partida single player.')
  }

  return (parsed as SerializedSoloMatch).state
}
