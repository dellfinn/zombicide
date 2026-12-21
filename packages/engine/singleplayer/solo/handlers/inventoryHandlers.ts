import { awardSurvivorXp, type CharacterState } from "../../../characters/index.ts";
import { discardEquipmentCard } from "../../../equipment/index.ts";
import { discardItemFree, equipItem, unequipItem } from "../../../inventory/index.ts";
import { evaluateMissionOutcome } from "../../../missions/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import {
  resolveDiscardXpBonus,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";

export { handleResolveSearchLoot, handleSearch } from "./inventorySearchHandlers.ts";
export { handleConsumeFood, handleReorganize, handleTrade } from "./inventoryTradeHandlers.ts";

function buildEquipUnequipState(
  state: SoloMatchState,
  activeCharId: string,
  activeChar: CharacterState,
  nextInventory: SoloMatchState["match"]["inventories"][string],
  isFree: boolean,
): SoloMatchState {
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: isFree
        ? activeChar.actionsRemaining
        : Math.max(0, activeChar.actionsRemaining - 1),
    },
  };
  return {
    ...state,
    match: {
      ...state.match,
      revision: state.match.revision + 1,
      navigation: syncNavigationEntities(
        state.match.navigation,
        nextCharacters,
        state.match.activePlayerId,
      ),
      inventories: { ...state.match.inventories, [activeCharId]: nextInventory },
      characters: nextCharacters,
    },
  };
}

export function handleEquip(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "equip" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  const isFree = state.freeReorganizeAllowedForCharId === activeCharId;
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para equipar.`,
    };
  }
  const bodyOpts =
    activeDef?.bodySlotEquipmentId !== undefined && activeDef.bodySlotEquipmentId.length > 0
      ? { characterSpecialBodyItemId: activeDef.bodySlotEquipmentId }
      : undefined;
  const res = equipItem(
    state.match.inventories[activeCharId],
    command.instanceId,
    command.targetSlot ?? "hands",
    state.match.equipmentDeck.definitions,
    bodyOpts,
  );
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? "INVALID_EQUIP",
      message: res.errorMessage ?? "Não foi possível equipar o item.",
    };
  }
  return {
    ok: true,
    state: buildEquipUnequipState(state, activeCharId, activeChar, res.inventory, isFree),
    message: `${actorName} equipou um item (${isFree ? "reorganização grátis" : "-1 ação"}).`,
  };
}

export function handleUnequip(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "unequip" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const isFree = state.freeReorganizeAllowedForCharId === activeCharId;
  if (!isFree && activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para guardar o item.`,
    };
  }
  const res = unequipItem(state.match.inventories[activeCharId], command.instanceId);
  if (!res.ok) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? "INVALID_UNEQUIP",
      message: res.errorMessage ?? "Não foi possível desequipar o item.",
    };
  }
  return {
    ok: true,
    state: buildEquipUnequipState(state, activeCharId, activeChar, res.inventory, isFree),
    message: `${actorName} guardou o item na mochila (${isFree ? "reorganização grátis" : "-1 ação"}).`,
  };
}

function buildDiscardNextState(
  state: SoloMatchState,
  activeCharId: string,
  nextDeck: SoloMatchState["match"]["equipmentDeck"],
  inventory: SoloMatchState["match"]["inventories"][string],
  nextCharacters: SoloMatchState["match"]["characters"],
  discardXp: number,
): SoloMatchState {
  const nextMatchBase = {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      state.match.navigation,
      nextCharacters,
      state.match.activePlayerId,
    ),
    equipmentDeck: nextDeck,
    inventories: { ...state.match.inventories, [activeCharId]: inventory },
    characters: nextCharacters,
  };
  const outcome = evaluateMissionOutcome(
    nextMatchBase.missionDefinition,
    syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, state.spawnTokens),
    false,
  );
  return {
    ...state,
    match: { ...nextMatchBase, mission: outcome.state },
    stats: { ...state.stats, totalXpEarned: state.stats.totalXpEarned + discardXp },
  };
}

export function handleDiscard(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "discard" | "discard_item" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  const res = discardItemFree(state.match.inventories[activeCharId], command.instanceId);
  if (!res.ok || res.discardedCard === undefined || res.discardedCard === null) {
    return {
      ok: false,
      state,
      errorCode: res.errorCode ?? "INVALID_DISCARD",
      message: res.errorMessage ?? "Não foi possível descartar o item.",
    };
  }
  const nextDeck = discardEquipmentCard(state.match.equipmentDeck, res.discardedCard);
  const discardXp = resolveDiscardXpBonus(res.discardedCard, nextDeck.definitions);
  const discardedName =
    nextDeck.definitions[res.discardedCard.definitionId]?.name ?? res.discardedCard.definitionId;
  const nextCharacters =
    discardXp > 0
      ? {
          ...state.match.characters,
          [activeCharId]: awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree).survivor,
        }
      : state.match.characters;
  const nextState = buildDiscardNextState(
    state,
    activeCharId,
    nextDeck,
    res.inventory,
    nextCharacters,
    discardXp,
  );
  return {
    ok: true,
    state: nextState,
    message:
      discardXp > 0
        ? `${actorName} descartou ${discardedName} e ganhou +${discardXp} XP (gratuito).`
        : `${actorName} descartou um item (gratuito).`,
  };
}
