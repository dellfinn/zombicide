import { awardSurvivorXp, type CharacterState } from "../../../characters/index.ts";
import { discardEquipmentCard, type ItemInstance } from "../../../equipment/index.ts";
import {
  consumeFoodForXp,
  reorganizeInventory,
  tradeAndReorganize,
} from "../../../inventory/index.ts";
import { evaluateMissionOutcome } from "../../../missions/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import {
  resolveDiscardXpBonus,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../stateSync.ts";
import { getBodyContextForCharacter } from "../weapons.ts";
import type { SoloCommandContext } from "./context.ts";

function buildInventoryMissionState(params: {
  readonly state: SoloMatchState;
  readonly nextCharacters: Readonly<Record<string, CharacterState>>;
  readonly nextDeck: SoloMatchState["match"]["equipmentDeck"];
  readonly nextInventories: SoloMatchState["match"]["inventories"];
  readonly freeReorganizeAllowedForCharId: string | null;
  readonly xpGained: number;
}): SoloMatchState {
  const { state, nextCharacters, nextDeck, nextInventories, xpGained } = params;
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
    equipmentDeck: nextDeck,
    inventories: nextInventories,
    characters: nextCharacters,
  };
  const outcome = evaluateMissionOutcome(
    nextMatchBase.missionDefinition,
    syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens),
    false,
  );
  return {
    ...state,
    freeReorganizeAllowedForCharId: params.freeReorganizeAllowedForCharId,
    match: { ...nextMatchBase, mission: outcome.state },
    stats: { ...state.stats, totalXpEarned: state.stats.totalXpEarned + xpGained },
  };
}

function discardCardsAndSumXp(
  deck: SoloMatchState["match"]["equipmentDeck"],
  cards: readonly ItemInstance[],
) {
  let nextDeck = deck;
  let discardXp = 0;
  for (const card of cards) {
    nextDeck = discardEquipmentCard(nextDeck, card);
    discardXp += resolveDiscardXpBonus(card, nextDeck.definitions);
  }
  return { nextDeck, discardXp };
}

function finalizeReorganizeResult(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  reorgRes: ReturnType<typeof reorganizeInventory>,
  isFree: boolean,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  const { nextDeck, discardXp } = discardCardsAndSumXp(
    state.match.equipmentDeck,
    reorgRes.discardedCards,
  );
  const remaining = isFree
    ? activeChar.actionsRemaining
    : Math.max(0, activeChar.actionsRemaining - 1);
  const charAfter: CharacterState = { ...activeChar, actionsRemaining: remaining };
  const finalActor =
    discardXp > 0
      ? awardSurvivorXp(charAfter, discardXp, activeDef?.skillTree).survivor
      : charAfter;
  const nextState = buildInventoryMissionState({
    state,
    nextCharacters: { ...state.match.characters, [activeCharId]: finalActor },
    nextDeck,
    nextInventories: { ...state.match.inventories, [activeCharId]: reorgRes.inventory },
    freeReorganizeAllowedForCharId: isFree ? (state.freeReorganizeAllowedForCharId ?? null) : null,
    xpGained: discardXp,
  });
  const costLabel = isFree ? "gratuito" : "-1 ação";
  return {
    ok: true,
    state: nextState,
    message:
      discardXp > 0
        ? `${actorName} reorganizou o inventário (${costLabel}) e ganhou +${discardXp} XP pelo descarte.`
        : `${actorName} reorganizou o inventário (${costLabel}).`,
  };
}

