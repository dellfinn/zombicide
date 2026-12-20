import { getSkillMetadata } from './skills-registry.ts'
import type {
  AfterAttackHookInput,
  AfterAttackHookResult,
  CharacterState,
  CombatActionType,
  CombatModifierContext,
  ConcreteActionType,
  ConsumeFreeActionResult,
  DefenseModifierContext,
  MovementModifierContext,
  SkillId,
  SpecialSkillActionRequest,
  SpecialSkillActionResult,
  SurvivorCombatModifiers,
  SurvivorDefenseModifiers,
  SurvivorFreeActionPool,
  SurvivorMovementModifiers,
  SurvivorSearchModifiers,
  TypedFreeActionKind,
  TypedFreeActionSlot,
} from './types.ts'

function hasSkill(survivor: CharacterState, skillId: SkillId): boolean {
  return survivor.unlockedSkillIds.includes(skillId)
}

function hasUsedOncePerTurn(survivor: CharacterState, skillId: SkillId): boolean {
  return (survivor.usedOncePerTurnSkills ?? []).includes(skillId)
}

function markUsedOncePerTurn(survivor: CharacterState, skillId: SkillId): readonly SkillId[] {
  const existing = survivor.usedOncePerTurnSkills ?? []
  if (existing.includes(skillId)) return existing
  return [...existing, skillId]
}

function matchesCombatType(
  skillCombatType: CombatActionType | 'combat' | undefined,
  actionType: CombatActionType,
): boolean {
  return skillCombatType === 'combat' || skillCombatType === actionType
}

/**
 * Calcula todos os modificadores puros de combate ativos para um sobrevivente em um
 * determinado contexto de ataque (Melee, Ranged ou Magic).
 */
