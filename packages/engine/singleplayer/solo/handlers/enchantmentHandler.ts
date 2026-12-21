import {
  canUseTypedFreeAction,
  getSurvivorFreeActions,
  type CharacterState,
} from "../../../characters/index.ts";
import {
  castEnchantment,
  type CombatZoneEnemy,
  type EnchantmentEffect,
  type ZombieCategory,
} from "../../../combat/index.ts";
import { getDistance, hasLineOfSight } from "../../../navigation/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { consumeActionOrTypedFree, syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";

function toZombieCategory(typeId: string): ZombieCategory {
  if (
    typeId === "walker" ||
    typeId === "runner" ||
    typeId === "fatty" ||
    typeId === "abomination" ||
    typeId === "necromancer"
  ) {
    return typeId;
  }
  return "walker";
}

function applyEnchantmentEffect(
  state: SoloMatchState,
  nextCharacters: Record<string, CharacterState>,
  effect: EnchantmentEffect,
) {
  let nextEnemies = state.match.enemies;
  let nextInvisible = state.invisibleSurvivorIds;
  let nextSpeedBonus = state.speedBonusMovesByChar;

  if (effect.type === "HEALING") {
    const target = nextCharacters[effect.targetSurvivorId];
    if (target !== undefined && target.health > 0) {
      nextCharacters[effect.targetSurvivorId] = {
        ...target,
        health: Math.min(target.maxHealth, target.health + effect.woundsHealed),
      };
    }
  } else if (effect.type === "INVISIBILITY") {
    if (!nextInvisible.includes(effect.targetSurvivorId)) {
      nextInvisible = [...nextInvisible, effect.targetSurvivorId];
    }
  } else if (effect.type === "REPULSE") {
    const pushedSet = new Set(effect.pushedZombieIds);
    const destZone = effect.toZoneId;
    nextEnemies = state.match.enemies.map((e) =>
      pushedSet.has(e.id) ? { ...e, zoneId: destZone } : e,
    );
  } else if (effect.type === "SPEED") {
    const tId = effect.targetSurvivorId;
    nextSpeedBonus = {
      ...nextSpeedBonus,
      [tId]: (nextSpeedBonus[tId] ?? 0) + effect.freeMoveActionsGranted,
    };
  }
  return { nextEnemies, nextInvisible, nextSpeedBonus };
}

function runCastEnchantmentCheck(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "cast_enchantment" }>,
  ctx: SoloCommandContext,
  isFreeEnchant: boolean,
) {
  const { activeCharId, activeChar } = ctx;
  const inv = state.match.inventories[activeCharId];
  const handCopy =
    command.copyInstanceId !== undefined
      ? inv.hands.find((i) => i.instanceId === command.copyInstanceId)
      : inv.hands.find((i) => i.definitionId === command.enchantmentId);

  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const targetSurvivorId = command.targetSurvivorId ?? activeCharId;
  const targetChar = state.match.characters[targetSurvivorId];
  const targetZoneId =
    command.targetZoneId ??
    (targetChar !== undefined
      ? (state.match.navigation.entities[targetSurvivorId]?.zoneId ?? targetChar.zoneId)
      : actorZone);

  const distance = getDistance(state.match.navigation.graph, actorZone, targetZoneId) ?? 99;
  const los =
    actorZone === targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, targetZoneId);
  const zombiesInTarget: CombatZoneEnemy[] = state.match.enemies
    .filter((e) => e.health > 0 && e.zoneId === targetZoneId)
    .map((e) => ({ id: e.id, category: toZombieCategory(e.typeId) }));

  return castEnchantment({
    enchantmentId: command.enchantmentId,
    copyInstanceId:
      handCopy?.instanceId ?? command.copyInstanceId ?? `${command.enchantmentId}-missing`,
    casterSurvivorId: activeCharId,
    casterZoneId: actorZone,
    equippedInHand: handCopy !== undefined,
    hasLineOfSight: los,
    distance,
    castCopyIdsThisTurn: state.castEnchantmentCopyIdsThisTurn,
    targetSurvivorId,
    targetSurvivorWounds:
      targetChar !== undefined ? Math.max(0, targetChar.maxHealth - targetChar.health) : 0,
    targetZoneId,
    zombiesInTargetZone: zombiesInTarget,
    repulseDestinationZoneId: command.repulseDestinationZoneId,
    graph: state.match.navigation.graph,
    isFreeEnchantmentAction: isFreeEnchant,
  });
}

function buildEnchantmentNextState(
  state: SoloMatchState,
  activeCharId: string,
  updatedSurvivor: CharacterState,
  castRes: ReturnType<typeof castEnchantment>,
  effect: EnchantmentEffect,
): SoloMatchState {
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: updatedSurvivor,
  };
  const applied = applyEnchantmentEffect(state, nextCharacters, effect);
  return {
    ...state,
    castEnchantmentCopyIdsThisTurn: castRes.nextCastCopyIdsThisTurn,
    invisibleSurvivorIds: applied.nextInvisible,
    speedBonusMovesByChar: applied.nextSpeedBonus,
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
      enemies: applied.nextEnemies,
    },
  };
}

export function handleCastEnchantment(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "cast_enchantment" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const isFreeEnchant = canUseTypedFreeAction(getSurvivorFreeActions(activeChar), "enchantment");
  if (!isFreeEnchant && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para conjurar encantamento.`,
    };
  }
  const castRes = runCastEnchantmentCheck(state, command, ctx, isFreeEnchant);
  if (!castRes.ok || castRes.effect === undefined) {
    return {
      ok: false,
      state,
      errorCode: castRes.errorCode ?? "ENCHANTMENT_FAILED",
      message: castRes.errorMessage ?? "Não foi possível conjurar o encantamento.",
    };
  }
  const actionRes = consumeActionOrTypedFree(activeChar, "enchantment", castRes.actionCost);
  const nextState = buildEnchantmentNextState(
    state,
    activeCharId,
    actionRes.survivor,
    castRes,
    castRes.effect,
  );
  return {
    ok: true,
    state: nextState,
    message: `${actorName} conjurou ${command.enchantmentId} (${castRes.actionCost === 0 ? "ação gratuita" : "-1 ação"}).`,
  };
}