export function handleReorganize(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "reorganize" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const isFree = command.free === true || state.freeReorganizeAllowedForCharId === activeCharId;
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para reorganizar o inventário.`,
    };
  }
  const reorgRes = reorganizeInventory(state.match.inventories[activeCharId], command.operations, {
    ...getBodyContextForCharacter(state, activeCharId),
    free: isFree,
    reason: isFree ? "post_search" : "action",
  });
  if (!reorgRes.ok) {
    return {
      ok: false,
      state,
      errorCode: reorgRes.errorCode ?? "INVALID_REORGANIZE",
      message: reorgRes.errorMessage ?? "Não foi possível reorganizar o inventário.",
    };
  }
  return finalizeReorganizeResult(state, ctx, reorgRes, isFree);
}

function finalizeTradeState(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "trade" }>,
  ctx: SoloCommandContext,
  targetChar: CharacterState,
  tradeRes: ReturnType<typeof tradeAndReorganize>,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  let nextDeck = state.match.equipmentDeck;
  for (const card of tradeRes.discardedCards) nextDeck = discardEquipmentCard(nextDeck, card);
  const sumXp = (cards: readonly ItemInstance[]) =>
    cards.reduce((sum, c) => sum + resolveDiscardXpBonus(c, nextDeck.definitions), 0);
  const discardXpA = sumXp(tradeRes.discardedCardsA);
  const discardXpB = sumXp(tradeRes.discardedCardsB);
  const actorAfter: CharacterState = {
    ...activeChar,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
  };
  const finalActor =
    discardXpA > 0
      ? awardSurvivorXp(actorAfter, discardXpA, activeDef?.skillTree).survivor
      : actorAfter;
  const targetDef = state.match.characterDefinitions[command.targetCharacterId];
  const finalTarget =
    discardXpB > 0
      ? awardSurvivorXp(targetChar, discardXpB, targetDef?.skillTree).survivor
      : targetChar;
  const nextState = buildInventoryMissionState({
    state,
    nextCharacters: {
      ...state.match.characters,
      [activeCharId]: finalActor,
      [command.targetCharacterId]: finalTarget,
    },
    nextDeck,
    nextInventories: {
      ...state.match.inventories,
      [activeCharId]: tradeRes.invA,
      [command.targetCharacterId]: tradeRes.invB,
    },
    freeReorganizeAllowedForCharId: activeCharId,
    xpGained: discardXpA + discardXpB,
  });
  return {
    ok: true,
    state: nextState,
    message: `${actorName} trocou e reorganizou equipamentos com ${targetDef?.name ?? command.targetCharacterId} (-1 ação).`,
  };
}

export function handleTrade(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "trade" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para trocar equipamentos.`,
    };
  }
  const targetChar = state.match.characters[command.targetCharacterId];
  const targetInv = state.match.inventories[command.targetCharacterId];
  if (targetChar === undefined || targetInv === undefined || targetChar.health <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_TARGET",
      message: `Sobrevivente alvo "${command.targetCharacterId}" inválido ou eliminado.`,
    };
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const targetZone =
    state.match.navigation.entities[command.targetCharacterId]?.zoneId ?? targetChar.zoneId;
  const tradeRes = tradeAndReorganize(state.match.inventories[activeCharId], targetInv, {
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
  });
  if (!tradeRes.ok) {
    return {
      ok: false,
      state,
      errorCode: tradeRes.errorCode ?? "INVALID_TRADE",
      message: tradeRes.errorMessage ?? "Não foi possível concluir a troca de equipamentos.",
    };
  }
  return finalizeTradeState(state, command, ctx, targetChar, tradeRes);
}

export function handleConsumeFood(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "consume_food" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para consumir provisões.`,
    };
  }
  const foodRes = consumeFoodForXp(
    state.match.inventories[activeCharId],
    command.instanceId,
    state.match.equipmentDeck.definitions,
  );
  if (!foodRes.ok || foodRes.discardedCard === undefined || foodRes.discardedCard === null) {
    return {
      ok: false,
      state,
      errorCode: foodRes.errorCode ?? "INVALID_ITEM",
      message: foodRes.errorMessage ?? "Item não é uma provisão consumível.",
    };
  }
  const nextDeck = discardEquipmentCard(state.match.equipmentDeck, foodRes.discardedCard);
  const charAfterSpend: CharacterState = {
    ...activeChar,
    actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
  };
  const xpRes = awardSurvivorXp(charAfterSpend, foodRes.xpGained, activeDef?.skillTree);
  const nextState = buildInventoryMissionState({
    state,
    nextCharacters: { ...state.match.characters, [activeCharId]: xpRes.survivor },
    nextDeck,
    nextInventories: { ...state.match.inventories, [activeCharId]: foodRes.inventory },
    freeReorganizeAllowedForCharId: null,
    xpGained: foodRes.xpGained,
  });
  return {
    ok: true,
    state: nextState,
    message: `${actorName} consumiu provisão e ganhou +${foodRes.xpGained} XP (-1 ação).`,
  };
}