export function getSurvivorCombatModifiers(
  survivor: CharacterState,
  context: CombatModifierContext,
): SurvivorCombatModifiers {
  const { actionType, isDual = false } = context
  const wounds = Math.max(0, context.wounds ?? survivor.maxHealth - survivor.health)
  const dualMultiplier = isDual ? 2 : 1

  let extraDice = 0
  let diceRollBonus = 0
  let damageBonus = 0
  let maxRangeBonus = 0
  let substituteDiceWithZombieCount = false
  let overrideMeleeDamageTo: number | null = null
  let allowRangeZeroOverride = false
  let canChooseTargetsFreely = actionType === 'melee'
  let ignoreFriendlyFire = actionType === 'melee'
  let treatAsDual = false
  let reaperExtraKill = false
  let explodingSixes = false
  let freeReload = false
  let canSplitDualTargets = false
  let canRerollAllDiceOnce = false
  let spellbookActive = false

  for (const rawId of survivor.unlockedSkillIds) {
    const meta = getSkillMetadata(rawId)
    if (!meta) continue

    switch (meta.id) {
      case 'plus_1_die_combat':
      case 'plus_1_die_melee':
      case 'plus_1_die_ranged':
      case 'plus_1_die_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          extraDice += 1 * dualMultiplier
        }
        break

      case 'frenzy_combat':
      case 'frenzy_melee':
      case 'frenzy_ranged':
      case 'frenzy_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          extraDice += wounds * dualMultiplier
        }
        break

      case 'plus_1_to_dice_roll_combat':
      case 'plus_1_to_dice_roll_melee':
      case 'plus_1_to_dice_roll_ranged':
      case 'plus_1_to_dice_roll_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          diceRollBonus += 1
        }
        break

      case 'plus_1_damage_combat':
      case 'plus_1_damage_melee':
      case 'plus_1_damage_ranged':
      case 'plus_1_damage_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          damageBonus += 1
        }
        break

      case 'plus_1_damage_with_equipment': {
        const targetEquip = survivor.skillParameters?.plus_1_damage_with_equipment
        if (targetEquip && context.equipmentId === targetEquip) {
          damageBonus += 1
        }
        break
      }

      case 'super_strength':
        if (actionType === 'melee') {
          overrideMeleeDamageTo = 3
        }
        break

      case 'plus_1_max_range':
        if (actionType === 'ranged' || actionType === 'magic') {
          maxRangeBonus += 1
        }
        break

      case 'barbarian':
        if (actionType === 'melee') {
          substituteDiceWithZombieCount = true
        }
        break

      case 'iron_rain':
        if (actionType === 'ranged') {
          substituteDiceWithZombieCount = true
        }
        break

      case 'mana_rain':
        if (actionType === 'magic') {
          substituteDiceWithZombieCount = true
        }
        break

      case 'marksman':
        if (actionType === 'ranged' || actionType === 'magic') {
          canChooseTargetsFreely = true
          ignoreFriendlyFire = true
        }
        break

      case 'point_blank':
        if (actionType === 'ranged' || actionType === 'magic') {
          allowRangeZeroOverride = true
          if (context.range === 0) {
            canChooseTargetsFreely = true
            ignoreFriendlyFire = true
          }
        }
        break

      case 'steady_hand':
        if (actionType === 'ranged' || actionType === 'magic') {
          ignoreFriendlyFire = true
        }
        break

      case 'ambidextrous':
        treatAsDual = true
        break

      case 'swordmaster':
        if (actionType === 'melee') {
          treatAsDual = true
        }
        break

      case 'reaper_combat':
      case 'reaper_melee':
      case 'reaper_ranged':
      case 'reaper_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          reaperExtraKill = true
        }
        break

      case 'roll_6_plus_1_die_combat':
      case 'roll_6_plus_1_die_melee':
      case 'roll_6_plus_1_die_ranged':
      case 'roll_6_plus_1_die_magic':
        if (matchesCombatType(meta.combatType, actionType)) {
          explodingSixes = true
        }
        break

      case 'free_reload':
        if (actionType === 'ranged') {
          freeReload = true
        }
        break

      case 'trick_shot':
        if (actionType === 'ranged' || actionType === 'magic') {
          canSplitDualTargets = true
        }
        break

      case 'lucky':
        canRerollAllDiceOnce = true
        break

      case 'spellbook':
        spellbookActive = true
        break
    }
  }

  let effectiveDice: number | null = null
  if (context.baseDice !== undefined) {
    const base =
      substituteDiceWithZombieCount && context.targetZoneZombieCount !== undefined
        ? Math.max(context.baseDice, context.targetZoneZombieCount)
        : context.baseDice
    effectiveDice = base + extraDice
  }

  let effectiveDamage: number | null = null
  if (context.baseDamage !== undefined) {
    const base =
      overrideMeleeDamageTo !== null ? overrideMeleeDamageTo : context.baseDamage
    effectiveDamage = base + damageBonus
  }

  const effectiveMaxRange =
    context.baseMaxRange !== undefined ? context.baseMaxRange + maxRangeBonus : null
  const effectiveMinRange =
    context.baseMinRange !== undefined
      ? allowRangeZeroOverride
        ? 0
        : context.baseMinRange
      : null

  return {
    extraDice,
    substituteDiceWithZombieCount,
    effectiveDice,
    diceRollBonus,
    maxDieResult: 6,
    damageBonus,
    overrideMeleeDamageTo,
    effectiveDamage,
    maxRangeBonus,
    effectiveMaxRange,
    allowRangeZeroOverride,
    effectiveMinRange,
    canChooseTargetsFreely,
    ignoreFriendlyFire,
    treatAsDual,
    reaperExtraKill,
    explodingSixes,
    freeReload,
    canSplitDualTargets,
    canRerollAllDiceOnce,
    spellbookActive,
  }
}

