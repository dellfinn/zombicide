import { awardSurvivorXp, type CharacterState } from "../../../characters/index.ts";
import { discardEquipmentCard } from "../../../equipment/index.ts";
import { resolveSearchLoot } from "../../../inventory/index.ts";
import { evaluateMissionOutcome } from "../../../missions/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { canSurvivorSearch } from "../queries.ts";
import {
  consumeActionOrTypedFree,
  resolveDiscardXpBonus,
  syncMissionSurvivors,
  syncNavigationEntities,
} from "../stateSync.ts";
import { getBodyContextForCharacter } from "../weapons.ts";
import type { SoloCommandContext } from "./context.ts";
import { runSearchDraws, type SearchLoopState } from "./inventorySearchDraw.ts";

function buildSearchSuccessResult(params: {
  readonly state: SoloMatchState;
  readonly ctx: SoloCommandContext;
  readonly updatedSurvivor: CharacterState;
  readonly usedFreeAction: boolean;
  readonly loop: SearchLoopState;
  readonly rngCallsConsumed: number;
}): SoloCommandResult {
  const { state, ctx, updatedSurvivor, usedFreeAction, loop, rngCallsConsumed } = params;
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [ctx.activeCharId]: updatedSurvivor,
  };
  const costLabel = usedFreeAction ? "ação gratuita" : "-1 ação";
  return {
    ok: true,
    state: {
      ...state,
      rngCallsConsumed,
      pendingSearchLoot: loop.pendingLoot,
      freeReorganizeAllowedForCharId: ctx.activeCharId,
      match: {
        ...state.match,
        revision: state.match.revision + 1,
        navigation: syncNavigationEntities(
          state.match.navigation,
          nextCharacters,
          state.match.activePlayerId,
        ),
        equipmentDeck: loop.currentDeck,
        inventories: { ...state.match.inventories, [ctx.activeCharId]: loop.currentInv },
        characters: nextCharacters,
        spawning: loop.nextSpawning,
        enemies: loop.nextEnemies,
        searchedThisTurnByChar: { ...state.match.searchedThisTurnByChar, [ctx.activeCharId]: true },
      },
      stats: { ...state.stats, searchesPerformed: state.stats.searchesPerformed + 1 },
    },
    message: `${ctx.actorName} vasculhou o cômodo e encontrou ${loop.foundNames.join(" e ")}${loop.ambushCount > 0 ? " [Emboscada!]" : ""} (${costLabel}).`,
  };
}

export function handleSearch(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "search" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const actionCheck = consumeActionOrTypedFree(activeChar, "search", 1);
  if (!actionCheck.ok) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes neste turno.`,
    };
  }
  const eligibility = canSurvivorSearch(state, activeCharId);
  if (!eligibility.allowed) {
    return {
      ok: false,
      state,
      errorCode: eligibility.code ?? "SEARCH_NOT_ALLOWED",
      message: eligibility.reason ?? "Não é possível buscar equipamentos aqui.",
    };
  }
  const drawn = runSearchDraws(state, command, activeCharId, activeChar);
  if ("error" in drawn && drawn.error !== undefined) {
    return { ok: false, state, errorCode: drawn.error.code, message: drawn.error.message };
  }
  return buildSearchSuccessResult({
    state,
    ctx,
    updatedSurvivor: actionCheck.survivor,
    usedFreeAction: actionCheck.usedFreeAction,
    loop: drawn.loop,
    rngCallsConsumed: drawn.rngCallsConsumed,
  });
}

function buildResolvedLootNextState(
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
    pendingSearchLoot: null,
    freeReorganizeAllowedForCharId: activeCharId,
    match: { ...nextMatchBase, mission: outcome.state },
    stats: { ...state.stats, totalXpEarned: state.stats.totalXpEarned + discardXp },
  };
}

function finalizeResolvedLoot(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  lootRes: ReturnType<typeof resolveSearchLoot>,
): SoloCommandResult {
  const { activeCharId, activeChar, activeDef, actorName } = ctx;
  const discarded = lootRes.discardedCard;
  const hasDiscarded = discarded !== undefined && discarded !== null;
  const nextDeck = hasDiscarded
    ? discardEquipmentCard(state.match.equipmentDeck, discarded)
    : state.match.equipmentDeck;
  const discardXp = hasDiscarded ? resolveDiscardXpBonus(discarded, nextDeck.definitions) : 0;
  const nextCharacters =
    discardXp > 0
      ? {
          ...state.match.characters,
          [activeCharId]: awardSurvivorXp(activeChar, discardXp, activeDef?.skillTree).survivor,
        }
      : state.match.characters;
  const nextState = buildResolvedLootNextState(
    state,
    activeCharId,
    nextDeck,
    lootRes.inventory,
    nextCharacters,
    discardXp,
  );
  return {
    ok: true,
    state: nextState,
    message:
      discardXp > 0
        ? `${actorName} resolveu o equipamento encontrado na busca e ganhou +${discardXp} XP pelo descarte.`
        : `${actorName} resolveu o equipamento encontrado na busca.`,
  };
}

export function handleResolveSearchLoot(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "resolve_search_loot" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const pending = state.pendingSearchLoot;
  if (pending === undefined || pending === null || pending.survivorId !== ctx.activeCharId) {
    return {
      ok: false,
      state,
      errorCode: "NO_PENDING_SEARCH_LOOT",
      message: "Não há carta pendente de busca para resolver.",
    };
  }
  const lootRes = resolveSearchLoot(
    state.match.inventories[ctx.activeCharId],
    pending.drawnCard,
    command.discardCardId,
    {
      ...getBodyContextForCharacter(state, ctx.activeCharId),
      ...(command.preferSlot !== undefined ? { preferSlot: command.preferSlot } : {}),
    },
  );
  if (!lootRes.ok) {
    return {
      ok: false,
      state,
      errorCode: lootRes.errorCode ?? "INVENTORY_FULL",
      message: lootRes.errorMessage ?? "Não foi possível resolver o descarte da busca.",
    };
  }
  return finalizeResolvedLoot(state, ctx, lootRes);
}
