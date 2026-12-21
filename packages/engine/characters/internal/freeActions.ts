/* oxlint-disable max-lines-per-function -- Cálculo do pool de ações livres tipadas de sobreviventes */
import { getSkillMetadata } from "../skills-registry.ts";
import type {
  CharacterState,
  ConcreteActionType,
  ConsumeFreeActionResult,
  MovementModifierContext,
  SkillId,
  SurvivorFreeActionPool,
  SurvivorMovementModifiers,
  SurvivorSearchModifiers,
  TypedFreeActionKind,
  TypedFreeActionSlot,
} from "../types.ts";
import { hasSkill, hasUsedOncePerTurn } from "./helpers.ts";

export const ALL_TYPED_FREE_ACTION_KINDS: readonly TypedFreeActionKind[] = [
  "move",
  "combat",
  "melee",
  "ranged",
  "magic",
  "enchantment",
  "search",
  "open_door",
];

export const DYNAMIC_FREE_ACTION_SKILL_MAP: Readonly<Record<TypedFreeActionKind, SkillId>> = {
  move: "plus_1_free_move_action",
  combat: "bloodlust_combat",
  melee: "bloodlust_melee",
  ranged: "bloodlust_ranged",
  magic: "bloodlust_magic",
  enchantment: "plus_1_free_enchantment_action",
  search: "plus_1_free_search_action",
  open_door: "break_in",
};

export function getAllowedActionTypesForKind(
  kind: TypedFreeActionKind,
): readonly ConcreteActionType[] {
  if (kind === "combat") return ["melee", "ranged", "magic"];
  return [kind];
}

export function getAllowedActionTypesForSkill(skillId: SkillId): readonly ConcreteActionType[] {
  const meta = getSkillMetadata(skillId);
  if (meta?.allowedActionTypes) return meta.allowedActionTypes;
  if (meta?.typedFreeAction) return getAllowedActionTypesForKind(meta.typedFreeAction);
  return [];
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
  };

  const slots: TypedFreeActionSlot[] = [];
  const tracked = survivor.typedFreeActionsRemaining;

  if (tracked !== undefined) {
    // Usa o saldo rastreado no estado do turno atual
    const remainingCopy: Partial<Record<TypedFreeActionKind, number>> = { ...tracked };
    for (const rawId of survivor.unlockedSkillIds) {
      const meta = getSkillMetadata(rawId);
      if (!meta?.typedFreeAction) continue;
      const kind = meta.typedFreeAction;
      const avail = remainingCopy[kind] ?? 0;
      const slotRemaining = avail > 0 ? 1 : 0;
      if (avail > 0) {
        remainingCopy[kind] = avail - 1;
      }
      slots.push({
        skillId: meta.id,
        typedFreeAction: kind,
        allowedActionTypes: getAllowedActionTypesForSkill(meta.id),
        remaining: slotRemaining,
      });
    }

    // Inclui ações livres concedidas dinamicamente no turno (ex.: Bloodlust: Melee/Ranged/Magic/Combat)
    for (const kind of ALL_TYPED_FREE_ACTION_KINDS) {
      const extraRemaining = remainingCopy[kind] ?? 0;
      if (extraRemaining > 0) {
        slots.push({
          skillId: DYNAMIC_FREE_ACTION_SKILL_MAP[kind],
          typedFreeAction: kind,
          allowedActionTypes: getAllowedActionTypesForKind(kind),
          remaining: extraRemaining,
        });
      }
      byType[kind] = Math.max(0, tracked[kind] ?? 0);
    }
  } else {
    // Estado sem saldo inicializado explicitamente: deriva a capacidade por turno das skills desbloqueadas
    for (const rawId of survivor.unlockedSkillIds) {
      const meta = getSkillMetadata(rawId);
      if (!meta?.typedFreeAction) continue;
      const kind = meta.typedFreeAction;
      byType[kind] += 1;
      slots.push({
        skillId: meta.id,
        typedFreeAction: kind,
        allowedActionTypes: getAllowedActionTypesForSkill(meta.id),
        remaining: 1,
      });
    }
  }

  const totalTypedFreeActions = ALL_TYPED_FREE_ACTION_KINDS.reduce(
    (sum, kind) => sum + byType[kind],
    0,
  );

  return {
    totalTypedFreeActions,
    byType,
    slots,
  };
}

/**
 * Verifica se há alguma ação livre tipada compatível com a ação concreta solicitada.
 */