/**
 * Calcula todos os modificadores puros de defesa de um sobrevivente:
 * - Iron Hide: Armor roll 5+ sem armadura, ou +1 em cada dado de Armor roll com armadura (máx 6).
 * - Tough: ignora o 1º ferimento de um único zumbi em cada Zombies' Phase.
 * - Low Profile: imune a Friendly Fire de Ranged/Magic (exceto Dragon Fire).
 * - Is That All You've Got?: descarta equipamentos para negar ferimentos 1-para-1.
 * - Ironclad: imune a ferimentos de um tipo específico de zumbi.
 * - Regeneration: cura todos os ferimentos no fim da rodada se não eliminado.
 * - Rotten: ignorado por zumbis enquanto a ficha Rotten estiver ativa.
 */
export function getSurvivorDefenseModifiers(
  survivor: CharacterState,
  context: DefenseModifierContext = {},
): SurvivorDefenseModifiers {
  const hasArmor = context.hasEquippedArmor ?? (context.equippedArmorTarget != null)
  const armorNegatedBySource = Boolean(context.isAbomination || context.isDragonFire)
  const hasIronHide = hasSkill(survivor, 'iron_hide')

  let baseArmorTarget: number | null = hasArmor ? (context.equippedArmorTarget ?? null) : null
  let armorRollBonus = 0

  if (hasIronHide && !armorNegatedBySource) {
    if (!hasArmor) {
      baseArmorTarget = 5
    } else {
      armorRollBonus = 1
    }
  } else if (armorNegatedBySource) {
    baseArmorTarget = null
    armorRollBonus = 0
  }

  const canNegateWoundByDiscardingEquipment =
    hasSkill(survivor, 'is_that_all_youve_got') && !context.isDragonFire
  const availableCards = Math.max(0, context.availableDiscardableEquipmentCount ?? 0)
  const incomingWounds = Math.max(0, context.incomingWounds ?? 0)
  const maxWoundsNegatableByDiscard = canNegateWoundByDiscardingEquipment
    ? Math.min(availableCards, incomingWounds || availableCards)
    : 0

  const immuneToZombieTypes: string[] = []
  if (hasSkill(survivor, 'ironclad') && survivor.skillParameters?.ironclad) {
    immuneToZombieTypes.push(survivor.skillParameters.ironclad)
  }

  return {
    baseArmorTarget,
    armorRollBonus,
    maxDieResult: 6,
    armorNegatedBySource,
    canRerollArmorOnce: hasSkill(survivor, 'lucky') && !armorNegatedBySource,
    ignoreFirstWoundThisZombiePhase:
      hasSkill(survivor, 'tough') && !survivor.toughUsedThisZombiePhase,
    immuneToFriendlyFire: hasSkill(survivor, 'low_profile') && !context.isDragonFire,
    canNegateWoundByDiscardingEquipment,
    maxWoundsNegatableByDiscard,
    immuneToZombieTypes,
    regeneratesAtEndOfRound: hasSkill(survivor, 'regeneration') && survivor.health > 0,
    ignoredByZombies: hasSkill(survivor, 'rotten') && Boolean(survivor.rottenActive),
  }
}

const ALL_TYPED_FREE_ACTION_KINDS: readonly TypedFreeActionKind[] = [
  'move',
  'combat',
  'melee',
  'ranged',
  'magic',
  'enchantment',
  'search',
  'open_door',
]

const DYNAMIC_FREE_ACTION_SKILL_MAP: Readonly<Record<TypedFreeActionKind, SkillId>> = {
  move: 'plus_1_free_move_action',
  combat: 'bloodlust_combat',
  melee: 'bloodlust_melee',
  ranged: 'bloodlust_ranged',
  magic: 'bloodlust_magic',
  enchantment: 'plus_1_free_enchantment_action',
  search: 'plus_1_free_search_action',
  open_door: 'break_in',
}

function getAllowedActionTypesForKind(kind: TypedFreeActionKind): readonly ConcreteActionType[] {
  if (kind === 'combat') return ['melee', 'ranged', 'magic']
  return [kind]
}

