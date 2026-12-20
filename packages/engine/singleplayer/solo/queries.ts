import {
  canUseTypedFreeAction,
  getSkillMetadata,
  getSurvivorCombatModifiers,
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
  type CharacterState,
  type SkillId,
  type TypedFreeActionKind,
} from '../../characters/index.ts'
import type { AttackKind } from '../../combat/index.ts'
import type { ItemInstance } from '../../equipment/index.ts'
import {
  compareIds,
  getAccessibleZones,
  getDistance,
  hasLineOfSight,
  type DoorId,
  type NavigationGraph,
  type ZoneId,
} from '../../navigation/index.ts'
import { DEFAULT_ITEM_DEFINITIONS, type PlayableMatchState } from '../../scenarios/index.ts'
import type { SoloMatchState } from '../types.ts'
import { computeZombieCountByZone, getActiveParticipant, isSurvivorEscaped } from './stateSync.ts'
import {
  findReachableAttackMode,
  getBestDoorOpener,
  getEquippedWeaponEntries,
  toWeaponProfile,
  type EquippedWeaponEntry,
} from './weapons.ts'

export interface SearchEligibility {
  readonly allowed: boolean
  readonly code?: string
  readonly reason?: string
}

export interface UsableFreeActionOptions {
  readonly unloadedWeaponIds?: readonly string[]
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[]
  readonly speedBonusMoves?: number
  readonly freeReorganizeAllowed?: boolean
  readonly hasPendingSearchLoot?: boolean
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

export function hasFreeMoveAvailable(state: SoloMatchState, characterId: string): boolean {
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

export function collectBuildingComponent(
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