export function canUseTypedFreeAction(
  pool: SurvivorFreeActionPool,
  actionType: ConcreteActionType,
): boolean {
  return pool.slots.some(
    (slot) => slot.remaining > 0 && slot.allowedActionTypes.includes(actionType),
  );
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
  const pool = getSurvivorFreeActions(survivor);
  const matchingSlots = pool.slots.filter(
    (slot) => slot.remaining > 0 && slot.allowedActionTypes.includes(actionType),
  );

  if (matchingSlots.length === 0) {
    return {
      ok: false,
      survivor,
      reason: `Nenhuma ação livre tipada disponível compatível com "${actionType}".`,
    };
  }

  // Prefere o slot mais específico (menor número de allowedActionTypes)
  matchingSlots.sort((a, b) => a.allowedActionTypes.length - b.allowedActionTypes.length);
  const chosen = matchingSlots[0];

  const currentTracked: Record<TypedFreeActionKind, number> = {
    ...pool.byType,
  };
  currentTracked[chosen.typedFreeAction] = Math.max(0, currentTracked[chosen.typedFreeAction] - 1);

  const nextTracked: Partial<Record<TypedFreeActionKind, number>> = {};
  for (const kind of ALL_TYPED_FREE_ACTION_KINDS) {
    if (currentTracked[kind] > 0) {
      nextTracked[kind] = currentTracked[kind];
    }
  }

  return {
    ok: true,
    consumedFrom: chosen.typedFreeAction,
    survivor: {
      ...survivor,
      typedFreeActionsRemaining: nextTracked,
    },
  };
}

/**
 * Calcula todos os modificadores puros de movimento de um sobrevivente.
 */
export function getSurvivorMovementModifiers(
  survivor: CharacterState,
  context: MovementModifierContext = {},
): SurvivorMovementModifiers {
  const zombiesInStartingZone = Math.max(0, context.startingZoneZombieCount ?? 0);
  const ignoresZombiesOnExit = hasSkill(survivor, "slippery");
  const extraApPerZombieOnExit = ignoresZombiesOnExit ? 0 : 1;
  const totalExitApCost = 1 + zombiesInStartingZone * extraApPerZombieOnExit;

  let zonesPerMoveAction = hasSkill(survivor, "two_zones_per_move_action") ? 2 : 1;
  if (hasSkill(survivor, "plus_1_zone_per_move")) {
    zonesPerMoveAction += 1;
  }

  const sprintAvailable = hasSkill(survivor, "sprint") && !hasUsedOncePerTurn(survivor, "sprint");
  const jumpAvailable = hasSkill(survivor, "jump") && !hasUsedOncePerTurn(survivor, "jump");
  const freePool = getSurvivorFreeActions(survivor);

  return {
    zonesPerMoveAction,
    sprintMaxZones: sprintAvailable ? 3 : null,
    sprintAvailable,
    extraApPerZombieOnExit,
    totalExitApCost,
    ignoresZombiesOnExit,
    stopsOnEnteringZombieZone: true,
    jumpAvailable,
    chargeAvailable: hasSkill(survivor, "charge"),
    hitAndRunEnabled: hasSkill(survivor, "hit_and_run"),
    blitzEnabled: hasSkill(survivor, "blitz"),
    freeMoveActions: freePool.byType.move,
    pendingFreeMoves: (survivor.pendingHitAndRunMoves ?? 0) + (survivor.pendingBlitzMoves ?? 0),
  };
}

/**
 * Calcula modificadores puros de busca (Search) para um sobrevivente.
 */
export function getSurvivorSearchModifiers(survivor: CharacterState): SurvivorSearchModifiers {
  const extraCards = hasSkill(survivor, "search_plus_1_card") ? 1 : 0;
  const freePool = getSurvivorFreeActions(survivor);
  return {
    extraCards,
    totalCardsDrawn: 1 + extraCards,
    canSearchAnyZone: hasSkill(survivor, "scavenger"),
    matchingSetDualCopy: hasSkill(survivor, "matching_set"),
    destinyRerollAvailable:
      hasSkill(survivor, "destiny") && !hasUsedOncePerTurn(survivor, "destiny"),
    holdYourNoseAvailable:
      hasSkill(survivor, "hold_your_nose") && !hasUsedOncePerTurn(survivor, "hold_your_nose"),
    freeSearchActions: freePool.byType.search,
    maxSearchesPerTurn: 1,
  };
}