function getAllowedActionTypesForSkill(skillId: SkillId): readonly ConcreteActionType[] {
  const meta = getSkillMetadata(skillId)
  if (meta?.allowedActionTypes) return meta.allowedActionTypes
  if (meta?.typedFreeAction) return getAllowedActionTypesForKind(meta.typedFreeAction)
  return []
}

/**
 * Retorna o pool estruturado de ações livres tipadas do sobrevivente,
 * preservando a tipagem estrita (nunca colapsando em AP genérico).
 */
export function getSurvivorFreeActions(survivor: CharacterState): SurvivorFreeActionPool {
  const byType: Record<TypedFreeActionKind, number> = {
    move: 0,
    combat: 0,
    melee: 0,
    ranged: 0,
    magic: 0,
    enchantment: 0,
    search: 0,
    open_door: 0,
  }

  const slots: TypedFreeActionSlot[] = []
  const tracked = survivor.typedFreeActionsRemaining

  if (tracked !== undefined) {
    // Usa o saldo rastreado no estado do turno atual
    const remainingCopy: Partial<Record<TypedFreeActionKind, number>> = { ...tracked }
    for (const rawId of survivor.unlockedSkillIds) {
      const meta = getSkillMetadata(rawId)
      if (!meta?.typedFreeAction) continue
      const kind = meta.typedFreeAction
      const avail = remainingCopy[kind] ?? 0
      const slotRemaining = avail > 0 ? 1 : 0
      if (avail > 0) {
        remainingCopy[kind] = avail - 1
      }
      slots.push({
        skillId: meta.id,
        typedFreeAction: kind,
        allowedActionTypes: getAllowedActionTypesForSkill(meta.id),
        remaining: slotRemaining,
      })
    }

    // Inclui ações livres concedidas dinamicamente no turno (ex.: Bloodlust: Melee/Ranged/Magic/Combat)
    for (const kind of ALL_TYPED_FREE_ACTION_KINDS) {
      const extraRemaining = remainingCopy[kind] ?? 0
      if (extraRemaining > 0) {
        slots.push({
          skillId: DYNAMIC_FREE_ACTION_SKILL_MAP[kind],
          typedFreeAction: kind,
          allowedActionTypes: getAllowedActionTypesForKind(kind),
          remaining: extraRemaining,
        })
      }
      byType[kind] = Math.max(0, tracked[kind] ?? 0)
    }
  } else {
    // Estado sem saldo inicializado explicitamente: deriva a capacidade por turno das skills desbloqueadas
    for (const rawId of survivor.unlockedSkillIds) {
      const meta = getSkillMetadata(rawId)
      if (!meta?.typedFreeAction) continue
      const kind = meta.typedFreeAction
      byType[kind] += 1
      slots.push({
        skillId: meta.id,
        typedFreeAction: kind,
        allowedActionTypes: getAllowedActionTypesForSkill(meta.id),
        remaining: 1,
      })
    }
  }

  const totalTypedFreeActions = ALL_TYPED_FREE_ACTION_KINDS.reduce(
    (sum, kind) => sum + byType[kind],
    0,
  )

  return {
    totalTypedFreeActions,
    byType,
    slots,
  }
}

/**
 * Verifica se há alguma ação livre tipada compatível com a ação concreta solicitada.
 */
export function canUseTypedFreeAction(
  pool: SurvivorFreeActionPool,
  actionType: ConcreteActionType,
): boolean {
  return pool.slots.some(
    slot => slot.remaining > 0 && slot.allowedActionTypes.includes(actionType),
  )
}

/**
 * Consome 1 ação livre tipada compatível com `actionType`, preferindo slots específicos
 * (ex.: `melee`) antes de slots compostos (ex.: `combat` ou `spellcaster`).
 * Nunca consome AP genérico e nunca vaza entre tipos incompatíveis.
 */
