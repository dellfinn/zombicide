import { getSurvivorCombatModifiers, type CharacterState } from "../../../characters/index.ts";
import { reloadWeapons } from "../../../combat/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { syncNavigationEntities } from "../stateSync.ts";
import { buildReloadableWeaponsList } from "../weapons.ts";
import type { SoloCommandContext } from "./context.ts";

function findReloadTargetIds(
  reloadables: ReturnType<typeof buildReloadableWeaponsList>,
  activeCharId: string,
  requestedId?: string,
): readonly string[] | null {
  const targetWeaponId =
    requestedId ??
    reloadables.find((w) => w.ownerSurvivorId === activeCharId && w.unloaded)?.instanceId;
  if (targetWeaponId === undefined || targetWeaponId.length === 0) return null;
  const primary = reloadables.find((w) => w.instanceId === targetWeaponId);
  const dualPartner =
    primary !== undefined && primary.dual === true
      ? reloadables.find(
          (w) =>
            w.instanceId !== primary.instanceId &&
            w.ownerSurvivorId === activeCharId &&
            w.cardId === primary.cardId &&
            w.dual === true &&
            w.unloaded,
        )
      : undefined;
  return dualPartner !== undefined ? [targetWeaponId, dualPartner.instanceId] : [targetWeaponId];
}

function buildReloadSuccessResult(
  state: SoloMatchState,
  ctx: SoloCommandContext,
  reloadedWeaponIds: readonly string[],
  apCost: number,
): SoloCommandResult {
  const reloadedSet = new Set(reloadedWeaponIds);
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [ctx.activeCharId]: {
      ...ctx.activeChar,
      actionsRemaining: Math.max(0, ctx.activeChar.actionsRemaining - apCost),
    },
  };
  return {
    ok: true,
    state: {
      ...state,
      unloadedWeaponIds: state.unloadedWeaponIds.filter((id) => !reloadedSet.has(id)),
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
    message: `${ctx.actorName} recarregou ${reloadedWeaponIds.length} arma(s) (${apCost === 0 ? "gratuito" : "-1 ação"}).`,
  };
}

export function handleReloadWeapon(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "reload_weapon" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const apCost = getSurvivorCombatModifiers(ctx.activeChar, { actionType: "ranged" }).freeReload
    ? 0
    : 1;
  if (ctx.activeChar.actionsRemaining < apCost) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${ctx.actorName} não tem ações restantes para recarregar.`,
    };
  }
  const reloadables = buildReloadableWeaponsList(state);
  const targetIds = findReloadTargetIds(reloadables, ctx.activeCharId, command.weaponInstanceId);
  if (targetIds === null) {
    return {
      ok: false,
      state,
      errorCode: "WEAPON_ALREADY_LOADED",
      message: `${ctx.actorName} não possui armas descarregadas para recarregar.`,
    };
  }
  const reloadRes = reloadWeapons(reloadables, targetIds);
  if (!reloadRes.ok) {
    return {
      ok: false,
      state,
      errorCode: reloadRes.errorCode ?? "RELOAD_FAILED",
      message: reloadRes.errorMessage ?? "Não foi possível recarregar a arma.",
    };
  }
  return buildReloadSuccessResult(state, ctx, reloadRes.reloadedWeaponIds, apCost);
}
