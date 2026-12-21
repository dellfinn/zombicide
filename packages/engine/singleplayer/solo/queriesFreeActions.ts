import {
  getSurvivorFreeActions,
  getSurvivorMovementModifiers,
  getSurvivorSearchModifiers,
  type CharacterState,
  type TypedFreeActionKind,
} from "../../characters/index.ts";
import type { AttackKind } from "../../combat/index.ts";
import { getAccessibleZones, type ZoneId } from "../../navigation/index.ts";
import type { PlayableMatchState } from "../../scenarios/index.ts";
import {
  hasCastableEnchantmentInHands,
  hasReachableAttackForModes,
} from "./queriesFreeActionChecks.ts";
import { isSurvivorEscaped } from "./stateSync.ts";
import { getBestDoorOpener } from "./weapons.ts";

export interface UsableFreeActionOptions {
  readonly unloadedWeaponIds?: readonly string[];
  readonly castEnchantmentCopyIdsThisTurn?: readonly string[];
  readonly speedBonusMoves?: number;
  readonly freeReorganizeAllowed?: boolean;
  readonly hasPendingSearchLoot?: boolean;
}

function canSearchOriginZone(
  match: PlayableMatchState,
  survivor: CharacterState,
  characterId: string,
  originZone: ZoneId,
  zombiesInOrigin: number,
): boolean {
  const zone = match.navigation.graph.zones[originZone];
  const searchMods = getSurvivorSearchModifiers(survivor);
  const hasCards =
    match.equipmentDeck.drawPile.length > 0 || match.equipmentDeck.discardPile.length > 0;
  return (
    zone !== undefined &&
    zone.category !== "vault" &&
    (zone.category === "building" || searchMods.canSearchAnyZone) &&
    zombiesInOrigin === 0 &&
    match.searchedThisTurnByChar?.[characterId] !== true &&
    hasCards
  );
}

function canOpenAdjacentDoor(
  match: PlayableMatchState,
  characterId: string,
  originZone: ZoneId,
): boolean {
  const hasAdjacentClosedDoor = Object.values(match.navigation.graph.doors).some(
    (door) =>
      door.state === "closed" && (door.zones[0] === originZone || door.zones[1] === originZone),
  );
  return (
    hasAdjacentClosedDoor &&
    getBestDoorOpener(
      match.inventories[characterId],
      match.equipmentDeck.definitions,
      match.characterDefinitions[characterId]?.bodySlotEquipmentId,
    ) !== null
  );
}

const COMBAT_FREE_MODES: Partial<Record<TypedFreeActionKind, readonly AttackKind[]>> = {
  melee: ["melee"],
  ranged: ["ranged"],
  combat: ["melee", "ranged", "magic"],
};

interface FreeActionCheckContext {
  readonly kind: TypedFreeActionKind;
  readonly match: PlayableMatchState;
  readonly survivor: CharacterState;
  readonly characterId: string;
  readonly originZone: ZoneId;
  readonly zombiesInOrigin: number;
  readonly canPerformFreeMove: boolean;
  readonly unloadedWeaponIds: readonly string[];
  readonly castCopyIds: readonly string[];
}

function isTypedFreeActionUsable(ctx: FreeActionCheckContext): boolean {
  const { kind, match, survivor, characterId, originZone, unloadedWeaponIds, castCopyIds } = ctx;
  if (kind === "move") return ctx.canPerformFreeMove;
  const combatModes = COMBAT_FREE_MODES[kind];
  if (combatModes !== undefined) {
    return hasReachableAttackForModes(
      match,
      survivor,
      characterId,
      originZone,
      combatModes,
      unloadedWeaponIds,
    );
  }
  if (kind === "magic") {
    return (
      hasReachableAttackForModes(
        match,
        survivor,
        characterId,
        originZone,
        ["magic"],
        unloadedWeaponIds,
      ) || hasCastableEnchantmentInHands(match, characterId, originZone, castCopyIds)
    );
  }
  if (kind === "enchantment") {
    return hasCastableEnchantmentInHands(match, characterId, originZone, castCopyIds);
  }
  if (kind === "search") {
    return canSearchOriginZone(match, survivor, characterId, originZone, ctx.zombiesInOrigin);
  }
  if (kind === "open_door") return canOpenAdjacentDoor(match, characterId, originZone);
  return true;
}

const TYPED_FREE_ACTION_KINDS: readonly TypedFreeActionKind[] = [
  "move",
  "melee",
  "ranged",
  "combat",
  "magic",
  "enchantment",
  "search",
  "open_door",
];

function hasImmediateFreeMoveOption(
  survivor: CharacterState,
  accessibleCount: number,
  canPerformFreeMove: boolean,
  speedBonusMoves: number | undefined,
): boolean {
  if ((survivor.pendingHitAndRunMoves ?? 0) > 0 && accessibleCount > 0) return true;
  return (
    ((survivor.pendingBlitzMoves ?? 0) > 0 || (speedBonusMoves ?? 0) > 0) && canPerformFreeMove
  );
}

function computeFreeMoveAvailability(
  match: PlayableMatchState,
  survivor: CharacterState,
  originZone: ZoneId,
) {
  const accessibleCount = getAccessibleZones(match.navigation.graph, originZone).length;
  const zombiesInOrigin = match.enemies.filter(
    (e) => e.health > 0 && e.zoneId === originZone,
  ).length;
  const moveMods = getSurvivorMovementModifiers(survivor, {
    startingZoneZombieCount: zombiesInOrigin,
  });
  const canPerformFreeMove =
    accessibleCount > 0 &&
    (moveMods.ignoresZombiesOnExit ? 0 : zombiesInOrigin) <= survivor.actionsRemaining;
  return { accessibleCount, zombiesInOrigin, canPerformFreeMove };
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
  const survivor = match.characters[characterId];
  if (
    survivor === undefined ||
    survivor.health <= 0 ||
    isSurvivorEscaped(match.mission, characterId)
  ) {
    return false;
  }
  if (options.freeReorganizeAllowed === true || options.hasPendingSearchLoot === true) return true;
  const originZone = match.navigation.entities[characterId]?.zoneId ?? survivor.zoneId;
  if (originZone.length === 0) return false;

  const { accessibleCount, zombiesInOrigin, canPerformFreeMove } = computeFreeMoveAvailability(
    match,
    survivor,
    originZone,
  );
  if (
    hasImmediateFreeMoveOption(
      survivor,
      accessibleCount,
      canPerformFreeMove,
      options.speedBonusMoves,
    )
  ) {
    return true;
  }
  const freeActions = getSurvivorFreeActions(survivor);
  return TYPED_FREE_ACTION_KINDS.some(
    (kind) =>
      (freeActions.byType[kind] ?? 0) > 0 &&
      isTypedFreeActionUsable({
        kind,
        match,
        survivor,
        characterId,
        originZone,
        zombiesInOrigin,
        canPerformFreeMove,
        unloadedWeaponIds: options.unloadedWeaponIds ?? [],
        castCopyIds: options.castEnchantmentCopyIdsThisTurn ?? [],
      }),
  );
}