export function consumeTypedFreeAction(
  survivor: CharacterState,
  actionType: ConcreteActionType,
): ConsumeFreeActionResult {
  const pool = getSurvivorFreeActions(survivor)
  const matchingSlots = pool.slots.filter(
    slot => slot.remaining > 0 && slot.allowedActionTypes.includes(actionType),
  )

  if (matchingSlots.length === 0) {
    return {
      ok: false,
      survivor,
      reason: `Nenhuma ação livre tipada disponível compatível com "${actionType}".`,
    }
  }

  // Prefere o slot mais específico (menor número de allowedActionTypes)
  matchingSlots.sort((a, b) => a.allowedActionTypes.length - b.allowedActionTypes.length)
  const chosen = matchingSlots[0]

  const currentTracked: Record<TypedFreeActionKind, number> = {
    ...pool.byType,
  }
  currentTracked[chosen.typedFreeAction] = Math.max(
    0,
    currentTracked[chosen.typedFreeAction] - 1,
  )

  const nextTracked: Partial<Record<TypedFreeActionKind, number>> = {}
  for (const kind of ALL_TYPED_FREE_ACTION_KINDS) {
    if (currentTracked[kind] > 0) {
      nextTracked[kind] = currentTracked[kind]
    }
  }

  return {
    ok: true,
    consumedFrom: chosen.typedFreeAction,
    survivor: {
      ...survivor,
      typedFreeActionsRemaining: nextTracked,
    },
  }
}

/**
 * Calcula todos os modificadores puros de movimento de um sobrevivente.
 */
export function getSurvivorMovementModifiers(
  survivor: CharacterState,
  context: MovementModifierContext = {},
): SurvivorMovementModifiers {
  const zombiesInStartingZone = Math.max(0, context.startingZoneZombieCount ?? 0)
  const ignoresZombiesOnExit = hasSkill(survivor, 'slippery')
  const extraApPerZombieOnExit = ignoresZombiesOnExit ? 0 : 1
  const totalExitApCost = 1 + zombiesInStartingZone * extraApPerZombieOnExit

  let zonesPerMoveAction = hasSkill(survivor, 'two_zones_per_move_action') ? 2 : 1
  if (hasSkill(survivor, 'plus_1_zone_per_move')) {
    zonesPerMoveAction += 1
  }

  const sprintAvailable =
    hasSkill(survivor, 'sprint') && !hasUsedOncePerTurn(survivor, 'sprint')
  const jumpAvailable =
    hasSkill(survivor, 'jump') && !hasUsedOncePerTurn(survivor, 'jump')
  const freePool = getSurvivorFreeActions(survivor)

  return {
    zonesPerMoveAction,
    sprintMaxZones: sprintAvailable ? 3 : null,
    sprintAvailable,
    extraApPerZombieOnExit,
    totalExitApCost,
    ignoresZombiesOnExit,
    stopsOnEnteringZombieZone: true,
    jumpAvailable,
    chargeAvailable: hasSkill(survivor, 'charge'),
    hitAndRunEnabled: hasSkill(survivor, 'hit_and_run'),
    blitzEnabled: hasSkill(survivor, 'blitz'),
    freeMoveActions: freePool.byType.move,
    pendingFreeMoves:
      (survivor.pendingHitAndRunMoves ?? 0) + (survivor.pendingBlitzMoves ?? 0),
  }
}

/**
 * Calcula modificadores puros de busca (Search) para um sobrevivente.
 */
export function getSurvivorSearchModifiers(
  survivor: CharacterState,
): SurvivorSearchModifiers {
  const extraCards = hasSkill(survivor, 'search_plus_1_card') ? 1 : 0
  const freePool = getSurvivorFreeActions(survivor)
  return {
    extraCards,
    totalCardsDrawn: 1 + extraCards,
    canSearchAnyZone: hasSkill(survivor, 'scavenger'),
    matchingSetDualCopy: hasSkill(survivor, 'matching_set'),
    destinyRerollAvailable:
      hasSkill(survivor, 'destiny') && !hasUsedOncePerTurn(survivor, 'destiny'),
    holdYourNoseAvailable:
      hasSkill(survivor, 'hold_your_nose') &&
      !hasUsedOncePerTurn(survivor, 'hold_your_nose'),
    freeSearchActions: freePool.byType.search,
    maxSearchesPerTurn: 1,
  }
}

