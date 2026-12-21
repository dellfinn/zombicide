import type { CharacterState } from "../../../characters/index.ts";
import { placeDragonBileToken } from "../../../combat/index.ts";
import { discardEquipmentCard } from "../../../equipment/index.ts";
import { discardItemFree, type InventoryState } from "../../../inventory/index.ts";
import { getDistance, hasLineOfSight } from "../../../navigation/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";

export function discardCardIfPresent(
  inv: InventoryState,
  deck: SoloMatchState["match"]["equipmentDeck"],
  instanceId: string | undefined,
) {
  if (instanceId === undefined) return { inventory: inv, deck };
  const disc = discardItemFree(inv, instanceId);
  if (disc.ok && disc.discardedCard !== undefined && disc.discardedCard !== null) {
    return { inventory: disc.inventory, deck: discardEquipmentCard(deck, disc.discardedCard) };
  }
  return { inventory: inv, deck };
}

function finalizeDragonBileThrow(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  targetZoneId: string,
  tokens: ReturnType<typeof placeDragonBileToken>["tokens"],
  bileInstanceId: string | undefined,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  const { inventory: nextInv, deck: nextDeck } = discardCardIfPresent(
    state.match.inventories[activeCharId],
    state.match.equipmentDeck,
    bileInstanceId,
  );
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: {
      ...activeChar,
      actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1),
    },
  };
  return {
    ok: true,
    state: {
      ...state,
      dragonBileTokens: tokens,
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
        inventories: { ...state.match.inventories, [activeCharId]: nextInv },
        characters: nextCharacters,
      },
    },
    message: `${actorName} lançou Bile de Dragão na zona ${targetZoneId} (silencioso, -1 ação).`,
  };
}

export function handleThrowDragonBile(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "throw_dragon_bile" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para lançar Bile de Dragão.`,
    };
  }
  const bileCard = state.match.inventories[activeCharId].hands.find(
    (i) => i.definitionId === "dragon-bile",
  );
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const distance = getDistance(state.match.navigation.graph, actorZone, command.targetZoneId) ?? 99;
  const los =
    actorZone === command.targetZoneId ||
    hasLineOfSight(state.match.navigation.graph, actorZone, command.targetZoneId, { maxRange: 1 });
  const placeRes = placeDragonBileToken(state.dragonBileTokens, command.targetZoneId, 4, {
    replaceTokenId: command.replaceTokenId,
    distance,
    hasLineOfSight: los,
    hasDragonBileInHand: bileCard !== undefined,
  });
  if (!placeRes.ok) {
    return {
      ok: false,
      state,
      errorCode: placeRes.errorCode ?? "DRAGON_BILE_FAILED",
      message: placeRes.errorMessage ?? "Não foi possível lançar Bile de Dragão.",
    };
  }
  return finalizeDragonBileThrow(
    state,
    ctx,
    command.targetZoneId,
    placeRes.tokens,
    bileCard?.instanceId,
  );
}