/**
 * Hook puro `after_attack`: resolve efeitos pós-ataque como `Hit & run`, `Blitz` e `Reaper`.
 * - Hit & run (Nelly/Clovis Red): se eliminou >= 1 zumbi, concede 1 movimento livre imediato
 *   ignorando zumbis na zona atual ao sair (regra oficial em `skills.md`).
 * - Blitz: se eliminou o último zumbi da zona, concede 1 movimento livre imediato.
 * - Reaper: se acertou >= 1 golpe do tipo compatível, permite abater 1 zumbi idêntico extra.
 */
export function resolveAfterAttackHook(
  survivor: CharacterState,
  input: AfterAttackHookInput,
): AfterAttackHookResult {
  const triggeredSkills: SkillId[] = []
  let nextSurvivor = survivor
  let grantedFreeMoveAction = false
  let freeMoveIgnoresZombiesOnExit = false

  if (input.zombiesKilled >= 1 && hasSkill(survivor, 'hit_and_run')) {
    triggeredSkills.push('hit_and_run')
    grantedFreeMoveAction = true
    freeMoveIgnoresZombiesOnExit = true
    nextSurvivor = {
      ...nextSurvivor,
      pendingHitAndRunMoves: (nextSurvivor.pendingHitAndRunMoves ?? 0) + 1,
    }
  }

  if (input.killedLastZombieInZone && input.zombiesKilled >= 1 && hasSkill(survivor, 'blitz')) {
    triggeredSkills.push('blitz')
    grantedFreeMoveAction = true
    nextSurvivor = {
      ...nextSurvivor,
      pendingBlitzMoves: (nextSurvivor.pendingBlitzMoves ?? 0) + 1,
    }
  }

  const combatMods = getSurvivorCombatModifiers(survivor, { actionType: input.actionType })
  const reaperAvailable =
    combatMods.reaperExtraKill && (input.hitsScored ?? input.zombiesKilled) >= 1
  if (reaperAvailable) {
    const reaperSkill = survivor.unlockedSkillIds.find(id => id.startsWith('reaper_')) as
      | SkillId
      | undefined
    if (reaperSkill) triggeredSkills.push(reaperSkill)
  }

  return {
    survivor: nextSurvivor,
    triggeredSkills,
    grantedFreeMoveAction,
    freeMoveIgnoresZombiesOnExit,
    reaperAvailable,
  }
}

/**
 * Resolve ações especiais ativadas por skills do glossário Black Plague de forma
 * 100% pura e determinística.
 */
export function resolveSpecialSkillAction(
  survivor: CharacterState,
  request: SpecialSkillActionRequest,
): SpecialSkillActionResult {
  if (!hasSkill(survivor, request.skillId)) {
    return {
      ok: false,
      survivor,
      apCost: 0,
      errorCode: 'SKILL_NOT_UNLOCKED',
      message: `Sobrevivente "${survivor.characterId}" não possui a skill "${request.skillId}".`,
    }
  }

  const meta = getSkillMetadata(request.skillId)
  if (meta?.oncePerTurn && hasUsedOncePerTurn(survivor, request.skillId)) {
    return {
      ok: false,
      survivor,
      apCost: 0,
      errorCode: 'SKILL_ALREADY_USED_THIS_TURN',
      message: `A skill "${meta.name}" só pode ser usada uma vez por turno.`,
    }
  }

  switch (request.skillId) {
    case 'bloodlust_melee':
    case 'bloodlust_ranged':
    case 'bloodlust_magic':
    case 'bloodlust_combat': {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INSUFFICIENT_ACTIONS',
          message: 'Bloodlust requer 1 Ação (AP).',
        }
      }
      if (request.distance < 1 || request.distance > 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Bloodlust permite mover 1 ou 2 zonas.',
        }
      }
      if (request.targetZoneZombieCount < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'TARGET_ZONE_HAS_NO_ZOMBIES',
          message: 'Bloodlust exige que a zona de destino contenha pelo menos 1 zumbi.',
        }
      }
      const freeActionMap: Record<
        'bloodlust_melee' | 'bloodlust_ranged' | 'bloodlust_magic' | 'bloodlust_combat',
        TypedFreeActionKind
      > = {
        bloodlust_melee: 'melee',
        bloodlust_ranged: 'ranged',
        bloodlust_magic: 'magic',
        bloodlust_combat: 'combat',
      }
      const grantedFreeAction = freeActionMap[request.skillId]
      const currentFree = survivor.typedFreeActionsRemaining?.[grantedFreeAction] ?? 0
      const nextSurvivor: CharacterState = {
        ...survivor,
        zoneId: request.targetZoneId,
        actionsRemaining: survivor.actionsRemaining - 1,
        typedFreeActionsRemaining: {
          ...(survivor.typedFreeActionsRemaining ?? {}),
          [grantedFreeAction]: currentFree + 1,
        },
      }
      return {
        ok: true,
        survivor: nextSurvivor,
        apCost: 1,
        movedToZoneId: request.targetZoneId,
        grantedFreeAction,
      }
    }

    case 'charge': {
      if (request.distance < 1 || request.distance > 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Charge permite mover 1 ou 2 zonas.',
        }
      }
      if (request.targetZoneZombieCount < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'TARGET_ZONE_HAS_NO_ZOMBIES',
          message: 'Charge exige destino com pelo menos 1 zumbi.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
        },
        apCost: 0,
        movedToZoneId: request.targetZoneId,
      }
    }

    case 'sprint': {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INSUFFICIENT_ACTIONS',
          message: 'Sprint requer 1 Ação de Movimento.',
        }
      }
      if (request.distance < 2 || request.distance > 3) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Sprint move 2 ou 3 zonas em 1 ação.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
          actionsRemaining: survivor.actionsRemaining - 1,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'sprint'),
        },
        apCost: 1,
        movedToZoneId: request.targetZoneId,
      }
    }

    case 'jump': {
      const exitPenalty = Math.max(0, request.startingZoneZombieCount ?? 0)
      const requiredAp = 1 + exitPenalty
      if (survivor.actionsRemaining < requiredAp) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INSUFFICIENT_ACTIONS',
          message: `Jump requer ${requiredAp} AP (1 base + ${exitPenalty} penalidade de zumbis).`,
        }
      }
      if (request.distance !== 2) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Jump move exatamente 2 zonas, pulando a zona intermediária.',
        }
      }
      if (!request.hasLineOfSight) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'NO_LINE_OF_SIGHT',
          message: 'Jump exige Linha de Visão até a zona de destino.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          zoneId: request.targetZoneId,
          actionsRemaining: survivor.actionsRemaining - requiredAp,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'jump'),
        },
        apCost: requiredAp,
        movedToZoneId: request.targetZoneId,
      }
    }

    case 'shove': {
      if (request.distance !== 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Shove empurra zumbis para uma zona a alcance 1.',
        }
      }
      if (!request.hasClearPath) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'PATH_BLOCKED',
          message: 'Shove exige passagem livre entre as zonas.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'shove'),
        },
        apCost: 0,
        affectedZoneId: request.targetZoneId,
        pushedZombieCount: Math.max(0, request.zombiesInCurrentZone),
      }
    }

    case 'taunt': {
      if (!request.hasLineOfSight) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'NO_LINE_OF_SIGHT',
          message: 'Taunt exige Linha de Visão até a zona alvo.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'taunt'),
        },
        apCost: 0,
        affectedZoneId: request.targetZoneId,
        tauntedZombieCount: Math.max(0, request.zombiesInTargetZone),
      }
    }

    case 'born_leader': {
      if (request.allySurvivorId === survivor.characterId) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_TARGET',
          message: 'Born leader deve doar a ação livre para outro sobrevivente.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'born_leader'),
        },
        apCost: 0,
        allyGrantedBonusAction: request.allySurvivorId,
      }
    }

    case 'lifesaver': {
      if (request.distance !== 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INVALID_DISTANCE',
          message: 'Lifesaver alcança apenas zonas a distância 1.',
        }
      }
      if (!request.hasClearPath || request.involvesVault) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'PATH_BLOCKED',
          message: 'Lifesaver exige caminho livre e não pode extrair de/para Cofres (Vaults).',
        }
      }
      if (request.zombiesInSourceZone < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'TARGET_ZONE_HAS_NO_ZOMBIES',
          message: 'Lifesaver só pode ser usado em zonas contendo pelo menos 1 zumbi.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'lifesaver'),
        },
        apCost: 0,
        affectedZoneId: request.sourceZoneId,
        rescuedSurvivorIds: [...request.rescuedSurvivorIds],
      }
    }

    case 'medic': {
      if (!request.sameZone) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'NOT_SAME_ZONE',
          message: 'Medic exige que o alvo esteja na mesma zona.',
        }
      }
      if (request.targetWounds < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'TARGET_UNINJURED',
          message: 'O sobrevivente alvo não possui ferimentos para curar.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'medic'),
        },
        apCost: 0,
        healedSurvivorId: request.targetSurvivorId,
        healedWounds: 1,
      }
    }

    case 'lock_it_down': {
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INSUFFICIENT_ACTIONS',
          message: 'Lock it down requer 1 Ação.',
        }
      }
      if (!request.doorCurrentlyOpen) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'DOOR_NOT_OPEN',
          message: 'A porta precisa estar aberta para ser fechada com Lock it down.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          actionsRemaining: survivor.actionsRemaining - 1,
        },
        apCost: 1,
        closedDoorId: request.doorId,
      }
    }

    case 'loud': {
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'loud'),
        },
        apCost: 0,
        loudZoneId: survivor.zoneId,
      }
    }

    case 'transmutation': {
      if (!request.discardedEquipmentId) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'NO_EQUIPMENT_SPECIFIED',
          message: 'Transmutation requer descartar uma carta de equipamento.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          usedOncePerTurnSkills: markUsedOncePerTurn(survivor, 'transmutation'),
        },
        apCost: 0,
        drawReplacementEquipment: true,
      }
    }

    case 'break_in': {
      if (request.prerequisitesMet === false) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'PREREQUISITES_NOT_MET',
          message: 'Pré-requisitos da porta (ex.: objetivo colorido) ainda não foram atendidos.',
        }
      }
      const freeAttempt = consumeTypedFreeAction(survivor, 'open_door')
      if (freeAttempt.ok) {
        return {
          ok: true,
          survivor: freeAttempt.survivor,
          apCost: 0,
          openedDoorId: request.doorId,
          makesNoise: false,
        }
      }
      if (survivor.actionsRemaining < 1) {
        return {
          ok: false,
          survivor,
          apCost: 0,
          errorCode: 'INSUFFICIENT_ACTIONS',
          message: 'Sem ação livre de abrir porta nem AP restante.',
        }
      }
      return {
        ok: true,
        survivor: {
          ...survivor,
          actionsRemaining: survivor.actionsRemaining - 1,
        },
        apCost: 1,
        openedDoorId: request.doorId,
        makesNoise: false,
      }
    }

    case 'is_that_all_youve_got': {
      const negatedWounds = Math.min(
        request.discardedEquipmentIds.length,
        Math.max(0, request.incomingWounds),
      )
      return {
        ok: true,
        survivor,
        apCost: 0,
        negatedWounds,
      }
    }
  }
}
